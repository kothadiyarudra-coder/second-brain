import { useMemo, useRef, useState } from 'react';
import type { EditorViewMode, Note, SaveStatus } from '../types/note';
import { countWords, formatRelativeTime, toggleTaskAtLine } from '../utils/markdown';
import { BacklinksPanel } from './BacklinksPanel';
import { MarkdownPreview } from './MarkdownPreview';

interface NoteEditorProps {
  note: Note;
  allNotes: Note[];
  viewMode: EditorViewMode;
  focusMode: boolean;
  saveStatus: SaveStatus;
  saveError: string | null;
  onChangeViewMode: (mode: EditorViewMode) => void;
  onToggleFocusMode: () => void;
  onOpenHistory: () => void;
  onUpdateNote: (id: string, patch: Partial<Pick<Note, 'title' | 'content' | 'tags' | 'pinned'>>) => void;
  onDeleteNote: (id: string) => void;
  onSelectNote: (id: string) => void;
  onWikiLinkClick: (title: string) => void;
  onLinkMention: (sourceNoteId: string, targetTitle: string) => void;
  onSearchEntity: (term: string) => void;
  onExportMarkdown: (note: Note) => void;
  onManualSave: () => void;
}

interface FormatAction {
  id: string;
  label: string;
  title: string;
  apply: (value: string, start: number, end: number) => {
    nextValue: string;
    nextStart: number;
    nextEnd: number;
  };
}

function wrapSelection(
  value: string,
  start: number,
  end: number,
  before: string,
  after: string,
  placeholder: string,
) {
  const selected = value.slice(start, end) || placeholder;
  const nextValue = value.slice(0, start) + before + selected + after + value.slice(end);
  const nextStart = start + before.length;
  const nextEnd = nextStart + selected.length;
  return { nextValue, nextStart, nextEnd };
}

function prefixCurrentLine(
  value: string,
  start: number,
  end: number,
  prefix: string,
) {
  const lineStart = value.lastIndexOf('\n', start - 1) + 1;
  const lineEndIdx = value.indexOf('\n', end);
  const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
  const block = value.slice(lineStart, lineEnd);
  const prefixed = block
    .split('\n')
    .map((line) => `${prefix}${line}`)
    .join('\n');
  const nextValue = value.slice(0, lineStart) + prefixed + value.slice(lineEnd);
  return {
    nextValue,
    nextStart: lineStart + prefix.length,
    nextEnd: lineStart + prefixed.length,
  };
}

const FORMAT_ACTIONS: FormatAction[] = [
  {
    id: 'h2',
    label: 'H2',
    title: 'Heading 2',
    apply: (v, s, e) => prefixCurrentLine(v, s, e, '## '),
  },
  {
    id: 'bold',
    label: 'B',
    title: 'Bold (Ctrl+B)',
    apply: (v, s, e) => wrapSelection(v, s, e, '**', '**', 'bold text'),
  },
  {
    id: 'italic',
    label: 'I',
    title: 'Italic (Ctrl+I)',
    apply: (v, s, e) => wrapSelection(v, s, e, '*', '*', 'italic text'),
  },
  {
    id: 'code',
    label: '<>',
    title: 'Inline code',
    apply: (v, s, e) => wrapSelection(v, s, e, '`', '`', 'code'),
  },
  {
    id: 'list',
    label: '• List',
    title: 'Bullet list',
    apply: (v, s, e) => prefixCurrentLine(v, s, e, '- '),
  },
  {
    id: 'task',
    label: '☐ Task',
    title: 'Task checkbox',
    apply: (v, s, e) => prefixCurrentLine(v, s, e, '- [ ] '),
  },
  {
    id: 'quote',
    label: '“ Quote',
    title: 'Blockquote',
    apply: (v, s, e) => prefixCurrentLine(v, s, e, '> '),
  },
  {
    id: 'wiki',
    label: '[[Link]]',
    title: 'Insert wiki link',
    apply: (v, s, e) => wrapSelection(v, s, e, '[[', ']]', 'Note Title'),
  },
];

export function NoteEditor({
  note,
  allNotes,
  viewMode,
  focusMode,
  saveStatus,
  saveError,
  onChangeViewMode,
  onToggleFocusMode,
  onOpenHistory,
  onUpdateNote,
  onDeleteNote,
  onSelectNote,
  onWikiLinkClick,
  onLinkMention,
  onSearchEntity,
  onExportMarkdown,
  onManualSave,
}: NoteEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [tagInput, setTagInput] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [wikiMatch, setWikiMatch] = useState<{
    query: string;
    startIdx: number;
    cursorIdx: number;
  } | null>(null);
  const [wikiSelectedIdx, setWikiSelectedIdx] = useState(0);

  const wikiSuggestions = useMemo(() => {
    if (!wikiMatch) return [];
    const q = wikiMatch.query.trim().toLowerCase();
    return allNotes
      .filter((n) => n.id !== note.id && n.title.trim().length > 0)
      .filter((n) => !q || n.title.toLowerCase().includes(q))
      .slice(0, 6);
  }, [allNotes, note.id, wikiMatch]);

  const updateWikiAutocomplete = (value: string, cursorPos: number) => {
    const beforeCursor = value.slice(0, cursorPos);
    const openIdx = beforeCursor.lastIndexOf('[[');
    if (openIdx === -1) {
      setWikiMatch(null);
      return;
    }
    const between = beforeCursor.slice(openIdx + 2);
    if (between.includes(']]') || between.includes('\n')) {
      setWikiMatch(null);
      return;
    }
    setWikiMatch({ query: between, startIdx: openIdx, cursorIdx: cursorPos });
    setWikiSelectedIdx(0);
  };

  const insertWikiSuggestion = (title: string) => {
    if (!wikiMatch) return;
    const el = textareaRef.current;
    const value = note.content;
    const replacement = `[[${title}]]`;
    const nextValue =
      value.slice(0, wikiMatch.startIdx) +
      replacement +
      value.slice(wikiMatch.cursorIdx);
    const nextCursor = wikiMatch.startIdx + replacement.length;
    onUpdateNote(note.id, { content: nextValue });
    setWikiMatch(null);

    if (el) {
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      });
    }
  };

  const applyFormat = (action: FormatAction) => {
    const el = textareaRef.current;
    if (!el) return;
    const { selectionStart, selectionEnd, value } = el;
    const { nextValue, nextStart, nextEnd } = action.apply(value, selectionStart, selectionEnd);
    onUpdateNote(note.id, { content: nextValue });

    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextStart, nextEnd);
    });
  };

  const handleTextareaKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (wikiMatch && wikiSuggestions.length > 0) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setWikiSelectedIdx((prev) => (prev + 1) % wikiSuggestions.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setWikiSelectedIdx((prev) => (prev - 1 + wikiSuggestions.length) % wikiSuggestions.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        const chosen = wikiSuggestions[wikiSelectedIdx];
        if (chosen) insertWikiSuggestion(chosen.title.trim());
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setWikiMatch(null);
        return;
      }
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      onManualSave();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') {
      event.preventDefault();
      const bold = FORMAT_ACTIONS.find((a) => a.id === 'bold');
      if (bold) applyFormat(bold);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'i') {
      event.preventDefault();
      const italic = FORMAT_ACTIONS.find((a) => a.id === 'italic');
      if (italic) applyFormat(italic);
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      const el = event.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const nextValue = el.value.slice(0, start) + '  ' + el.value.slice(end);
      onUpdateNote(note.id, { content: nextValue });
      requestAnimationFrame(() => {
        el.setSelectionRange(start + 2, start + 2);
      });
    }
  };

  const handleAddTag = (event: React.FormEvent) => {
    event.preventDefault();
    const normalized = tagInput.trim().replace(/^#+/, '').toLowerCase();
    if (!normalized) return;
    if (!note.tags.includes(normalized)) {
      onUpdateNote(note.id, { tags: [...note.tags, normalized] });
    }
    setTagInput('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    onUpdateNote(note.id, {
      tags: note.tags.filter((t) => t !== tagToRemove),
    });
  };

  const handleToggleTask = (lineIndex: number) => {
    const updated = toggleTaskAtLine(note.content, lineIndex);
    if (updated !== note.content) {
      onUpdateNote(note.id, { content: updated });
    }
  };

  const words = countWords(note.content);
  const chars = note.content.length;
  const readingMinutes = Math.max(1, Math.ceil(words / 200));

  return (
    <section className="editor-pane" aria-label="Note Editor">
      <header className="editor-header">
        <div className="editor-title-row">
          <input
            type="text"
            className="editor-title-input"
            value={note.title}
            placeholder="Untitled note..."
            aria-label="Note title"
            onChange={(e) => onUpdateNote(note.id, { title: e.target.value })}
          />
          <div className="editor-actions">
            <div className="view-mode-group" role="group" aria-label="Editor view mode">
              {(['edit', 'split', 'preview'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`mode-btn ${viewMode === mode ? 'is-active' : ''}`}
                  onClick={() => onChangeViewMode(mode)}
                >
                  {mode === 'edit' ? 'Edit' : mode === 'split' ? 'Split' : 'Preview'}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="icon-btn"
              title="Revision history"
              onClick={onOpenHistory}
            >
              History
            </button>

            <button
              type="button"
              className={`icon-btn ${focusMode ? 'is-pinned' : ''}`}
              title="Toggle Focus Mode (Alt+F)"
              onClick={onToggleFocusMode}
            >
              {focusMode ? 'Exit Focus' : 'Focus'}
            </button>

            <button
              type="button"
              className="icon-btn"
              title="Export note as Markdown (.md)"
              onClick={() => onExportMarkdown(note)}
            >
              ↓ .md
            </button>

            <button
              type="button"
              className={`icon-btn ${note.pinned ? 'is-pinned' : ''}`}
              title={note.pinned ? 'Unpin note' : 'Pin note'}
              onClick={() => onUpdateNote(note.id, { pinned: !note.pinned })}
            >
              {note.pinned ? '★ Pinned' : '☆ Pin'}
            </button>

            {confirmDelete ? (
              <div className="delete-confirm">
                <button
                  type="button"
                  className="danger-btn"
                  onClick={() => onDeleteNote(note.id)}
                >
                  Confirm
                </button>
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="icon-btn danger-hover"
                title="Delete note"
                onClick={() => setConfirmDelete(true)}
              >
                Delete
              </button>
            )}
          </div>
        </div>

        <div className="editor-tags-row">
          <div className="tag-list">
            {note.tags.map((tag) => (
              <span key={tag} className="tag-chip">
                #{tag}
                <button
                  type="button"
                  className="tag-remove"
                  aria-label={`Remove tag ${tag}`}
                  onClick={() => handleRemoveTag(tag)}
                >
                  ×
                </button>
              </span>
            ))}
            <form className="tag-form" onSubmit={handleAddTag}>
              <input
                type="text"
                className="tag-input"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                placeholder="+ add tag"
                aria-label="Add tag"
              />
            </form>
          </div>
        </div>

        {viewMode !== 'preview' && (
          <div className="editor-toolbar" role="toolbar" aria-label="Markdown formatting">
            {FORMAT_ACTIONS.map((action) => (
              <button
                key={action.id}
                type="button"
                className="toolbar-btn"
                title={action.title}
                onClick={() => applyFormat(action)}
              >
                {action.label}
              </button>
            ))}
          </div>
        )}
      </header>

      <div className={`editor-body mode-${viewMode}`}>
        {viewMode !== 'preview' && (
          <div className="editor-input-wrap">
            <textarea
              ref={textareaRef}
              className="editor-textarea"
              value={note.content}
              onChange={(e) => {
                onUpdateNote(note.id, { content: e.target.value });
                updateWikiAutocomplete(e.target.value, e.target.selectionStart);
              }}
              onClick={(e) => updateWikiAutocomplete(e.currentTarget.value, e.currentTarget.selectionStart)}
              onKeyDown={handleTextareaKeyDown}
              placeholder="Write your note in Markdown... Use [[Note Title]] to link ideas."
              aria-label="Note content"
              spellCheck
            />
            {wikiMatch && wikiSuggestions.length > 0 && (
              <div className="wiki-autocomplete" role="listbox" aria-label="Link to note">
                <div className="wiki-autocomplete-header">Link to note</div>
                {wikiSuggestions.map((candidate, idx) => (
                  <button
                    key={candidate.id}
                    type="button"
                    role="option"
                    aria-selected={idx === wikiSelectedIdx}
                    className={`wiki-autocomplete-item ${idx === wikiSelectedIdx ? 'is-selected' : ''}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      insertWikiSuggestion(candidate.title.trim());
                    }}
                  >
                    <span className="wiki-ac-title">{candidate.title}</span>
                    {candidate.tags.length > 0 && (
                      <span className="wiki-ac-tags">
                        {candidate.tags.slice(0, 2).map((t) => `#${t}`).join(' ')}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {viewMode !== 'edit' && (
          <div className="editor-preview-scroll">
            <MarkdownPreview
              content={note.content}
              onToggleTask={handleToggleTask}
              onWikiLinkClick={onWikiLinkClick}
            />
          </div>
        )}
      </div>

      {!focusMode && (
        <BacklinksPanel
          note={note}
          allNotes={allNotes}
          onSelectNote={onSelectNote}
          onCreateNoteFromLink={onWikiLinkClick}
          onLinkMention={onLinkMention}
          onSearchEntity={onSearchEntity}
        />
      )}

      <footer className="editor-footer">
        <div className="footer-left">
          <span className={`save-indicator status-${saveStatus}`}>
            {saveStatus === 'saving'
              ? 'Saving…'
              : saveStatus === 'error'
                ? saveError ?? 'Save error'
                : 'Saved locally'}
          </span>
          <span className="footer-sep">•</span>
          <span>Updated {formatRelativeTime(note.updatedAt)}</span>
        </div>
        <div className="footer-right">
          <span>{words} {words === 1 ? 'word' : 'words'}</span>
          <span className="footer-sep">•</span>
          <span>{chars} chars</span>
          <span className="footer-sep">•</span>
          <span>~{readingMinutes} min read</span>
        </div>
      </footer>
    </section>
  );
}
