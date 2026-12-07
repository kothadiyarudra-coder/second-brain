export interface Note {
  id: string;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export type EditorViewMode = 'edit' | 'split' | 'preview';

export type SaveStatus = 'saved' | 'saving' | 'error';

export type ThemeMode = 'light' | 'dark';

export interface NotesExportPayload {
  version: 1;
  exportedAt: string;
  notes: Note[];
}
