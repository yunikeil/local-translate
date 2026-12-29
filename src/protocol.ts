export interface Request {
  base: string;
  cache: boolean;
  from: string;
  to: string;
  text: string;
  beam: number;
}

export type Reply =
  | { type: 'model'; file: string; cached: boolean }
  | { type: 'done'; text: string }
  | { type: 'error'; message: string };
