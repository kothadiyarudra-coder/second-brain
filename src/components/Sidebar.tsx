import { useRef } from 'react';
import type { Note, ThemeMode } from '../types/note';
import { extractSnippet, formatRelativeTime } from '../utils/markdown';

interface SidebarProps {
  notes: Note[];
  filteredNotes: Note[];
  activeNoteId: string | null;
  searchQuery: string;
  selectedTag: string | null;
  allTags: Array<{ tag: string; count: number }>;
  theme: ThemeMode;
  storageBytes: number;
  showGraph: boolean;
  showTasks: boolean;
  openTasksCount: number;
  trashedCount: number;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onSearchChange: (query: string) => void;
  onSelectTag: (tag: string | null) => void;
  onSelectNote: (id: string) => void;
  onCreateNote: () => void;
  onOpenDailyNote: () => void;
  onOpenTemplates: () => void;
  onToggleTasks: () => void;
  onToggleTheme: () => void;
  onToggleGraph: () => void;
  onOpenQuickSwitcher: () => void;
  onOpenTrash: () => void;
  onOpenShortcuts: () => void;
  onExportNotes: () => void;
  onImportNotes: (file: File) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function extractMatchedSnippet(content: string, query: string, maxLength = 90): string {
  const q = query.trim().toLowerCase();
  if (!q) return extractSnippet(content, maxLength);

  const plain = content
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~`>#]/g, '')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  if (!plain) return 'Empty note';
  const matchIdx = plain.toLowerCase().indexOf(q);
  if (matchIdx === -1) return extractSnippet(content, maxLength);

  const start = Math.max(0, matchIdx - 28);
  const end = Math.min(plain.length, start + maxLength);
  const slice = plain.slice(start, end).trim();
  return `${start > 0 ? '…' : ''}${slice}${end < plain.length ? '…' : ''}`;
}

function renderHighlightedText(text: string, query: string) {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={idx} className="search-highlight">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

export function Sidebar({
  notes,
  filteredNotes,
  activeNoteId,
  searchQuery,
  selectedTag,
  allTags,
  theme,
  storageBytes,
  showGraph,
  showTasks,
  openTasksCount,
  trashedCount,
  searchInputRef,
  onSearchChange,
  onSelectTag,
  onSelectNote,
  onCreateNote,
  onOpenDailyNote,
  onOpenTemplates,
  onToggleTasks,
  onToggleTheme,
  onToggleGraph,
  onOpenQuickSwitcher,
  onOpenTrash,
  onOpenShortcuts,
  onExportNotes,
  onImportNotes,
}: SidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onImportNotes(file);
      event.target.value = '';
    }
  };

  return (
    <aside className="sidebar" aria-label="Notes sidebar">
      <div className="sidebar-top">
        <div className="brand-row">
          <div className="brand-title">
            <span className="brand-dot" aria-hidden="true" />
            <h1>Second Brain</h1>
          </div>
          <div className="brand-actions">
            <button
              type="button"
              className="theme-btn"
              onClick={onOpenShortcuts}
              title="Keyboard Shortcuts (Ctrl+/)"
              aria-label="Keyboard Shortcuts"
            >
              ?
            </button>
            <button
              type="button"
              className="theme-btn"
              onClick={onOpenQuickSwitcher}
              title="Quick Switcher (Ctrl+P)"
              aria-label="Open Quick Switcher"
            >
              ⌘
            </button>
            <button
              type="button"
              className={`theme-btn ${showGraph ? 'is-active' : ''}`}
              onClick={onToggleGraph}
              title={showGraph ? 'Back to Editor' : 'Knowledge Graph'}
              aria-label="Toggle Knowledge Graph"
            >
              ◈
            </button>
            <button
              type="button"
              className="theme-btn"
              onClick={onToggleTheme}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? '☀' : '☾'}
            </button>
          </div>
        </div>

        <button
          type="button"
          className="new-note-btn"
          onClick={onCreateNote}
        >
          <span>+ New Note</span>
          <kbd>Alt+N</kbd>
        </button>

        <div className="sidebar-quick-actions">
          <button
            type="button"
            className="quick-action-btn"
            onClick={onOpenDailyNote}
            title="Open or create today's daily note (Alt+D)"
          >
            Today
          </button>
          <button
            type="button"
            className="quick-action-btn"
            onClick={onOpenTemplates}
            title="Create note from template"
          >
            Templates
          </button>
          <button
            type="button"
            className={`quick-action-btn ${showTasks ? 'is-active' : ''}`}
            onClick={onToggleTasks}
            title="View tasks across all notes"
          >
            Tasks {openTasksCount > 0 ? `(${openTasksCount})` : ''}
          </button>
        </div>

        <div className="search-box">
          <input
            ref={searchInputRef}
            type="search"
            className="search-input"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search notes & tags… (Ctrl+K)"
            aria-label="Search notes"
          />
          {searchQuery && (
            <button
              type="button"
              className="search-clear"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
            >
              ×
            </button>
          )}
        </div>

        {allTags.length > 0 && (
          <div className="tag-filter-bar" aria-label="Filter by tag">
            <button
              type="button"
              className={`filter-pill ${selectedTag === null ? 'is-active' : ''}`}
              onClick={() => onSelectTag(null)}
            >
              All ({notes.length})
            </button>
            {allTags.map(({ tag, count }) => (
              <button
                key={tag}
                type="button"
                className={`filter-pill ${selectedTag === tag ? 'is-active' : ''}`}
                onClick={() => onSelectTag(selectedTag === tag ? null : tag)}
              >
                #{tag} ({count})
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="notes-list" role="list">
        {filteredNotes.length === 0 ? (
          <div className="notes-empty">
            {notes.length === 0 ? (
              <>
                <p>No notes yet.</p>
                <button type="button" className="link-btn" onClick={onCreateNote}>
                  Create your first note
                </button>
              </>
            ) : (
              <p>No matching notes found.</p>
            )}
          </div>
        ) : (
          filteredNotes.map((note) => {
            const isActive = note.id === activeNoteId;
            return (
              <button
                key={note.id}
                type="button"
                role="listitem"
                className={`note-card ${isActive ? 'is-active' : ''}`}
                onClick={() => onSelectNote(note.id)}
              >
                <div className="note-card-header">
                  <span className="note-card-title">
                    {note.pinned && (
                      <span className="pin-badge" title="Pinned">
                        ★
                      </span>
                    )}
                    {renderHighlightedText(note.title.trim() || 'Untitled note', searchQuery)}
                  </span>
                  <span className="note-card-time">{formatRelativeTime(note.updatedAt)}</span>
                </div>
                <p className="note-card-snippet">
                  {renderHighlightedText(
                    extractMatchedSnippet(note.content, searchQuery),
                    searchQuery,
                  )}
                </p>
                {note.tags.length > 0 && (
                  <div className="note-card-tags">
                    {note.tags.slice(0, 3).map((tag) => (
                      <span key={tag} className="mini-tag">
                        #{tag}
                      </span>
                    ))}
                    {note.tags.length > 3 && (
                      <span className="mini-tag">+{note.tags.length - 3}</span>
                    )}
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>

      <div className="sidebar-footer">
        <div className="storage-meta" title="Stored locally in browser localStorage">
          {formatBytes(storageBytes)}
        </div>
        <div className="storage-actions">
          <button
            type="button"
            className="footer-action-btn"
            onClick={onOpenTrash}
            title="Open Trash"
          >
            Trash{trashedCount > 0 ? ` (${trashedCount})` : ''}
          </button>
          <button
            type="button"
            className="footer-action-btn"
            onClick={onExportNotes}
            disabled={notes.length === 0}
          >
            Export
          </button>
          <button
            type="button"
            className="footer-action-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            Import
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={handleFileChange}
          />
        </div>
      </div>
    </aside>
  );
}
