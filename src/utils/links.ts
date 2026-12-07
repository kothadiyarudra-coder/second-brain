import type { Note } from '../types/note';

export interface BacklinkItem {
  sourceNote: Note;
  lineNumber: number;
  snippet: string;
}

export interface UnlinkedMentionItem {
  sourceNote: Note;
  lineNumber: number;
  snippet: string;
}

export interface OutgoingLinkItem {
  title: string;
  targetNote: Note | null;
}

export interface GraphNode {
  id: string;
  title: string;
  pinned: boolean;
  tags: string[];
  degree: number;
}

export interface GraphEdge {
  sourceId: string;
  targetId: string;
}

const WIKI_LINK_RE = /\[\[([^\]]+)\]\]/g;

export function extractWikiLinks(content: string): string[] {
  const seen = new Set<string>();
  const links: string[] = [];
  let match: RegExpExecArray | null;

  WIKI_LINK_RE.lastIndex = 0;
  while ((match = WIKI_LINK_RE.exec(content)) !== null) {
    const title = match[1].trim();
    if (!title) continue;
    const key = title.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      links.push(title);
    }
  }
  return links;
}

export function getOutgoingLinks(note: Note, allNotes: Note[]): OutgoingLinkItem[] {
  const byTitle = new Map<string, Note>();
  for (const n of allNotes) {
    const key = n.title.trim().toLowerCase();
    if (key) byTitle.set(key, n);
  }

  return extractWikiLinks(note.content).map((title) => ({
    title,
    targetNote: byTitle.get(title.toLowerCase()) ?? null,
  }));
}

export function findBacklinks(targetNote: Note, allNotes: Note[]): BacklinkItem[] {
  const targetTitle = targetNote.title.trim().toLowerCase();
  if (!targetTitle) return [];

  const results: BacklinkItem[] = [];

  for (const note of allNotes) {
    if (note.id === targetNote.id) continue;
    const lines = note.content.replace(/\r\n/g, '\n').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      WIKI_LINK_RE.lastIndex = 0;
      let match: RegExpExecArray | null;
      let matched = false;
      while ((match = WIKI_LINK_RE.exec(line)) !== null) {
        if (match[1].trim().toLowerCase() === targetTitle) {
          matched = true;
          break;
        }
      }
      if (matched) {
        results.push({
          sourceNote: note,
          lineNumber: i + 1,
          snippet: line.trim(),
        });
        break; // one entry per source note for clean display
      }
    }
  }

  return results;
}

export function findUnlinkedMentions(targetNote: Note, allNotes: Note[]): UnlinkedMentionItem[] {
  const rawTitle = targetNote.title.trim();
  if (rawTitle.length < 3) return [];

  const escaped = rawTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const mentionRe = new RegExp(`\\b${escaped}\\b`, 'i');
  const targetLower = rawTitle.toLowerCase();

  const results: UnlinkedMentionItem[] = [];

  for (const note of allNotes) {
    if (note.id === targetNote.id) continue;

    // Skip notes that already link to targetNote
    const alreadyLinked = extractWikiLinks(note.content).some(
      (link) => link.toLowerCase() === targetLower,
    );
    if (alreadyLinked) continue;

    const lines = note.content.replace(/\r\n/g, '\n').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      // Strip existing wiki links before checking plain text mention
      const withoutLinks = line.replace(WIKI_LINK_RE, '');
      if (mentionRe.test(withoutLinks)) {
        results.push({
          sourceNote: note,
          lineNumber: i + 1,
          snippet: line.trim(),
        });
        break;
      }
    }
  }

  return results;
}

export function linkFirstMentionInContent(content: string, targetTitle: string): string {
  const cleanTitle = targetTitle.trim();
  if (!cleanTitle) return content;

  const escaped = cleanTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const mentionRe = new RegExp(`\\b(${escaped})\\b`, 'i');

  // Split by existing [[...]] so we never double-wrap inside a wiki link
  const parts = content.split(/(\[\[[^\]]+\]\])/g);
  let replaced = false;

  const updated = parts.map((part) => {
    if (replaced || (part.startsWith('[[') && part.endsWith(']]'))) {
      return part;
    }
    if (mentionRe.test(part)) {
      replaced = true;
      return part.replace(mentionRe, `[[${cleanTitle}]]`);
    }
    return part;
  });

  return updated.join('');
}

export function buildKnowledgeGraph(notes: Note[]): {
  nodes: GraphNode[];
  edges: GraphEdge[];
} {
  const byTitle = new Map<string, Note>();
  for (const note of notes) {
    const key = note.title.trim().toLowerCase();
    if (key) byTitle.set(key, note);
  }

  const edgeSet = new Set<string>();
  const edges: GraphEdge[] = [];
  const degreeMap = new Map<string, number>();

  for (const note of notes) {
    degreeMap.set(note.id, 0);
  }

  for (const note of notes) {
    const targets = extractWikiLinks(note.content);
    for (const targetTitle of targets) {
      const target = byTitle.get(targetTitle.toLowerCase());
      if (!target || target.id === note.id) continue;

      const pairKey = [note.id, target.id].sort().join('::');
      if (!edgeSet.has(pairKey)) {
        edgeSet.add(pairKey);
        edges.push({ sourceId: note.id, targetId: target.id });
        degreeMap.set(note.id, (degreeMap.get(note.id) ?? 0) + 1);
        degreeMap.set(target.id, (degreeMap.get(target.id) ?? 0) + 1);
      }
    }
  }

  const nodes: GraphNode[] = notes.map((note) => ({
    id: note.id,
    title: note.title.trim() || 'Untitled note',
    pinned: note.pinned,
    tags: note.tags,
    degree: degreeMap.get(note.id) ?? 0,
  }));

  return { nodes, edges };
}
