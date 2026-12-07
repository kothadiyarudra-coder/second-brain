import { useMemo } from 'react';
import { renderMarkdownToHtml } from '../utils/markdown';

interface MarkdownPreviewProps {
  content: string;
  onToggleTask: (lineIndex: number) => void;
  onWikiLinkClick: (title: string) => void;
}

export function MarkdownPreview({
  content,
  onToggleTask,
  onWikiLinkClick,
}: MarkdownPreviewProps) {
  const html = useMemo(() => renderMarkdownToHtml(content), [content]);

  const handleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const wikiBtn = target.closest<HTMLButtonElement>('.wiki-link');
    if (wikiBtn) {
      const title = wikiBtn.dataset.wikiTitle;
      if (title) {
        onWikiLinkClick(title);
      }
      return;
    }

    if (target instanceof HTMLInputElement && target.type === 'checkbox') {
      const lineAttr = target.dataset.taskLine;
      if (lineAttr !== undefined) {
        const lineIndex = Number(lineAttr);
        if (!Number.isNaN(lineIndex)) {
          onToggleTask(lineIndex);
        }
      }
    }
  };

  return (
    <div
      className="markdown-preview"
      onClick={handleClick}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
