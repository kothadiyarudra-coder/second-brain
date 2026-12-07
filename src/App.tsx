import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GraphView } from './components/GraphView';
import { HistoryModal } from './components/HistoryModal';
import { NoteEditor } from './components/NoteEditor';
import { QuickSwitcher } from './components/QuickSwitcher';
import { ShortcutsModal } from './components/ShortcutsModal';
import { Sidebar } from './components/Sidebar';
import { TasksView } from './components/TasksView';
import { TemplatePicker } from './components/TemplatePicker';
import { TrashModal } from './components/TrashModal';
import {
  NOTES_STORAGE_KEY,
  appendNoteSnapshot,
  createExportPayload,
  getStorageBytesUsed,
  loadActiveNoteId,
  loadAllSnapshots,
  loadNotes,
  loadTheme,
  loadTrashedNotes,
  parseImportPayload,
  saveActiveNoteId,
  saveNotes,
  saveTheme,
  saveTrashedNotes,
} from './storage/notesStorage';
import type {
  EditorViewMode,
  Note,
  NoteSnapshot,
  SaveStatus,
  ThemeMode,
  TrashedNote,
} from './types/note';
import { extractNoteEntities } from './utils/entities';
import { linkFirstMentionInContent } from './utils/links';
import { toggleTaskAtLine } from './utils/markdown';
import { extractTasksFromNotes } from './utils/tasks';
import {
  NOTE_TEMPLATES,
  formatNoteAsMarkdownFile,
  getTodayDateKey,
  type NoteTemplate,
} from './utils/templates';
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
  const [workspaceView, setWorkspaceView] = useState<'editor' | 'graph' | 'tasks'>('editor');
  const [quickSwitcherOpen, setQuickSwitcherOpen] = useState(false);
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [trashedNotes, setTrashedNotes] = useState<TrashedNote[]>(() => loadTrashedNotes());
  const [snapshots, setSnapshots] = useState<NoteSnapshot[]>(() => loadAllSnapshots());
  const [trashOpen, setTrashOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [lastDeletedId, setLastDeletedId] = useState<string | null>(null);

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
      setWorkspaceView('editor');
      setSelectedTag(null);
      setSearchQuery('');
      setMobileSidebarOpen(false);
      flushSave(nextNotes);
    },
    [flushSave],
  );

  const handleCreateFromTemplate = useCallback(
    (template: NoteTemplate) => {
      const now = new Date().toISOString();
      const newNote: Note = {
        id: generateNoteId(),
        title: template.buildTitle(),
        content: template.buildContent(),
        tags: [...template.defaultTags],
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };
      const nextNotes = [newNote, ...latestNotesRef.current];
      setNotes(nextNotes);
      setActiveNoteId(newNote.id);
      setWorkspaceView('editor');
      setSelectedTag(null);
      setSearchQuery('');
      setMobileSidebarOpen(false);
      flushSave(nextNotes);
      showToast(`Created "${template.name}"`);
    },
    [flushSave, showToast],
  );

  const handleOpenDailyNote = useCallback(() => {
    const todayKey = getTodayDateKey();
    const existing = latestNotesRef.current.find(
      (n) => n.title.trim() === todayKey,
    );
    if (existing) {
      setActiveNoteId(existing.id);
      setWorkspaceView('editor');
      setMobileSidebarOpen(false);
      return;
    }
    const dailyTemplate = NOTE_TEMPLATES.find((t) => t.id === 'daily');
    if (dailyTemplate) {
      handleCreateFromTemplate(dailyTemplate);
    } else {
      handleCreateNote(todayKey);
    }
  }, [handleCreateFromTemplate, handleCreateNote]);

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
      } else if (event.altKey && event.key.toLowerCase() === 'd') {
        event.preventDefault();
        handleOpenDailyNote();
      } else if (event.altKey && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        setFocusMode((prev) => !prev);
      } else if ((event.ctrlKey || event.metaKey) && event.key === '/') {
        event.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleCreateNote, handleOpenDailyNote]);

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
      const target = latestNotesRef.current.find((n) => n.id === id);
      const remaining = latestNotesRef.current.filter((n) => n.id !== id);
      setNotes(remaining);
      flushSave(remaining);

      if (target) {
        const trashedItem: TrashedNote = {
          ...target,
          deletedAt: new Date().toISOString(),
        };
        const nextTrashed = [trashedItem, ...trashedNotes.filter((t) => t.id !== id)];
        setTrashedNotes(nextTrashed);
        saveTrashedNotes(nextTrashed);
        setLastDeletedId(id);
      }

      if (activeNoteId === id) {
        const nextActive = sortNotes(remaining)[0]?.id ?? null;
        setActiveNoteId(nextActive);
      }
      showToast('Moved note to Trash');
    },
    [activeNoteId, flushSave, showToast, trashedNotes],
  );

  const handleRestoreTrashedNote = useCallback(
    (id: string) => {
      const item = trashedNotes.find((t) => t.id === id);
      if (!item) return;
      const { deletedAt: _deletedAt, ...restoredNote } = item;
      const nextNotes = [
        { ...restoredNote, updatedAt: new Date().toISOString() },
        ...latestNotesRef.current.filter((n) => n.id !== id),
      ];
      const nextTrashed = trashedNotes.filter((t) => t.id !== id);
      setNotes(nextNotes);
      flushSave(nextNotes);
      setTrashedNotes(nextTrashed);
      saveTrashedNotes(nextTrashed);
      setActiveNoteId(restoredNote.id);
      setWorkspaceView('editor');
      setLastDeletedId(null);
      showToast('Note restored');
    },
    [flushSave, showToast, trashedNotes],
  );

  const handlePermanentDelete = useCallback(
    (id: string) => {
      const nextTrashed = trashedNotes.filter((t) => t.id !== id);
      setTrashedNotes(nextTrashed);
      saveTrashedNotes(nextTrashed);
      showToast('Note permanently deleted');
    },
    [showToast, trashedNotes],
  );

  const handleEmptyTrash = useCallback(() => {
    setTrashedNotes([]);
    saveTrashedNotes([]);
    showToast('Trash emptied');
  }, [showToast]);

  const handleSaveSnapshot = useCallback(
    (note: Note) => {
      const next = appendNoteSnapshot(snapshots, note);
      setSnapshots(next);
    },
    [snapshots],
  );

  const handleRestoreSnapshot = useCallback(
    (snapshot: NoteSnapshot) => {
      const now = new Date().toISOString();
      const nextNotes = latestNotesRef.current.map((n) =>
        n.id === snapshot.noteId
          ? { ...n, title: snapshot.title, content: snapshot.content, updatedAt: now }
          : n,
      );
      setNotes(nextNotes);
      flushSave(nextNotes);
      showToast('Restored snapshot');
    },
    [flushSave, showToast],
  );

  const handleWikiLinkClick = useCallback(
    (title: string) => {
      const normalized = title.trim().toLowerCase();
      const existing = latestNotesRef.current.find(
        (n) => n.title.trim().toLowerCase() === normalized,
      );
      if (existing) {
        setActiveNoteId(existing.id);
        setWorkspaceView('editor');
        setMobileSidebarOpen(false);
      } else {
        handleCreateNote(title.trim());
        showToast(`Created note "${title.trim()}"`);
      }
    },
    [handleCreateNote, showToast],
  );

  const handleToggleTaskInNote = useCallback(
    (noteId: string, lineIndex: number) => {
      const now = new Date().toISOString();
      const nextNotes = latestNotesRef.current.map((n) => {
        if (n.id !== noteId) return n;
        return {
          ...n,
          content: toggleTaskAtLine(n.content, lineIndex),
          updatedAt: now,
        };
      });
      setNotes(nextNotes);
      flushSave(nextNotes);
    },
    [flushSave],
  );

  const handleExportMarkdown = useCallback(
    (note: Note) => {
      const { filename, content } = formatNoteAsMarkdownFile(note);
      const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
      showToast(`Exported ${filename}`);
    },
    [showToast],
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
        note.tags.some((t) => t.toLowerCase().includes(q)) ||
        extractNoteEntities(note).allTerms.some((term) => term.toLowerCase().includes(q))
      );
    });
  }, [sortedNotes, searchQuery, selectedTag]);

  const openTasksCount = useMemo(
    () => extractTasksFromNotes(notes).filter((t) => !t.completed).length,
    [notes],
  );

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) ?? null,
    [notes, activeNoteId],
  );

  const activeNoteSnapshots = useMemo(
    () => (activeNote ? snapshots.filter((s) => s.noteId === activeNote.id) : []),
    [snapshots, activeNote],
  );

  return (
    <div className={`app-shell ${focusMode ? 'is-focus-mode' : ''}`}>
      {!focusMode && (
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
            showGraph={workspaceView === 'graph'}
            showTasks={workspaceView === 'tasks'}
            openTasksCount={openTasksCount}
            trashedCount={trashedNotes.length}
            searchInputRef={searchInputRef}
            onSearchChange={setSearchQuery}
            onSelectTag={setSelectedTag}
            onSelectNote={(id) => {
              setActiveNoteId(id);
              setWorkspaceView('editor');
              setMobileSidebarOpen(false);
            }}
            onCreateNote={() => handleCreateNote()}
            onOpenDailyNote={handleOpenDailyNote}
            onOpenTemplates={() => setTemplatePickerOpen(true)}
            onToggleTasks={() =>
              setWorkspaceView((prev) => (prev === 'tasks' ? 'editor' : 'tasks'))
            }
            onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            onToggleGraph={() =>
              setWorkspaceView((prev) => (prev === 'graph' ? 'editor' : 'graph'))
            }
            onOpenQuickSwitcher={() => setQuickSwitcherOpen(true)}
            onOpenTrash={() => setTrashOpen(true)}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            onExportNotes={handleExportNotes}
            onImportNotes={handleImportNotes}
          />
        </div>
      )}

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

        {workspaceView === 'graph' ? (
          <GraphView
            notes={notes}
            activeNoteId={activeNoteId}
            onSelectNote={(id) => {
              setActiveNoteId(id);
              setWorkspaceView('editor');
            }}
            onClose={() => setWorkspaceView('editor')}
          />
        ) : workspaceView === 'tasks' ? (
          <TasksView
            notes={notes}
            onToggleTask={handleToggleTaskInNote}
            onSelectNote={(id) => {
              setActiveNoteId(id);
              setWorkspaceView('editor');
            }}
            onClose={() => setWorkspaceView('editor')}
          />
        ) : activeNote ? (
          <NoteEditor
            key={activeNote.id}
            note={activeNote}
            allNotes={notes}
            viewMode={viewMode}
            focusMode={focusMode}
            saveStatus={saveStatus}
            saveError={saveError}
            onChangeViewMode={setViewMode}
            onToggleFocusMode={() => setFocusMode((prev) => !prev)}
            onOpenHistory={() => setHistoryOpen(true)}
            onUpdateNote={handleUpdateNote}
            onDeleteNote={handleDeleteNote}
            onSelectNote={(id) => {
              setActiveNoteId(id);
              setWorkspaceView('editor');
            }}
            onWikiLinkClick={handleWikiLinkClick}
            onLinkMention={handleLinkMention}
            onSearchEntity={(term) => {
              setSearchQuery(term);
              setSelectedTag(null);
              setMobileSidebarOpen(true);
              searchInputRef.current?.focus();
            }}
            onExportMarkdown={handleExportMarkdown}
            onManualSave={() => {
              flushSave(latestNotesRef.current);
              handleSaveSnapshot(activeNote);
              showToast('Saved locally & snapshot recorded');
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
            setWorkspaceView('editor');
            setMobileSidebarOpen(false);
          }}
          onCreateNote={(title) => handleCreateNote(title)}
          onClose={() => setQuickSwitcherOpen(false)}
        />
      )}

      {templatePickerOpen && (
        <TemplatePicker
          onSelectTemplate={handleCreateFromTemplate}
          onClose={() => setTemplatePickerOpen(false)}
        />
      )}

      {trashOpen && (
        <TrashModal
          trashedNotes={trashedNotes}
          onRestoreNote={handleRestoreTrashedNote}
          onPermanentDelete={handlePermanentDelete}
          onEmptyTrash={handleEmptyTrash}
          onClose={() => setTrashOpen(false)}
        />
      )}

      {historyOpen && activeNote && (
        <HistoryModal
          noteTitle={activeNote.title}
          snapshots={activeNoteSnapshots}
          onSaveSnapshotNow={() => {
            handleSaveSnapshot(activeNote);
            showToast('Snapshot saved');
          }}
          onRestoreSnapshot={handleRestoreSnapshot}
          onClose={() => setHistoryOpen(false)}
        />
      )}

      {shortcutsOpen && (
        <ShortcutsModal onClose={() => setShortcutsOpen(false)} />
      )}

      {toastMessage && (
        <div className="toast-banner" role="status" aria-live="polite">
          <span>{toastMessage}</span>
          {lastDeletedId && toastMessage === 'Moved note to Trash' && (
            <button
              type="button"
              className="toast-undo-btn"
              onClick={() => handleRestoreTrashedNote(lastDeletedId)}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default App;
