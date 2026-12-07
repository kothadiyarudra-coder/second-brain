import type { Note } from '../types/note';

export interface NoteTaskItem {
  noteId: string;
  noteTitle: string;
  lineIndex: number;
  text: string;
  completed: boolean;
}

const TASK_LINE_RE = /^\s*[-*]\s+\[([ xX])\]\s+(.*)$/;

export function extractTasksFromNotes(notes: Note[]): NoteTaskItem[] {
  const tasks: NoteTaskItem[] = [];

  for (const note of notes) {
    const lines = note.content.replace(/\r\n/g, '\n').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const match = lines[i].match(TASK_LINE_RE);
      if (!match) continue;
      const text = match[2].trim();
      if (!text) continue;
      tasks.push({
        noteId: note.id,
        noteTitle: note.title.trim() || 'Untitled note',
        lineIndex: i,
        text,
        completed: match[1].toLowerCase() === 'x',
      });
    }
  }

  return tasks;
}
