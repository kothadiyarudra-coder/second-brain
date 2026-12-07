import type { Note } from '../types/note';

export interface NoteTemplate {
  id: string;
  name: string;
  description: string;
  defaultTags: string[];
  buildTitle: () => string;
  buildContent: () => string;
}

export function getTodayDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatReadableDate(date = new Date()): string {
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: 'daily',
    name: 'Daily Note',
    description: 'Structured daily focus, tasks, and quick reflections.',
    defaultTags: ['daily'],
    buildTitle: () => getTodayDateKey(),
    buildContent: () => {
      const dateKey = getTodayDateKey();
      const readable = formatReadableDate();
      return `# ${dateKey} — ${readable}

## Top Priorities
- [ ] 
- [ ] 

## Notes & Capture
- 

## End-of-Day Reflection
> What went well today, and what matters most tomorrow?
`;
    },
  },
  {
    id: 'meeting',
    name: 'Meeting Notes',
    description: 'Capture attendees, agenda, decisions, and action items.',
    defaultTags: ['meeting'],
    buildTitle: () => `Meeting — ${getTodayDateKey()}`,
    buildContent: () => `# Meeting — ${getTodayDateKey()}

**Attendees:** 
**Topic:** 

## Agenda
- 

## Key Decisions
- 

## Action Items
- [ ] 
`,
  },
  {
    id: 'literature',
    name: 'Book / Article Summary',
    description: 'Distill source metadata, key takeaways, and quotes.',
    defaultTags: ['reading', 'literature'],
    buildTitle: () => 'Reading Notes — ',
    buildContent: () => `# Reading Notes

**Author / Source:** 
**Link:** 

## Core Idea


## Key Takeaways
- 

## Notable Quotes
> 
`,
  },
  {
    id: 'project',
    name: 'Project Brief',
    description: 'Define project goals, milestones, and open questions.',
    defaultTags: ['project'],
    buildTitle: () => 'Project — ',
    buildContent: () => `# Project Brief

## Goal
What outcome defines success?

## Milestones
- [ ] Define scope
- [ ] Build core implementation
- [ ] Review & ship

## Open Questions
- 

## Related Notes
- [[Welcome to Your Second Brain]]
`,
  },
  {
    id: 'weekly-review',
    name: 'Weekly Review',
    description: 'Reflect on wins, blockers, and priorities for next week.',
    defaultTags: ['review', 'weekly'],
    buildTitle: () => `Weekly Review — ${getTodayDateKey()}`,
    buildContent: () => `# Weekly Review — ${getTodayDateKey()}

## Wins & Highlights
- 

## Challenges & Lessons
- 

## Next Week's Focus
- [ ] 
- [ ] 
`,
  },
];

export function formatNoteAsMarkdownFile(note: Note): {
  filename: string;
  content: string;
} {
  const rawTitle = note.title.trim() || 'untitled-note';
  const slug = rawTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'untitled-note';

  const tagsYaml = note.tags.length > 0 ? `[${note.tags.join(', ')}]` : '[]';
  const frontmatter = [
    '---',
    `title: "${rawTitle.replace(/"/g, '\\"')}"`,
    `tags: ${tagsYaml}`,
    `pinned: ${note.pinned}`,
    `createdAt: ${note.createdAt}`,
    `updatedAt: ${note.updatedAt}`,
    '---',
    '',
  ].join('\n');

  return {
    filename: `${slug}.md`,
    content: `${frontmatter}${note.content}`,
  };
}
