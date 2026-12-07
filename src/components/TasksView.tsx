import { useMemo, useState } from 'react';
import type { Note } from '../types/note';
import { extractTasksFromNotes } from '../utils/tasks';

interface TasksViewProps {
  notes: Note[];
  onToggleTask: (noteId: string, lineIndex: number) => void;
  onSelectNote: (noteId: string) => void;
  onClose: () => void;
}

type TaskFilter = 'open' | 'completed' | 'all';

export function TasksView({
  notes,
  onToggleTask,
  onSelectNote,
  onClose,
}: TasksViewProps) {
  const [filter, setFilter] = useState<TaskFilter>('open');

  const allTasks = useMemo(() => extractTasksFromNotes(notes), [notes]);
  const openCount = allTasks.filter((t) => !t.completed).length;
  const completedCount = allTasks.length - openCount;

  const visibleTasks = useMemo(() => {
    if (filter === 'open') return allTasks.filter((t) => !t.completed);
    if (filter === 'completed') return allTasks.filter((t) => t.completed);
    return allTasks;
  }, [allTasks, filter]);

  return (
    <section className="tasks-pane" aria-label="Tasks Dashboard">
      <header className="graph-header">
        <div>
          <h2>All Tasks</h2>
          <p className="graph-stats">
            {openCount} open · {completedCount} completed across {notes.length} note
            {notes.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="graph-actions">
          <div className="view-mode-group" role="group" aria-label="Filter tasks">
            {(['open', 'completed', 'all'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                className={`mode-btn ${filter === tab ? 'is-active' : ''}`}
                onClick={() => setFilter(tab)}
              >
                {tab === 'open' ? 'Open' : tab === 'completed' ? 'Completed' : 'All'}
              </button>
            ))}
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            Back to Editor
          </button>
        </div>
      </header>

      <div className="tasks-scroll">
        {visibleTasks.length === 0 ? (
          <div className="tasks-empty">
            {allTasks.length === 0
              ? 'No tasks found yet. Add `- [ ] Task` in any note to track it here.'
              : filter === 'open'
                ? 'All tasks are completed!'
                : 'No completed tasks yet.'}
          </div>
        ) : (
          <ul className="tasks-list">
            {visibleTasks.map((task) => (
              <li
                key={`${task.noteId}-${task.lineIndex}`}
                className={`task-row ${task.completed ? 'is-completed' : ''}`}
              >
                <label className="task-check-label">
                  <input
                    type="checkbox"
                    checked={task.completed}
                    onChange={() => onToggleTask(task.noteId, task.lineIndex)}
                  />
                  <span className="task-text">{task.text}</span>
                </label>

                <button
                  type="button"
                  className="task-source-btn"
                  onClick={() => {
                    onSelectNote(task.noteId);
                    onClose();
                  }}
                >
                  {task.noteTitle}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
