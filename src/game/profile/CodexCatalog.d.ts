export interface CodexEntry {
  readonly id: string;
  readonly category: string;
  readonly title: string;
  readonly description: string;
}

export declare const CODEX_ENTRIES: readonly Readonly<CodexEntry>[];
