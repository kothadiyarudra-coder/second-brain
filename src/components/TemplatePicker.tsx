import { NOTE_TEMPLATES, type NoteTemplate } from '../utils/templates';

interface TemplatePickerProps {
  onSelectTemplate: (template: NoteTemplate) => void;
  onClose: () => void;
}

export function TemplatePicker({ onSelectTemplate, onClose }: TemplatePickerProps) {
  return (
    <div
      className="quick-switcher-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Choose a Note Template"
      onClick={onClose}
    >
      <div className="template-modal" onClick={(e) => e.stopPropagation()}>
        <header className="template-modal-header">
          <div>
            <h2>New Note from Template</h2>
            <p>Start with a structured Second Brain template.</p>
          </div>
          <button
            type="button"
            className="ghost-btn"
            onClick={onClose}
            aria-label="Close template picker"
          >
            Esc
          </button>
        </header>

        <div className="template-grid">
          {NOTE_TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              className="template-card"
              onClick={() => {
                onSelectTemplate(template);
                onClose();
              }}
            >
              <div className="template-card-title">{template.name}</div>
              <p className="template-card-desc">{template.description}</p>
              <div className="template-card-tags">
                {template.defaultTags.map((tag) => (
                  <span key={tag} className="mini-tag">
                    #{tag}
                  </span>
                ))}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
