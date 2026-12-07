import type { TrashedNote } from '../types/note';
import { extractSnippet, formatRelativeTime } from '../utils/markdown';

interface TrashModalProps {
  trashedNotes: TrashedNote[];
  onRestoreNote: (id: string) => void;
  onPermanentDelete: (id: string) => void;
  onEmptyTrash: () => void;
  onClose: () => void;
}

export function TrashModal({
  trashedNotes,
  onRestoreNote,
  onPermanentDelete,
  onEmptyTrash,
  onClose,
}: TrashModalProps) {
  return (
    <div
      className="quick-switcher-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Trash"
      onClick={onClose}
    >
      <div className="template-modal" onClick={(e) => e.stopPropagation()}>
        <header className="template-modal-header">
          <div>
            <h2>Trash ({trashedNotes.length})</h2>
            <p>Restore deleted notes or remove them permanently.</p>
          </div>
          <div className="modal-header-actions">
            {trashedNotes.length > 0 && (
              <button
                type="button"
                className="danger-btn"
                onClick={onEmptyTrash}
              >
                Empty Trash
              </button>
            )}
            <button type="button" className="ghost-btn" onClick={onClose}>
              Close
            </button>
          </div>
        </header>

        <div className="trash-list">
          {trashedNotes.length === 0 ? (
            <div className="quick-switcher-empty">Trash is empty.</div>
          ) : (
            trashedNotes.map((item) => (
              <div key={item.id} className="trash-item">
                <div className="trash-item-info">
                  <div className="trash-item-title">
                    {item.title.trim() || 'Untitled note'}
                  </div>
                  <div className="trash-item-meta">
                    Deleted {formatRelativeTime(item.deletedAt)} · {extractSnippet(item.content, 65)}
                  </div>
                </div>
                <div className="trash-item-actions">
                  <button
                    type="button"
                    className="footer-action-btn"
                    onClick={() => onRestoreNote(item.id)}
                  >
                    Restore
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger-hover"
                    onClick={() => onPermanentDelete(item.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
