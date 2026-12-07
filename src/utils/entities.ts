import type { Note } from '../types/note';

export interface NoteExtraction {
  entities: string[];
  topics: string[];
  allTerms: string[];
}

export interface AutoConnectionItem {
  note: Note;
  sharedEntities: string[];
  score: number;
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'where',
  'while', 'for', 'from', 'to', 'of', 'in', 'on', 'at', 'by', 'with', 'as',
  'into', 'about', 'like', 'through', 'after', 'over', 'between', 'out', 'against',
  'during', 'without', 'before', 'under', 'around', 'among', 'is', 'are', 'was',
  'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
  'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might', 'must',
  'this', 'that', 'these', 'those', 'it', 'its', 'they', 'them', 'their',
  'you', 'your', 'yours', 'we', 'our', 'ours', 'he', 'she', 'his', 'her',
  'not', 'no', 'nor', 'only', 'own', 'same', 'so', 'than', 'too', 'very',
  'just', 'also', 'more', 'most', 'some', 'such', 'any', 'all', 'both', 'each',
  'few', 'other', 'what', 'which', 'who', 'whom', 'why', 'how', 'here', 'there',
  'note', 'notes', 'idea', 'ideas', 'today', 'tomorrow', 'yesterday', 'week',
  'next', 'well', 'good', 'make', 'made', 'using', 'used', 'use', 'click',
  'start', 'typing', 'example', 'text', 'back', 'want', 'need', 'keep', 'things',
]);

function stripMarkdownNoise(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[\[([^\]]+)\]\]/g, ' $1 ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, ' $1 ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[-*]\s+\[[ xX]\]\s+/gm, '');
}

export function extractNoteEntities(note: Note): NoteExtraction {
  const combinedRaw = `${note.title}\n${note.content}`;
  const clean = stripMarkdownNoise(combinedRaw);

  const entityCounts = new Map<string, { display: string; count: number }>();

  const recordEntity = (raw: string, weight = 1) => {
    const trimmed = raw.trim().replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '');
    if (trimmed.length < 3) return;
    const lower = trimmed.toLowerCase();
    if (STOP_WORDS.has(lower)) return;
    const existing = entityCounts.get(lower);
    if (existing) {
      existing.count += weight;
    } else {
      entityCounts.set(lower, { display: trimmed, count: weight });
    }
  };

  // 1. Multi-word capitalized phrases (e.g., "David Allen", "Second Brain")
  const multiWordRe = /\b([A-Z][a-zA-Z0-9]+(?:\s+[A-Z][a-zA-Z0-9]+)+)\b/g;
  let match: RegExpExecArray | null;
  while ((match = multiWordRe.exec(clean)) !== null) {
    recordEntity(match[1], 2);
  }

  // 2. Inline code / technical identifiers (e.g., `localStorage`, `TypeScript`)
  const codeRe = /`([a-zA-Z][a-zA-Z0-9_.-]{2,30})`/g;
  while ((match = codeRe.exec(combinedRaw)) !== null) {
    recordEntity(match[1], 2);
  }

  // 3. @mentions
  const mentionRe = /@([a-zA-Z][a-zA-Z0-9_-]{2,24})/g;
  while ((match = mentionRe.exec(clean)) !== null) {
    recordEntity(match[1], 2);
  }

  // 4. CamelCase or ALL-CAPS acronyms (e.g., "API", "JSON", "localStorage", "GraphQL")
  const techRe = /\b([A-Z]{2,8}|[a-z]+[A-Z][a-zA-Z0-9]+)\b/g;
  while ((match = techRe.exec(clean)) !== null) {
    recordEntity(match[1], 2);
  }

  // 5. Key topics by word frequency (excluding stop words)
  const wordCounts = new Map<string, number>();
  const words = clean.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) ?? [];
  for (const w of words) {
    if (STOP_WORDS.has(w)) continue;
    if (entityCounts.has(w)) continue;
    wordCounts.set(w, (wordCounts.get(w) ?? 0) + 1);
  }

  const entities = Array.from(entityCounts.values())
    .sort((a, b) => b.count - a.count || a.display.localeCompare(b.display))
    .slice(0, 8)
    .map((item) => item.display);

  const topics = Array.from(wordCounts.entries())
    .filter(([, count]) => count >= 2 || words.length < 40)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map(([word]) => word);

  const allTerms = Array.from(new Set([...entities, ...topics]));
  return { entities, topics, allTerms };
}

export function findAutoConnections(
  targetNote: Note,
  allNotes: Note[],
  explicitLinkedIds: Set<string>,
): AutoConnectionItem[] {
  const targetExtraction = extractNoteEntities(targetNote);
  const targetMap = new Map<string, string>();
  for (const term of targetExtraction.allTerms) {
    targetMap.set(term.toLowerCase(), term);
  }
  for (const tag of targetNote.tags) {
    targetMap.set(tag.toLowerCase(), `#${tag}`);
  }

  if (targetMap.size === 0) return [];

  const results: AutoConnectionItem[] = [];

  for (const other of allNotes) {
    if (other.id === targetNote.id || explicitLinkedIds.has(other.id)) continue;

    const otherExtraction = extractNoteEntities(other);
    const otherSet = new Set<string>(
      otherExtraction.allTerms.map((t) => t.toLowerCase()),
    );
    for (const tag of other.tags) {
      otherSet.add(tag.toLowerCase());
    }

    const shared: string[] = [];
    for (const [lower, display] of targetMap.entries()) {
      if (otherSet.has(lower)) {
        shared.push(display);
      }
    }

    if (shared.length >= 1) {
      // Weight multi-word entities slightly higher
      const score = shared.reduce(
        (acc, item) => acc + (item.includes(' ') ? 2 : 1),
        0,
      );
      if (score >= 2 || shared.length >= 2) {
        results.push({
          note: other,
          sharedEntities: shared.slice(0, 4),
          score,
        });
      }
    }
  }

  return results.sort((a, b) => b.score - a.score).slice(0, 5);
}
