interface CueTranslator {
  translate(text: string, options: { from: string; to: string }): Promise<string>;
}

interface TimedTranscript {
  language: string;
  toVTT(): string;
}

export interface TranslatedSubtitles {
  toSRT(): string;
  toVTT(): string;
}

const cueTiming = /^\d{2,}:[0-5]\d:[0-5]\d\.\d{3} --> \d{2,}:[0-5]\d:[0-5]\d\.\d{3}$/;

/** Translate the plain-text WebVTT cues produced by local-speech. */
export async function translateSubtitles(
  translator: CueTranslator,
  transcript: TimedTranscript,
  to: string,
): Promise<TranslatedSubtitles> {
  const [, ...blocks] = transcript.toVTT().replace(/\r\n?/g, '\n').split(/\n(?:[ \t]*\n)+/);
  const cues: { timing: string; body: string }[] = [];
  const options = { from: transcript.language, to };

  for (const block of blocks) {
    const [timing, ...lines] = block.split('\n');
    if (!cueTiming.test(timing)) continue;

    const source = lines.join(' ').trim()
      .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
    const translated = source ? await translator.translate(source, options) : '';
    const body = translated.replace(/\r\n?/g, '\n').split('\n')
      .map(line => line.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim())
      .filter(Boolean).join('\n')
      .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

    cues.push({ timing, body: body && body + '\n' });
  }

  return {
    toVTT: () => 'WEBVTT\n\n' + cues.map(({ timing, body }) => timing + '\n' + body + '\n').join(''),
    toSRT: () => cues.map(({ timing, body }, index) =>
      (index + 1) + '\n' + timing.replaceAll('.', ',') + '\n' + body + '\n').join(''),
  };
}
