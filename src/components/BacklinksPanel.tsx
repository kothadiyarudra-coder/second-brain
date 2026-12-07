import { useMemo, useState } from 'react';
import type { Note } from '../types/note';
import {
  findBacklinks,
  findUnlinkedMentions,
  getOutgoingLinks,
} from '../utils/links';

interface BacklinksPanelProps {
  note: Note;
  allNotes: Note[];
  onSelectNote: (id: string) => void;
  onCreateNoteFromLink: (title: string) => void;
  onLinkMention: (sourceNoteId: string, targetTitle: string) => void;
}

export function BacklinksPanel({
  note,
  allNotes,
  onSelectNote,
  onCreateNoteFromLink,
  onLinkMention,
}: BacklinksPanelProps) {
  const [collapsed, setCollapsed] = useState(false);

  const backlinks = useMemo(() => findBacklinks(note, allNotes), [note, allNotes]);
  const unlinkedMentions = useMemo(
    () => findUnlinkedMentions(note, allNotes),
    [note, allNotes],
  );
  const outgoingLinks = useMemo(() => getOutgoingLinks(note, allNotes), [note, allNotes]);

  const totalCount = backlinks.length + outgoingLinks.length + unlinkedMentions.length;

  return (
    <section className="backlinks-panel" aria-label="Note connections">
      <button
        type="button"
        className="backlinks-toggle"
        onClick={() => setCollapsed((prev) => !prev)}
        aria-expanded={!collapsed}
      >
        <span className="backlinks-heading">
          Connections ({totalCount})
        </span>
        <span className="backlinks-summary">
          {backlinks.length} backlink{backlinks.length === 1 ? '' : 's'} · {outgoingLinks.length} outgoing
          {unlinkedMentions.length > 0 ? ` · ${unlinkedMentions.length} unlinked` : ''}
        </span>
        <span className="backlinks-chevron">{collapsed ? '▸' : '▾'}</span>
      </button>

      {!collapsed && (
        <div className="backlinks-grid">
          <div className="connection-group">
            <h3>Linked Mentions ({backlinks.length})</h3>
            {backlinks.length === 0 ? (
              <p className="connection-empty">No other notes link here yet.</p>
            ) : (
              <ul className="connection-list">
                {backlinks.map((item) => (
                  <li key={item.sourceNote.id} className="connection-item">
                    <button
                      type="button"
                      className="connection-link"
                      onClick={() => onSelectNote(item.sourceNote.id)}
                    >
                      {item.sourceNote.title.trim() || 'Untitled note'}
                    </button>
                    <p className="connection-snippet">
                      L{item.lineNumber}: {item.snippet}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="connection-group">
            <h3>Outgoing Links ({outgoingLinks.length})</h3>
            {outgoingLinks.length === 0 ? (
              <p className="connection-empty">
                Type <code>[[Note Title]]</code> to connect ideas.
              </p>
            ) : (
              <ul className="connection-list">
                {outgoingLinks.map((item) => (
                  <li key={item.title} className="connection-item outgoing-row">
                    {item.targetNote ? (
                      <button
                        type="button"
                        className="connection-link"
                        onClick={() => onSelectNote(item.targetNote!.id)}
                      >
                        {item.targetNote.title}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="connection-link is-missing"
                        onClick={() => onCreateNoteFromLink(item.title)}
                        title="Click to create this note"
                      >
                        + Create “{item.title}”
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {unlinkedMentions.length > 0 && (
            <div className="connection-group">
              <h3>Unlinked Mentions ({unlinkedMentions.length})</h3>
              <ul className="connection-list">
                {unlinkedMentions.map((item) => (
                  <li key={item.sourceNote.id} className="connection-item unlinked-row">
                    <div className="unlinked-header">
                      <button
                        type="button"
                        className="connection-link"
                        onClick={() => onSelectNote(item.sourceNote.id)}
                      >
                        {item.sourceNote.title.trim() || 'Untitled note'}
                      </button>
                      <button
                        type="button"
                        className="link-mention-btn"
                        onClick={() => onLinkMention(item.sourceNote.id, note.title)}
                      >
                        Link
                      </button>
                    </div>
                    <p className="connection-snippet">
                      L{item.lineNumber}: {item.snippet}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
