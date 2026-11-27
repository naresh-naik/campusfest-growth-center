import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Plus,
  Trash2,
  User,
} from 'lucide-react';
import type { BetItem, CampaignRecord, TaskDraft, TaskItem } from '../types/gc';
import { TEAM_OWNERS } from './CreateTaskConfirmModal';

interface TasksTabProps {
  tasks: TaskItem[];
  bets: BetItem[];
  campaigns: CampaignRecord[];
  onRequestCreateTask: (draft: TaskDraft) => void;
  onMoveTask: (taskId: string, status: TaskItem['status']) => void;
  onDeleteTask: (taskId: string) => void;
}

const COLUMNS: Array<{
  status: TaskItem['status'];
  title: string;
  accent: string;
}> = [
  { status: 'todo', title: 'To do', accent: 'bg-slate-500' },
  { status: 'in_progress', title: 'Doing', accent: 'bg-[#3C78D8]' },
  { status: 'done', title: 'Done', accent: 'bg-emerald-500' },
];

export const TasksTab: React.FC<TasksTabProps> = ({
  tasks,
  bets,
  campaigns,
  onRequestCreateTask,
  onMoveTask,
  onDeleteTask,
}) => {
  const [title, setTitle] = useState('');
  const [owner, setOwner] = useState<string>(TEAM_OWNERS[0]);
  const [due, setDue] = useState('');
  const [kpi, setKpi] = useState('');
  const [betId, setBetId] = useState('');
  const [campaign, setCampaign] = useState('');
  const [notes, setNotes] = useState('');

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onRequestCreateTask({
      title: title.trim(),
      owner,
      due,
      kpi: kpi.trim(),
      bet_id: betId,
      campaign: campaign || undefined,
      source: 'manual',
      notes: notes.trim(),
    });
    setTitle('');
    setDue('');
    setKpi('');
    setBetId('');
    setCampaign('');
    setNotes('');
  };

  const overdueCount = useMemo(
    () => tasks.filter((t) => Boolean(t.due) && t.due < todayIso && t.status !== 'done').length,
    [tasks, todayIso]
  );

  const activeCount = useMemo(
    () => tasks.filter((t) => t.status !== 'done').length,
    [tasks]
  );

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Active Work Header */}
      <section className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Task Execution Board ({activeCount} active · {tasks.length} total tasks)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Active work appears first · Overdue items (due before {todayIso} and not Done) show a red border
            </p>
          </div>
          {overdueCount > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300 border border-red-200 dark:border-red-900">
              <AlertCircle className="w-3.5 h-3.5" />
              {overdueCount} overdue
            </span>
          )}
        </div>
      </section>

      {/* Three-Column Kanban Board (Active Work Above Creation) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
        {COLUMNS.map((col) => {
          const colTasks = tasks.filter((t) => t.status === col.status);
          return (
            <section
              key={col.status}
              className="bg-stone-100/70 dark:bg-slate-900/70 border border-stone-200 dark:border-slate-800 rounded-2xl p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${col.accent}`} />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    {col.title}
                  </h3>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-stone-200 dark:border-slate-700 tabular-nums">
                  {colTasks.length}
                </span>
              </div>

              {colTasks.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500 border border-dashed border-stone-300 dark:border-slate-800 rounded-xl">
                  No tasks in {col.title}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {colTasks.map((task) => {
                    const isOverdue =
                      Boolean(task.due) && task.due < todayIso && task.status !== 'done';
                    return (
                      <article
                        key={task._id}
                        className={`min-w-0 break-words rounded-xl bg-white dark:bg-slate-900 p-3.5 shadow-2xs space-y-2.5 transition-all ${
                          isOverdue
                            ? 'border-2 border-red-500 ring-2 ring-red-500/15'
                            : 'border border-stone-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[10px] font-bold text-slate-500 dark:text-slate-400">
                                {task._id}
                              </span>
                              <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-stone-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {task.source || 'plan'}
                              </span>
                              {task.bet_id && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-[#3C78D8] dark:bg-blue-950/60 dark:text-blue-300">
                                  {task.bet_id}
                                </span>
                              )}
                              {task.campaign && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                                  {task.campaign}
                                </span>
                              )}
                              {isOverdue && (
                                <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300">
                                  Overdue
                                </span>
                              )}
                            </div>
                            <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                              {task.title}
                            </h4>
                          </div>

                          <button
                            type="button"
                            onClick={() => onDeleteTask(task._id)}
                            aria-label={`Delete task ${task._id}`}
                            title="Delete task"
                            className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {task.kpi && (
                          <div className="text-[11px] text-slate-700 dark:text-slate-300 bg-stone-50 dark:bg-slate-800/50 px-2.5 py-1 rounded-lg">
                            <span className="text-slate-500 dark:text-slate-400">KPI: </span>
                            <strong>{task.kpi}</strong>
                          </div>
                        )}

                        {task.notes && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                            {task.notes}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 pt-1 border-t border-stone-100 dark:border-slate-800">
                          <span className="inline-flex items-center gap-1 font-medium text-slate-800 dark:text-slate-200">
                            <User className="w-3 h-3 text-[#3C78D8]" />
                            {task.owner || 'Unassigned'}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 tabular-nums ${
                              isOverdue ? 'text-red-600 dark:text-red-400 font-bold' : ''
                            }`}
                          >
                            <Calendar className="w-3 h-3" />
                            {task.due || 'No due date'}
                          </span>
                        </div>

                        {/* Move buttons */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {task.status !== 'todo' && (
                            <button
                              type="button"
                              onClick={() => onMoveTask(task._id, 'todo')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold bg-stone-100 hover:bg-stone-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              <ArrowLeft className="w-3 h-3" />
                              To do
                            </button>
                          )}
                          {task.status !== 'in_progress' && (
                            <button
                              type="button"
                              onClick={() => onMoveTask(task._id, 'in_progress')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 text-[#3C78D8] dark:text-blue-300 cursor-pointer"
                            >
                              {task.status === 'todo' ? (
                                <>
                                  <span>Doing</span>
                                  <ArrowRight className="w-3 h-3" />
                                </>
                              ) : (
                                <>
                                  <ArrowLeft className="w-3 h-3" />
                                  <span>Doing</span>
                                </>
                              )}
                            </button>
                          )}
                          {task.status !== 'done' && (
                            <button
                              type="button"
                              onClick={() => onMoveTask(task._id, 'done')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 cursor-pointer ml-auto"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Done</span>
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Add Task Form (below active board) */}
      <section className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            Create New Task
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Assign an owner, due date, and target KPI; opens confirmation before saving.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end text-xs">
          <div className="sm:col-span-2">
            <label htmlFor="task-new-title" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Task title
            </label>
            <input
              id="task-new-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Launch D-3 WhatsApp reconfirm flow"
              required
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-stone-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
            />
          </div>

          <div>
            <label htmlFor="task-new-owner" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Owner
            </label>
            <select
              id="task-new-owner"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-stone-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
            >
              {TEAM_OWNERS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="task-new-due" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Due date
            </label>
            <input
              id="task-new-due"
              type="date"
              value={due}
              onChange={(e) => setDue(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-stone-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8] tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="task-new-bet" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Linked bet
            </label>
            <select
              id="task-new-bet"
              value={betId}
              onChange={(e) => setBetId(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-stone-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
            >
              <option value="">None</option>
              {bets.map((b) => (
                <option key={b._id} value={b._id}>
                  {b._id} · {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="task-new-campaign" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Linked campaign
            </label>
            <select
              id="task-new-campaign"
              value={campaign}
              onChange={(e) => setCampaign(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-stone-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
            >
              <option value="">None</option>
              {campaigns.map((c) => (
                <option key={c.campaign_id} value={c.campaign_name}>
                  {c.campaign_id} · {c.campaign_name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="task-new-kpi" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              KPI
            </label>
            <input
              id="task-new-kpi"
              type="text"
              value={kpi}
              onChange={(e) => setKpi(e.target.value)}
              placeholder="e.g. D-3 reconfirm ≥ 80%"
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-stone-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
            />
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="task-new-notes" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Notes
            </label>
            <input
              id="task-new-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional context or threshold"
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-stone-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
            />
          </div>

          <div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#3C78D8] hover:bg-blue-700 text-white shadow-2xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create task
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
