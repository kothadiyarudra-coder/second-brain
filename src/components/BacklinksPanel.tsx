import { useMemo, useState } from 'react';
import type { Note } from '../types/note';
import { extractNoteEntities, findAutoConnections } from '../utils/entities';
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
  onSearchEntity: (term: string) => void;
}

export function BacklinksPanel({
  note,
  allNotes,
  onSelectNote,
  onCreateNoteFromLink,
  onLinkMention,
  onSearchEntity,
}: BacklinksPanelProps) {
  const [collapsed, setCollapsed] = useState(false);

  const backlinks = useMemo(() => findBacklinks(note, allNotes), [note, allNotes]);
  const unlinkedMentions = useMemo(
    () => findUnlinkedMentions(note, allNotes),
    [note, allNotes],
  );
  const outgoingLinks = useMemo(() => getOutgoingLinks(note, allNotes), [note, allNotes]);

  const extraction = useMemo(() => extractNoteEntities(note), [note]);

  const explicitLinkedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const b of backlinks) ids.add(b.sourceNote.id);
    for (const o of outgoingLinks) {
      if (o.targetNote) ids.add(o.targetNote.id);
    }
    return ids;
  }, [backlinks, outgoingLinks]);

  const autoConnections = useMemo(
    () => findAutoConnections(note, allNotes, explicitLinkedIds),
    [note, allNotes, explicitLinkedIds],
  );

  const totalCount =
    backlinks.length +
    outgoingLinks.length +
    unlinkedMentions.length +
    autoConnections.length;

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
          {autoConnections.length > 0 ? ` · ${autoConnections.length} auto-related` : ''}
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

          {autoConnections.length > 0 && (
            <div className="connection-group">
              <h3>Auto-Discovered ({autoConnections.length})</h3>
              <ul className="connection-list">
                {autoConnections.map((item) => (
                  <li key={item.note.id} className="connection-item">
                    <button
                      type="button"
                      className="connection-link"
                      onClick={() => onSelectNote(item.note.id)}
                    >
                      {item.note.title.trim() || 'Untitled note'}
                    </button>
                    <p className="connection-snippet">
                      Shared: {item.sharedEntities.join(', ')}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {extraction.allTerms.length > 0 && (
            <div className="connection-group">
              <h3>Detected Entities &amp; Topics</h3>
              <div className="entity-pills">
                {extraction.entities.map((entity) => (
                  <button
                    key={entity}
                    type="button"
                    className="entity-pill is-entity"
                    title={`Search for "${entity}"`}
                    onClick={() => onSearchEntity(entity)}
                  >
                    {entity}
                  </button>
                ))}
                {extraction.topics.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    className="entity-pill"
                    title={`Search for "${topic}"`}
                    onClick={() => onSearchEntity(topic)}
                  >
                    {topic}
                  </button>
                ))}
              </div>
            </div>
          )}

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
