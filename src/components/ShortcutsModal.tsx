interface ShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: 'Ctrl / Cmd + P', description: 'Open Quick Switcher' },
  { keys: 'Ctrl / Cmd + K', description: 'Focus note search' },
  { keys: 'Alt + N', description: 'Create new note' },
  { keys: 'Alt + D', description: "Open today's Daily Note" },
  { keys: 'Alt + F', description: 'Toggle Focus / Zen Mode' },
  { keys: 'Ctrl / Cmd + S', description: 'Save note & record snapshot' },
  { keys: 'Ctrl / Cmd + B', description: 'Bold selected text' },
  { keys: 'Ctrl / Cmd + I', description: 'Italicize selected text' },
  { keys: '[[', description: 'Autocomplete wiki-link in editor' },
  { keys: 'Ctrl / Cmd + /', description: 'Show keyboard shortcuts' },
];

export function ShortcutsModal({ onClose }: ShortcutsModalProps) {
  return (
    <div
      className="quick-switcher-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard Shortcuts"
      onClick={onClose}
    >
      <div className="template-modal shortcuts-modal" onClick={(e) => e.stopPropagation()}>
        <header className="template-modal-header">
          <div>
            <h2>Keyboard Shortcuts</h2>
            <p>Navigate and capture ideas without leaving the keyboard.</p>
          </div>
          <button type="button" className="ghost-btn" onClick={onClose}>
            Esc
          </button>
        </header>

        <div className="shortcuts-list">
          {SHORTCUTS.map((item) => (
            <div key={item.keys} className="shortcut-row">
              <span className="shortcut-desc">{item.description}</span>
              <kbd className="shortcut-kbd">{item.keys}</kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
