import type {
  Note,
  NoteSnapshot,
  NotesExportPayload,
  ThemeMode,
  TrashedNote,
} from '../types/note';

export const NOTES_STORAGE_KEY = 'second-brain.notes.v1';
const INITIALIZED_KEY = 'second-brain.initialized.v1';
const ACTIVE_NOTE_KEY = 'second-brain.active-note.v1';
const THEME_STORAGE_KEY = 'second-brain.theme.v1';

function createSeedNotes(): Note[] {
  const now = Date.now();
  const iso = (offsetMs: number) => new Date(now - offsetMs).toISOString();

  return [
    {
      id: 'welcome-second-brain',
      title: 'Welcome to Your Second Brain',
      content: `# Welcome to Your Second Brain

This is your local-first Markdown workspace. Every edit is **automatically saved** to your browser's \`localStorage\`.

## What you can do here
- [x] Create, edit, pin, and delete notes
- [x] Switch between **Edit**, **Split**, and **Preview** modes
- [x] Organize ideas with \`#tags\` and \`[[Wiki Links]]\`
- [ ] Export a JSON backup from the sidebar anytime

## Try Wiki Links
Click [[Markdown Quick Reference]] to jump directly to another note, or link to a new note like [[Project Ideas]] to create it on the fly.

> "Your mind is for having ideas, not holding them." — David Allen`,
      tags: ['getting-started', 'workflow'],
      pinned: true,
      createdAt: iso(1000 * 60 * 60 * 24),
      updatedAt: iso(1000 * 60 * 15),
    },
    {
      id: 'markdown-quick-reference',
      title: 'Markdown Quick Reference',
      content: `# Markdown Quick Reference

Use the formatting toolbar above or type Markdown syntax directly.

## Formatting
- **Bold** with \`**text**\`
- *Italic* with \`*text*\`
- ~~Strikethrough~~ with \`~~text~~\`
- Inline \`code\` with backticks

## Task Lists
- [x] Toggle checkboxes directly in Preview mode
- [ ] Draft weekly review template

## Code Blocks
\`\`\`ts
interface Note {
  id: string;
  title: string;
  content: string;
}
\`\`\`

Back to [[Welcome to Your Second Brain]].`,
      tags: ['reference', 'markdown'],
      pinned: false,
      createdAt: iso(1000 * 60 * 60 * 12),
      updatedAt: iso(1000 * 60 * 60 * 2),
    },
  ];
}

function isValidNote(value: unknown): value is Note {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.content === 'string' &&
    Array.isArray(candidate.tags) &&
    candidate.tags.every((t) => typeof t === 'string') &&
    typeof candidate.pinned === 'boolean' &&
    typeof candidate.createdAt === 'string' &&
    typeof candidate.updatedAt === 'string'
  );
}

export function loadNotes(): Note[] {
  try {
    const raw = window.localStorage.getItem(NOTES_STORAGE_KEY);
    if (raw === null) {
      const hasInitialized = window.localStorage.getItem(INITIALIZED_KEY) === '1';
      if (hasInitialized) {
        return [];
      }
      const seed = createSeedNotes();
      saveNotes(seed);
      window.localStorage.setItem(INITIALIZED_KEY, '1');
      return seed;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isValidNote);
  } catch {
    return [];
  }
}

export function saveNotes(notes: Note[]): { ok: boolean; error?: string } {
  try {
    window.localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
    window.localStorage.setItem(INITIALIZED_KEY, '1');
    return { ok: true };
  } catch (err) {
    const message =
      err instanceof DOMException && err.name === 'QuotaExceededError'
        ? 'Local storage quota exceeded. Export or delete old notes to free space.'
        : 'Failed to save notes to local storage.';
    return { ok: false, error: message };
  }
}

export function loadActiveNoteId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_NOTE_KEY);
  } catch {
    return null;
  }
}

export function saveActiveNoteId(id: string | null): void {
  try {
    if (id === null) {
      window.localStorage.removeItem(ACTIVE_NOTE_KEY);
    } else {
      window.localStorage.setItem(ACTIVE_NOTE_KEY, id);
    }
  } catch {
    // Ignore storage errors for non-critical UI state
  }
}

export function loadTheme(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
  } catch {
    // Ignore
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function saveTheme(theme: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore
  }
}

export function getStorageBytesUsed(): number {
  try {
    const raw = window.localStorage.getItem(NOTES_STORAGE_KEY) ?? '';
    return new Blob([raw]).size;
  } catch {
    return 0;
  }
}

export function createExportPayload(notes: Note[]): NotesExportPayload {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    notes,
  };
}

export function parseImportPayload(jsonText: string): Note[] {
  const parsed: unknown = JSON.parse(jsonText);
  if (Array.isArray(parsed)) {
    return parsed.filter(isValidNote);
  }
  if (typeof parsed === 'object' && parsed !== null) {
    const maybePayload = parsed as { notes?: unknown };
    if (Array.isArray(maybePayload.notes)) {
      return maybePayload.notes.filter(isValidNote);
    }
  }
  throw new Error('Invalid backup format. Expected a JSON notes array or export payload.');
}

const TRASH_STORAGE_KEY = 'second-brain.trash.v1';
const HISTORY_STORAGE_KEY = 'second-brain.history.v1';
const MAX_SNAPSHOTS_PER_NOTE = 10;

export function loadTrashedNotes(): TrashedNote[] {
  try {
    const raw = window.localStorage.getItem(TRASH_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is TrashedNote =>
        isValidNote(item) && typeof (item as { deletedAt?: unknown }).deletedAt === 'string',
    );
  } catch {
    return [];
  }
}

export function saveTrashedNotes(trashed: TrashedNote[]): void {
  try {
    window.localStorage.setItem(TRASH_STORAGE_KEY, JSON.stringify(trashed));
  } catch {
    // Ignore storage quota issues for trash
  }
}

export function loadAllSnapshots(): NoteSnapshot[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is NoteSnapshot =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as NoteSnapshot).id === 'string' &&
        typeof (item as NoteSnapshot).noteId === 'string' &&
        typeof (item as NoteSnapshot).title === 'string' &&
        typeof (item as NoteSnapshot).content === 'string' &&
        typeof (item as NoteSnapshot).savedAt === 'string',
    );
  } catch {
    return [];
  }
}

export function saveAllSnapshots(snapshots: NoteSnapshot[]): void {
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(snapshots));
  } catch {
    // Ignore storage quota issues for history
  }
}

export function appendNoteSnapshot(
  existing: NoteSnapshot[],
  note: Note,
): NoteSnapshot[] {
  const noteSnapshots = existing.filter((s) => s.noteId === note.id);
  const latest = noteSnapshots[0];

  // Skip if identical to the most recent snapshot for this note
  if (latest && latest.title === note.title && latest.content === note.content) {
    return existing;
  }

  const nextSnapshot: NoteSnapshot = {
    id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    noteId: note.id,
    title: note.title,
    content: note.content,
    savedAt: new Date().toISOString(),
  };

  const updatedForNote = [nextSnapshot, ...noteSnapshots].slice(0, MAX_SNAPSHOTS_PER_NOTE);
  const others = existing.filter((s) => s.noteId !== note.id);
  const merged = [...updatedForNote, ...others];
  saveAllSnapshots(merged);
  return merged;
}
