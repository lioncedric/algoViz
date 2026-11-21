import type { Language, LanguageInfo } from '@algoviz/shared';

export interface LanguageConfig extends LanguageInfo {
  /** Dossier dans runners/ contenant le Dockerfile. */
  runner: string;
}

export const LANGUAGES: Record<Language, LanguageConfig> = {
  python: { id: 'python', label: 'Python 3.12', extensions: ['py'], autoTrace: true, runner: 'python' },
  cpp: { id: 'cpp', label: 'C++20 (g++)', extensions: ['cpp', 'cc', 'cxx', 'hpp', 'h'], autoTrace: false, runner: 'cpp' },
  go: { id: 'go', label: 'Go 1.23', extensions: ['go'], autoTrace: false, runner: 'go' },
  rust: { id: 'rust', label: 'Rust 1.82', extensions: ['rs'], autoTrace: false, runner: 'rust' },
  javascript: { id: 'javascript', label: 'JavaScript (Node 22)', extensions: ['js', 'mjs', 'cjs'], autoTrace: false, runner: 'javascript' },
};

export function isLanguage(x: unknown): x is Language {
  return typeof x === 'string' && x in LANGUAGES;
}
