import { useState } from 'react';
import type { NoteSnapshot } from '../types/note';
import { formatRelativeTime } from '../utils/markdown';

interface HistoryModalProps {
  noteTitle: string;
  snapshots: NoteSnapshot[];
  onSaveSnapshotNow: () => void;
  onRestoreSnapshot: (snapshot: NoteSnapshot) => void;
  onClose: () => void;
}

export function HistoryModal({
  noteTitle,
  snapshots,
  onSaveSnapshotNow,
  onRestoreSnapshot,
  onClose,
}: HistoryModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(snapshots[0]?.id ?? null);
  const selected = snapshots.find((s) => s.id === selectedId) ?? snapshots[0] ?? null;

  return (
    <div
      className="quick-switcher-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Note Revision History"
      onClick={onClose}
    >
      <div className="history-modal" onClick={(e) => e.stopPropagation()}>
        <header className="template-modal-header">
          <div>
            <h2>Revision History</h2>
            <p>{noteTitle.trim() || 'Untitled note'} · {snapshots.length} snapshot{snapshots.length === 1 ? '' : 's'}</p>
          </div>
          <div className="modal-header-actions">
            <button type="button" className="footer-action-btn" onClick={onSaveSnapshotNow}>
              + Save Snapshot
            </button>
            <button type="button" className="ghost-btn" onClick={onClose}>
              Close
            </button>
          </div>
        </header>

        {snapshots.length === 0 ? (
          <div className="quick-switcher-empty">
            No snapshots saved for this note yet. Click “+ Save Snapshot” or press Ctrl+S while editing.
          </div>
        ) : (
          <div className="history-body">
            <div className="history-sidebar">
              {snapshots.map((snap) => (
                <button
                  key={snap.id}
                  type="button"
                  className={`history-item ${selected?.id === snap.id ? 'is-active' : ''}`}
                  onClick={() => setSelectedId(snap.id)}
                >
                  <span className="history-time">{formatRelativeTime(snap.savedAt)}</span>
                  <span className="history-date">
                    {new Date(snap.savedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </button>
              ))}
            </div>

            <div className="history-preview-pane">
              {selected && (
                <>
                  <div className="history-preview-header">
                    <strong>{selected.title.trim() || 'Untitled note'}</strong>
                    <button
                      type="button"
                      className="new-note-btn history-restore-btn"
                      onClick={() => {
                        onRestoreSnapshot(selected);
                        onClose();
                      }}
                    >
                      Restore this version
                    </button>
                  </div>
                  <pre className="history-content">{selected.content || '(Empty note)'}</pre>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
