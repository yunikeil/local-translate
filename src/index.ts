import { requireLanguage } from './catalog.js';
import { modelBase, type ModelOptions, type ModelProgress } from './models.js';
import type { Request, Reply } from './protocol.js';

export { languages, languageForLocale } from './catalog.js';
export { models, type ModelOptions, type ModelInfo, type ModelProgress } from './models.js';
export { translateSubtitles, type TranslatedSubtitles } from './subtitles.js';

declare const WORKER_SOURCE: string;

export interface TranslatorOptions extends ModelOptions {
  /** Use browser Cache Storage for verified model files. Default true. */
  cache?: boolean;
  /** Byte progress for each uncached model file being downloaded. */
  onProgress?: (event: ModelProgress) => void;
  onModel?: (event: { file: string; cached: boolean }) => void;
}

export interface TranslationOptions {
  from: string;
  to: string;
  /** Decoding beam width. 1 favors speed, 4 favors quality. Default 4. */
  beam?: 1 | 2 | 4;
}

export interface SpeechSegment {
  language: string;
  text: string;
}

/** One worker, one active language pair. Calls run in submission order. */
export class Translator {
  private worker?: Worker;
  private disposed = false;
  private queue: Promise<void> = Promise.resolve();
  private rejectActive?: (reason: Error) => void;
  private readonly modelSettings: Pick<Request, 'base' | 'cache' | 'progress' | 'modelFiles'>;
  private readonly onProgress?: TranslatorOptions['onProgress'];
  private readonly onModel?: TranslatorOptions['onModel'];

  constructor(options: TranslatorOptions = {}) {
    this.modelSettings = {
      base: modelBase(options.modelBaseUrl),
      modelFiles: options.modelFiles?.slice(),
      progress: Boolean(options.onProgress),
      cache: options.cache ?? true,
    };
    this.onProgress = options.onProgress;
    this.onModel = options.onModel;
  }

  async translate(text: string, options: TranslationOptions): Promise<string> {
    if (this.disposed) throw new Error('Translator is disposed');
    if (typeof text !== 'string' || text.includes('\0')) throw new TypeError('Expected text without NUL characters');
    const from = requireLanguage(options.from);
    const to = requireLanguage(options.to);
    const beam = options.beam ?? 4;
    if (![1, 2, 4].includes(beam)) throw new RangeError('beam must be 1, 2 or 4');
    if (from === to || !text.trim()) return text;
    return this.enqueue({ from, to, text, beam, ...this.modelSettings });
  }

  /** Accept a Local Speech file transcript or final live result. */
  async translateSpeech({ text, language }: SpeechSegment, to: string): Promise<string> {
    if (language === 'auto' && typeof text === 'string' && !text.trim()) {
      if (this.disposed) throw new Error('Translator is disposed');
      requireLanguage(to);
      return text;
    }
    return this.translate(text, { from: language, to });
  }

  /** Preload models for later use without sending text to the engine. */
  async prepare({ from, to }: Pick<TranslationOptions, 'from' | 'to'>): Promise<void> {
    if (this.disposed) throw new Error('Translator is disposed');
    from = requireLanguage(from);
    to = requireLanguage(to);
    if (from !== to) await this.enqueue({ from, to, text: '', beam: 4, ...this.modelSettings });
  }

  dispose(): void {
    this.disposed = true;
    this.worker?.terminate();
    this.worker = undefined;
    this.rejectActive?.(new Error('Translator is disposed'));
    this.rejectActive = undefined;
  }

  private enqueue(request: Request) {
    const task = this.queue.then(() => this.run(request));
    this.queue = task.then(() => {}, () => {});
    return task;
  }

  private run(request: Request): Promise<string> {
    if (this.disposed) throw new Error('Translator is disposed');
    if (!this.worker) {
      if (!globalThis.isSecureContext || !globalThis.Worker || !globalThis.DecompressionStream) {
        throw new Error('Translation requires HTTPS or localhost, Web Workers and DecompressionStream');
      }
      const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
      try { this.worker = new Worker(url); }
      finally { URL.revokeObjectURL(url); }
    }
    const worker = this.worker;
    return new Promise((resolve, reject) => {
      this.rejectActive = reject;
      const fail = (error: Error) => {
        worker.terminate();
        this.worker = undefined;
        this.rejectActive = undefined;
        reject(error);
      };
      worker.onerror = event => fail(new Error(event.message || 'Translation worker failed'));
      worker.onmessageerror = () => fail(new Error('Invalid worker message'));
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (data.type === 'progress') {
          const { file, loaded, total } = data;
          try { this.onProgress?.({ file, loaded, total }); }
          catch (error) { fail(error instanceof Error ? error : new Error(String(error))); }
        } else if (data.type === 'model') {
          try { this.onModel?.({ file: data.file, cached: data.cached }); }
          catch (error) { fail(error instanceof Error ? error : new Error(String(error))); }
        } else if (data.type === 'error') {
          fail(new Error(data.message));
        } else {
          this.rejectActive = undefined;
          resolve(data.text);
        }
      };
      worker.postMessage(request);
    });
  }
}
