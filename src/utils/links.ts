import type { Note } from '../types/note';
import { extractNoteEntities } from './entities';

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
  kind: 'explicit' | 'auto';
  sharedEntities?: string[];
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

export function buildKnowledgeGraph(
  notes: Note[],
  includeAutoLinks = true,
): {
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

  // 1. Explicit [[Wiki Link]] edges
  for (const note of notes) {
    const targets = extractWikiLinks(note.content);
    for (const targetTitle of targets) {
      const target = byTitle.get(targetTitle.toLowerCase());
      if (!target || target.id === note.id) continue;

      const pairKey = [note.id, target.id].sort().join('::');
      if (!edgeSet.has(pairKey)) {
        edgeSet.add(pairKey);
        edges.push({ sourceId: note.id, targetId: target.id, kind: 'explicit' });
        degreeMap.set(note.id, (degreeMap.get(note.id) ?? 0) + 1);
        degreeMap.set(target.id, (degreeMap.get(target.id) ?? 0) + 1);
      }
    }
  }

  // 2. Auto-discovered entity/topic edges
  if (includeAutoLinks) {
    const extractedById = new Map<string, Map<string, string>>();
    for (const note of notes) {
      const { allTerms } = extractNoteEntities(note);
      const termMap = new Map<string, string>();
      for (const term of allTerms) {
        termMap.set(term.toLowerCase(), term);
      }
      extractedById.set(note.id, termMap);
    }

    for (let i = 0; i < notes.length; i++) {
      for (let j = i + 1; j < notes.length; j++) {
        const a = notes[i];
        const b = notes[j];
        const pairKey = [a.id, b.id].sort().join('::');
        if (edgeSet.has(pairKey)) continue;

        const termsA = extractedById.get(a.id);
        const termsB = extractedById.get(b.id);
        if (!termsA || !termsB) continue;

        const shared: string[] = [];
        for (const [lower, display] of termsA.entries()) {
          if (termsB.has(lower)) {
            shared.push(display);
          }
        }

        const score = shared.reduce(
          (acc, item) => acc + (item.includes(' ') ? 2 : 1),
          0,
        );
        if (score >= 2 || shared.length >= 2) {
          edgeSet.add(pairKey);
          edges.push({
            sourceId: a.id,
            targetId: b.id,
            kind: 'auto',
            sharedEntities: shared.slice(0, 3),
          });
          degreeMap.set(a.id, (degreeMap.get(a.id) ?? 0) + 1);
          degreeMap.set(b.id, (degreeMap.get(b.id) ?? 0) + 1);
        }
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
