import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GraphView } from './components/GraphView';
import { NoteEditor } from './components/NoteEditor';
import { QuickSwitcher } from './components/QuickSwitcher';
import { Sidebar } from './components/Sidebar';
import {
  NOTES_STORAGE_KEY,
  createExportPayload,
  getStorageBytesUsed,
  loadActiveNoteId,
  loadNotes,
  loadTheme,
  parseImportPayload,
  saveActiveNoteId,
  saveNotes,
  saveTheme,
} from './storage/notesStorage';
import type { EditorViewMode, Note, SaveStatus, ThemeMode } from './types/note';
import { linkFirstMentionInContent } from './utils/links';
import './App.css';

function generateNoteId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function sortNotes(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });
}

function App() {
  const [notes, setNotes] = useState<Note[]>(() => loadNotes());
  const [activeNoteId, setActiveNoteId] = useState<string | null>(() => {
    const savedId = loadActiveNoteId();
    const initialNotes = loadNotes();
    if (savedId && initialNotes.some((n) => n.id === savedId)) {
      return savedId;
    }
    return sortNotes(initialNotes)[0]?.id ?? null;
  });

  const [viewMode, setViewMode] = useState<EditorViewMode>('split');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [storageBytes, setStorageBytes] = useState<number>(() => getStorageBytesUsed());
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [showGraph, setShowGraph] = useState(false);
  const [quickSwitcherOpen, setQuickSwitcherOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const saveTimerRef = useRef<number | null>(null);
  const latestNotesRef = useRef<Note[]>(notes);

  useEffect(() => {
    latestNotesRef.current = notes;
  }, [notes]);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    saveActiveNoteId(activeNoteId);
  }, [activeNoteId]);

  const flushSave = useCallback((notesToSave: Note[]) => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const result = saveNotes(notesToSave);
    if (result.ok) {
      setSaveStatus('saved');
      setSaveError(null);
      setStorageBytes(getStorageBytesUsed());
    } else {
      setSaveStatus('error');
      setSaveError(result.error ?? 'Failed to save');
    }
  }, []);

  const scheduleSave = useCallback(
    (nextNotes: Note[]) => {
      setSaveStatus('saving');
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        flushSave(nextNotes);
      }, 300);
    },
    [flushSave],
  );

  useEffect(() => {
    const handleBeforeUnload = () => {
      if (saveTimerRef.current !== null) {
        flushSave(latestNotesRef.current);
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [flushSave]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === NOTES_STORAGE_KEY) {
        const synced = loadNotes();
        setNotes(synced);
        setStorageBytes(getStorageBytesUsed());
        setSaveStatus('saved');
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const handleCreateNote = useCallback(
    (initialTitle = '') => {
      const now = new Date().toISOString();
      const newNote: Note = {
        id: generateNoteId(),
        title: initialTitle,
        content: initialTitle ? `# ${initialTitle}\n\n` : '',
        tags: [],
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };
      const nextNotes = [newNote, ...latestNotesRef.current];
      setNotes(nextNotes);
      setActiveNoteId(newNote.id);
      setShowGraph(false);
      setSelectedTag(null);
      setSearchQuery('');
      setMobileSidebarOpen(false);
      flushSave(nextNotes);
    },
    [flushSave],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'p') {
        event.preventDefault();
        setQuickSwitcherOpen((prev) => !prev);
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setMobileSidebarOpen(true);
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (event.altKey && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        handleCreateNote();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleCreateNote]);

  const handleUpdateNote = useCallback(
    (id: string, patch: Partial<Pick<Note, 'title' | 'content' | 'tags' | 'pinned'>>) => {
      const now = new Date().toISOString();
      const nextNotes = latestNotesRef.current.map((note) =>
        note.id === id ? { ...note, ...patch, updatedAt: now } : note,
      );
      setNotes(nextNotes);
      scheduleSave(nextNotes);
    },
    [scheduleSave],
  );

  const handleDeleteNote = useCallback(
    (id: string) => {
      const remaining = latestNotesRef.current.filter((n) => n.id !== id);
      setNotes(remaining);
      flushSave(remaining);
      if (activeNoteId === id) {
        const nextActive = sortNotes(remaining)[0]?.id ?? null;
        setActiveNoteId(nextActive);
      }
      showToast('Note deleted');
    },
    [activeNoteId, flushSave, showToast],
  );

  const handleWikiLinkClick = useCallback(
    (title: string) => {
      const normalized = title.trim().toLowerCase();
      const existing = latestNotesRef.current.find(
        (n) => n.title.trim().toLowerCase() === normalized,
      );
      if (existing) {
        setActiveNoteId(existing.id);
        setShowGraph(false);
        setMobileSidebarOpen(false);
      } else {
        handleCreateNote(title.trim());
        showToast(`Created note "${title.trim()}"`);
      }
    },
    [handleCreateNote, showToast],
  );

  const handleLinkMention = useCallback(
    (sourceNoteId: string, targetTitle: string) => {
      const now = new Date().toISOString();
      const nextNotes = latestNotesRef.current.map((n) => {
        if (n.id !== sourceNoteId) return n;
        return {
          ...n,
          content: linkFirstMentionInContent(n.content, targetTitle),
          updatedAt: now,
        };
      });
      setNotes(nextNotes);
      flushSave(nextNotes);
      showToast(`Linked mention to "${targetTitle}"`);
    },
    [flushSave, showToast],
  );

  const handleExportNotes = useCallback(() => {
    const payload = createExportPayload(latestNotesRef.current);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `second-brain-backup-${dateStamp}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${latestNotesRef.current.length} notes`);
  }, [showToast]);

  const handleImportNotes = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const imported = parseImportPayload(text);
        if (imported.length === 0) {
          showToast('No valid notes found in file');
          return;
        }
        const byId = new Map<string, Note>();
        for (const existing of latestNotesRef.current) {
          byId.set(existing.id, existing);
        }
        for (const incoming of imported) {
          byId.set(incoming.id, incoming);
        }
        const merged = Array.from(byId.values());
        setNotes(merged);
        flushSave(merged);
        setActiveNoteId(sortNotes(merged)[0]?.id ?? null);
        showToast(`Imported ${imported.length} note${imported.length === 1 ? '' : 's'}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to import notes');
      }
    },
    [flushSave, showToast],
  );

  const sortedNotes = useMemo(() => sortNotes(notes), [notes]);

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of notes) {
      for (const tag of note.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedNotes.filter((note) => {
      if (selectedTag && !note.tags.includes(selectedTag)) {
        return false;
      }
      if (!q) return true;
      return (
        note.title.toLowerCase().includes(q) ||
        note.content.toLowerCase().includes(q) ||
        note.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [sortedNotes, searchQuery, selectedTag]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) ?? null,
    [notes, activeNoteId],
  );

  return (
    <div className="app-shell">
      <div className={`sidebar-drawer ${mobileSidebarOpen ? 'is-open' : ''}`}>
        <Sidebar
          notes={notes}
          filteredNotes={filteredNotes}
          activeNoteId={activeNoteId}
          searchQuery={searchQuery}
          selectedTag={selectedTag}
          allTags={allTags}
          theme={theme}
          storageBytes={storageBytes}
          showGraph={showGraph}
          searchInputRef={searchInputRef}
          onSearchChange={setSearchQuery}
          onSelectTag={setSelectedTag}
          onSelectNote={(id) => {
            setActiveNoteId(id);
            setShowGraph(false);
            setMobileSidebarOpen(false);
          }}
          onCreateNote={() => handleCreateNote()}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          onToggleGraph={() => setShowGraph((prev) => !prev)}
          onOpenQuickSwitcher={() => setQuickSwitcherOpen(true)}
          onExportNotes={handleExportNotes}
          onImportNotes={handleImportNotes}
        />
      </div>

      {mobileSidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <main className="main-workspace">
        <div className="mobile-topbar">
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setMobileSidebarOpen(true)}
          >
            ☰ Notes ({notes.length})
          </button>
          <button
            type="button"
            className="mobile-new-btn"
            onClick={() => handleCreateNote()}
          >
            + New
          </button>
        </div>

        {showGraph ? (
          <GraphView
            notes={notes}
            activeNoteId={activeNoteId}
            onSelectNote={(id) => {
              setActiveNoteId(id);
              setShowGraph(false);
            }}
            onClose={() => setShowGraph(false)}
          />
        ) : activeNote ? (
          <NoteEditor
            key={activeNote.id}
            note={activeNote}
            allNotes={notes}
            viewMode={viewMode}
            saveStatus={saveStatus}
            saveError={saveError}
            onChangeViewMode={setViewMode}
            onUpdateNote={handleUpdateNote}
            onDeleteNote={handleDeleteNote}
            onSelectNote={(id) => {
              setActiveNoteId(id);
              setShowGraph(false);
            }}
            onWikiLinkClick={handleWikiLinkClick}
            onLinkMention={handleLinkMention}
            onManualSave={() => {
              flushSave(latestNotesRef.current);
              showToast('Saved locally');
            }}
          />
        ) : (
          <div className="empty-workspace">
            <div className="empty-card">
              <h2>Your Second Brain is ready</h2>
              <p>
                Capture notes in Markdown, link ideas with <code>[[Wiki Links]]</code>, and keep
                everything stored locally in your browser.
              </p>
              <button
                type="button"
                className="new-note-btn empty-cta"
                onClick={() => handleCreateNote()}
              >
                + Create a Note
              </button>
            </div>
          </div>
        )}
      </main>

      {quickSwitcherOpen && (
        <QuickSwitcher
          notes={sortedNotes}
          onSelectNote={(id) => {
            setActiveNoteId(id);
            setShowGraph(false);
            setMobileSidebarOpen(false);
          }}
          onCreateNote={(title) => handleCreateNote(title)}
          onClose={() => setQuickSwitcherOpen(false)}
        />
      )}

      {toastMessage && (
        <div className="toast-banner" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default App;
