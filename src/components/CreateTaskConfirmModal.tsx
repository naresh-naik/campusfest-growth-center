import React, { useEffect, useRef, useState } from 'react';
import { Check, CheckSquare, X } from 'lucide-react';
import type { BetItem, CampaignRecord, TaskDraft } from '../types/gc';

export const TEAM_OWNERS = [
  'Meera Iyer',
  'Arjun Verma',
  'Nisha Rao',
  'Dev Malhotra',
  'Riya Kapoor',
  'Kabir Shah',
] as const;

interface CreateTaskConfirmModalProps {
  draft: TaskDraft | null;
  bets: BetItem[];
  campaigns: CampaignRecord[];
  onConfirm: (finalDraft: TaskDraft) => void;
  onCancel: () => void;
}

export const CreateTaskConfirmModal: React.FC<CreateTaskConfirmModalProps> = ({
  draft,
  bets,
  campaigns,
  onConfirm,
  onCancel,
}) => {
  const [title, setTitle] = useState('');
  const [owner, setOwner] = useState<string>(TEAM_OWNERS[0]);
  const [due, setDue] = useState('');
  const [kpi, setKpi] = useState('');
  const [betId, setBetId] = useState('');
  const [campaign, setCampaign] = useState('');
  const [notes, setNotes] = useState('');

  const titleInputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!draft) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setTitle(draft.title);
    setOwner(
      TEAM_OWNERS.includes(draft.owner as (typeof TEAM_OWNERS)[number])
        ? draft.owner
        : TEAM_OWNERS[0]
    );
    setDue(draft.due || new Date().toISOString().slice(0, 10));
    setKpi(draft.kpi);
    setBetId(draft.bet_id);
    setCampaign(draft.campaign || '');
    setNotes(draft.notes);

    const timer = window.setTimeout(() => {
      titleInputRef.current?.focus();
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [draft, onCancel]);

  if (!draft) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onConfirm({
      title: title.trim(),
      owner,
      due,
      kpi: kpi.trim(),
      bet_id: betId,
      campaign: campaign || undefined,
      source: draft.source,
      notes: notes.trim(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-task-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 shadow-xl overflow-hidden animate-fade-up">
        <div className="px-4 py-3 bg-[#FFE70B] text-slate-900 flex items-center justify-between border-b border-yellow-400">
          <div className="flex items-center gap-2">
            <CheckSquare className="w-4 h-4 text-[#3C78D8]" />
            <h3 id="confirm-task-title" className="font-display text-sm font-bold text-[#3C78D8]">
              Confirm New Task
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded-lg hover:bg-slate-900/10 cursor-pointer"
            aria-label="Cancel creating task"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3 text-xs">
          <div>
            <label htmlFor="modal-task-title" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Task title
            </label>
            <input
              ref={titleInputRef}
              id="modal-task-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-stone-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Owner
              </label>
              <select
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
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Due date
              </label>
              <input
                type="date"
                value={due}
                onChange={(e) => setDue(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-stone-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8] tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Linked bet
              </label>
              <select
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
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Linked campaign
              </label>
              <select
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
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Target KPI
            </label>
            <input
              type="text"
              value={kpi}
              onChange={(e) => setKpi(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-stone-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-stone-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-stone-200 dark:border-slate-800">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Source: <strong className="font-mono">{draft.source}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="px-3 py-1.5 rounded-xl font-semibold border border-stone-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-semibold bg-[#3C78D8] hover:bg-blue-700 text-white shadow-2xs cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Confirm &amp; Save Task
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
