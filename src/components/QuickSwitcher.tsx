import { useMemo, useState } from 'react';
import type { Note } from '../types/note';

interface QuickSwitcherProps {
  notes: Note[];
  onSelectNote: (id: string) => void;
  onCreateNote: (title: string) => void;
  onClose: () => void;
}

export function QuickSwitcher({
  notes,
  onSelectNote,
  onCreateNote,
  onClose,
}: QuickSwitcherProps) {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? notes.filter(
          (n) =>
            n.title.toLowerCase().includes(q) ||
            n.tags.some((t) => t.toLowerCase().includes(q)),
        )
      : notes;
    return list.slice(0, 10);
  }, [notes, query]);

  const trimmedQuery = query.trim();
  const hasExactMatch = matches.some(
    (n) => n.title.trim().toLowerCase() === trimmedQuery.toLowerCase(),
  );
  const showCreateOption = trimmedQuery.length > 0 && !hasExactMatch;
  const totalItems = matches.length + (showCreateOption ? 1 : 0);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'ArrowDown' && totalItems > 0) {
      event.preventDefault();
      setSelectedIdx((prev) => (prev + 1) % totalItems);
      return;
    }
    if (event.key === 'ArrowUp' && totalItems > 0) {
      event.preventDefault();
      setSelectedIdx((prev) => (prev - 1 + totalItems) % totalItems);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (selectedIdx < matches.length) {
        const chosen = matches[selectedIdx];
        if (chosen) {
          onSelectNote(chosen.id);
          onClose();
        }
      } else if (showCreateOption) {
        onCreateNote(trimmedQuery);
        onClose();
      }
    }
  };

  return (
    <div
      className="quick-switcher-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Quick Switcher"
      onClick={onClose}
    >
      <div className="quick-switcher-modal" onClick={(e) => e.stopPropagation()}>
        <input
          type="text"
          className="quick-switcher-input"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectedIdx(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Jump to note or type a title to create…"
          autoFocus
        />

        <div className="quick-switcher-list" role="listbox">
          {matches.map((note, idx) => (
            <button
              key={note.id}
              type="button"
              role="option"
              aria-selected={idx === selectedIdx}
              className={`quick-switcher-item ${idx === selectedIdx ? 'is-selected' : ''}`}
              onClick={() => {
                onSelectNote(note.id);
                onClose();
              }}
            >
              <span className="qs-title">{note.title.trim() || 'Untitled note'}</span>
              {note.tags.length > 0 && (
                <span className="qs-tags">
                  {note.tags.slice(0, 3).map((t) => `#${t}`).join(' ')}
                </span>
              )}
            </button>
          ))}

          {showCreateOption && (
            <button
              type="button"
              role="option"
              aria-selected={selectedIdx === matches.length}
              className={`quick-switcher-item is-create ${selectedIdx === matches.length ? 'is-selected' : ''}`}
              onClick={() => {
                onCreateNote(trimmedQuery);
                onClose();
              }}
            >
              <span>+ Create note “{trimmedQuery}”</span>
            </button>
          )}

          {totalItems === 0 && (
            <div className="quick-switcher-empty">No notes found.</div>
          )}
        </div>

        <div className="quick-switcher-footer">
          <span>↑↓ navigate</span>
          <span>↵ open / create</span>
          <span>Esc close</span>
        </div>
      </div>
    </div>
  );
}
