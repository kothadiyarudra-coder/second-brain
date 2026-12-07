export interface Note {
  id: string;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TrashedNote extends Note {
  deletedAt: string;
}

export interface NoteSnapshot {
  id: string;
  noteId: string;
  title: string;
  content: string;
  savedAt: string;
}

export type EditorViewMode = 'edit' | 'split' | 'preview';

export type SaveStatus = 'saved' | 'saving' | 'error';

export type ThemeMode = 'light' | 'dark';

export interface NotesExportPayload {
  version: 1;
  exportedAt: string;
  notes: Note[];
}
