import type { ModelProgress } from './models.js';

export interface Request {
  base: string;
  cache: boolean;
  modelFiles?: readonly string[];
  progress: boolean;
  from: string;
  to: string;
  text: string;
  beam: number;
}

export type Reply =
  | ({ type: 'progress' } & ModelProgress)
  | { type: 'model'; file: string; cached: boolean }
  | { type: 'done'; text: string }
  | { type: 'error'; message: string };
