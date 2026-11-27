import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  KeyRound,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  AnalystApiError,
  checkGeminiServerStatus,
  runAnalystTurn,
  type GeminiContent,
} from '../ai/geminiClient';
import { SUGGESTION_CHIPS, type TaskProposal } from '../ai/geminiTools';
import type {
  GCEngine,
  GCModel,
  OverviewResult,
  PersistedCollections,
} from '../types/gc';
import { formatINR, formatNumber, formatShortDate } from '../utils/format';

interface AiAnalystPanelProps {
  asOf: string;
  overview: OverviewResult | null;
  engine: GCEngine | null;
  model: GCModel | null;
  collections: PersistedCollections | null;
  onConfirmProposal: (proposal: TaskProposal) => string | null;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  toolsUsed?: string[];
  proposals?: TaskProposal[];
}

function renderFormattedText(text: string): React.ReactNode {
  const lines = text.split('\n');
  const nodes: React.ReactNode[] = [];
  let i = 0;

  const formatInline = (line: string): React.ReactNode => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={idx}>{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={idx}
            className="px-1 py-0.5 rounded bg-stone-200/70 dark:bg-slate-700/70 text-[11px] font-mono"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return part;
    });
  };

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim().startsWith('|') && i + 1 < lines.length && lines[i + 1].includes('---')) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i]);
        i++;
      }
      const parseRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = parseRow(tableLines[0]);
      const rows = tableLines.slice(2).map(parseRow);
      nodes.push(
        <div key={`tbl-${i}`} className="overflow-x-auto my-1.5">
          <table className="w-full text-[11px] border-collapse border border-stone-200 dark:border-slate-700 rounded">
            <thead>
              <tr className="bg-stone-100 dark:bg-slate-800">
                {headers.map((h, hi) => (
                  <th
                    key={hi}
                    className="px-2 py-1 text-left font-semibold border-b border-stone-200 dark:border-slate-700"
                  >
                    {formatInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className="border-b border-stone-100 dark:border-slate-800">
                  {r.map((cell, ci) => (
                    <td key={ci} className="px-2 py-1 tabular-nums">
                      {formatInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (/^\s*[-*•]\s+/.test(line)) {
      const bullets: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        bullets.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
        i++;
      }
      nodes.push(
        <ul key={`ul-${i}`} className="list-disc pl-4 space-y-1 my-1">
          {bullets.map((b, bi) => (
            <li key={bi}>{formatInline(b)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (line.trim() === '') {
      nodes.push(<div key={`sp-${i}`} className="h-1.5" />);
    } else {
      nodes.push(
        <p key={`p-${i}`} className="leading-relaxed">
          {formatInline(line)}
        </p>
      );
    }
    i++;
  }

  return <div className="space-y-1">{nodes}</div>;
}

export const AiAnalystPanel: React.FC<AiAnalystPanelProps> = ({
  asOf,
  overview,
  engine,
  model,
  collections,
  onConfirmProposal,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [history, setHistory] = useState<GeminiContent[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [errorState, setErrorState] = useState<{
    message: string;
    lastPrompt: string;
    needsKey?: boolean;
  } | null>(null);

  // Server status & in-memory session-only key fallback (never persisted or hardcoded)
  const [serverConfigured, setServerConfigured] = useState<boolean | null>(null);
  const [sessionApiKey, setSessionApiKey] = useState<string>('');
  const [keyDraft, setKeyDraft] = useState<string>('');
  const [showKeyForm, setShowKeyForm] = useState<boolean>(false);

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    void checkGeminiServerStatus().then((ok) => {
      if (!active) return;
      setServerConfigured(ok);
      if (!ok) setShowKeyForm(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, thinking, errorState]);

  const sendMessage = async (
    promptText: string,
    opts?: {
      baseHistory?: GeminiContent[];
      hideUserBubble?: boolean;
      overrideKey?: string;
    }
  ) => {
    const trimmed = promptText.trim();
    if (!trimmed || !engine || !model || !collections || thinking) return;

    setErrorState(null);
    const activeHistory = opts?.baseHistory ?? history;
    const effectiveKey = opts?.overrideKey ?? sessionApiKey;

    if (!opts?.hideUserBubble) {
      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: 'user', text: trimmed },
      ]);
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setThinking(true);

    try {
      const result = await runAnalystTurn({
        history: activeHistory,
        userMessage: trimmed,
        context: {
          engine,
          model,
          asOf,
          collections,
        },
        sessionApiKey: effectiveKey,
        abortSignal: controller.signal,
      });

      setHistory(result.updatedHistory);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: result.answerText,
          toolsUsed: Array.from(new Set(result.toolsUsed)),
          proposals: result.proposals,
        },
      ]);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: 'Stopped by user.',
            toolsUsed: [],
          },
        ]);
      } else {
        const needsKey =
          err instanceof AnalystApiError &&
          (err.code === 'GEMINI_API_KEY_NOT_CONFIGURED' || err.status === 503 || err.status === 401 || err.status === 403);
        if (needsKey) setShowKeyForm(true);
        setErrorState({
          message: err instanceof Error ? err.message : 'Request failed.',
          lastPrompt: trimmed,
          needsKey,
        });
      }
    } finally {
      abortRef.current = null;
      setThinking(false);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleRetry = () => {
    if (!errorState) return;
    const retryPrompt = errorState.lastPrompt;
    setErrorState(null);
    void sendMessage(retryPrompt, { baseHistory: history, hideUserBubble: true });
  };

  const handleSaveSessionKey = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = keyDraft.trim();
    if (!cleaned) return;
    setSessionApiKey(cleaned);
    setKeyDraft('');
    setShowKeyForm(false);

    if (errorState?.needsKey) {
      const retryPrompt = errorState.lastPrompt;
      setErrorState(null);
      void sendMessage(retryPrompt, {
        baseHistory: history,
        hideUserBubble: true,
        overrideKey: cleaned,
      });
    } else {
      setErrorState(null);
    }
  };

  const handleProposalAction = (
    messageId: string,
    proposal: TaskProposal,
    action: 'confirm' | 'dismiss'
  ) => {
    if (proposal.status !== 'pending') return;

    let createdId: string | null = null;
    if (action === 'confirm') {
      createdId = onConfirmProposal(proposal);
    }

    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId || !m.proposals) return m;
        return {
          ...m,
          proposals: m.proposals.map((p) =>
            p.proposal_id === proposal.proposal_id
              ? {
                  ...p,
                  status: action === 'confirm' ? 'confirmed' : 'dismissed',
                  created_task_id: createdId ?? undefined,
                }
              : p
          ),
        };
      })
    );

    const followUp =
      action === 'confirm'
        ? `user confirmed task "${proposal.title}"${createdId ? ` (saved as ${createdId})` : ''}`
        : `user dismissed it ("${proposal.title}")`;

    void sendMessage(followUp, { baseHistory: history });
  };

  const handleClearChat = () => {
    abortRef.current?.abort();
    setMessages([]);
    setHistory([]);
    setErrorState(null);
    setThinking(false);
  };

  const ready = Boolean(engine && model && collections);
  const keyConnected = serverConfigured === true || Boolean(sessionApiKey);

  return (
    <aside className="min-w-0 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden flex flex-col lg:sticky lg:top-[64px] lg:h-[calc(100vh-5rem)]">
      {/* Header */}
      <div className="px-4 py-3.5 bg-gradient-to-r from-[#3C78D8]/8 via-blue-50/60 to-amber-50/70 dark:from-[#3C78D8]/20 dark:via-slate-900 dark:to-amber-950/20 border-b border-stone-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#3C78D8] text-[#FFE70B] flex items-center justify-center shadow-xs">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              AI Growth Analyst
              <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-[#FFE70B] text-slate-900">
                Gemini
              </span>
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tool-calling over live <code className="text-[10px]">GC.*</code> state
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {serverConfigured === false && (
            <button
              type="button"
              onClick={() => setShowKeyForm((s) => !s)}
              title={sessionApiKey ? 'Session API key active (click to manage)' : 'Set session Gemini API key'}
              aria-label="Configure session Gemini API key"
              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full cursor-pointer transition-colors ${
                sessionApiKey
                  ? 'bg-emerald-100/80 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              <KeyRound className="w-2.5 h-2.5" />
              <span>{sessionApiKey ? 'Session key' : 'Set key'}</span>
            </button>
          )}
          {serverConfigured === true && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-100/80 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Server key
            </span>
          )}
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClearChat}
              title="Clear conversation"
              aria-label="Clear conversation"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-stone-200/60 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Live Context Strip */}
      {overview && (
        <div className="px-3.5 py-2 bg-stone-50/90 dark:bg-slate-800/50 border-b border-stone-200 dark:border-slate-800 grid grid-cols-2 gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
          <div className="flex items-center justify-between bg-white dark:bg-slate-900 px-2 py-1 rounded-lg border border-stone-200/70 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Snapshot</span>
            <strong className="text-slate-900 dark:text-slate-100 tabular-nums">{formatShortDate(asOf)}</strong>
          </div>
          <div className="flex items-center justify-between bg-white dark:bg-slate-900 px-2 py-1 rounded-lg border border-stone-200/70 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Visitors</span>
            <strong className="text-[#3C78D8] dark:text-blue-400 tabular-nums">
              {formatNumber(overview.funnel.verified_unique_visitors)}
            </strong>
          </div>
          <div className="flex items-center justify-between bg-white dark:bg-slate-900 px-2 py-1 rounded-lg border border-stone-200/70 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Regs</span>
            <strong className="text-slate-900 dark:text-slate-100 tabular-nums">
              {formatNumber(overview.funnel.registrations)}
            </strong>
          </div>
          <div className="flex items-center justify-between bg-white dark:bg-slate-900 px-2 py-1 rounded-lg border border-stone-200/70 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Spend</span>
            <strong className="text-slate-900 dark:text-slate-100 tabular-nums">
              {formatINR(overview.funnel.spend_inr)}
            </strong>
          </div>
        </div>
      )}

      {/* Session-Only Gemini API Key Fallback Card */}
      {serverConfigured === false && showKeyForm && (
        <div className="p-3.5 bg-amber-50/90 dark:bg-amber-950/35 border-b border-amber-200 dark:border-amber-900/70 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-300">
              <KeyRound className="w-3.5 h-3.5" />
              <span>Connect Gemini API Key (Session-Only)</span>
            </div>
            {sessionApiKey && (
              <button
                type="button"
                onClick={() => setShowKeyForm(false)}
                className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Close
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
            No server <code className="text-[10px]">GEMINI_API_KEY</code> detected. Paste your key for this browser tab only (held in memory, never saved to client code or storage).
          </p>
          <form onSubmit={handleSaveSessionKey} className="flex items-center gap-1.5">
            <input
              type="password"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder="Paste Gemini API key (AIza...)"
              autoComplete="off"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-amber-300 dark:border-amber-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
            />
            <button
              type="submit"
              disabled={!keyDraft.trim()}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[#3C78D8] hover:bg-blue-700 disabled:opacity-50 text-white cursor-pointer whitespace-nowrap"
            >
              Use key
            </button>
            {sessionApiKey && (
              <button
                type="button"
                onClick={() => setSessionApiKey('')}
                className="px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Clear
              </button>
            )}
          </form>
        </div>
      )}

      {/* Messages / Empty State */}
      <div className="p-3.5 flex-1 overflow-y-auto space-y-3 min-h-[260px]">
        {messages.length === 0 ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-blue-200/80 dark:border-blue-900/60 bg-gradient-to-br from-blue-50/80 to-stone-50 dark:from-blue-950/30 dark:to-slate-900 p-3 text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-[#3C78D8] dark:text-blue-400">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Ask the Live Growth Analyst</span>
              </div>
              <p className="leading-relaxed text-[11px]">
                Every answer is computed via Gemini tool calls over your current edits, tasks, and 2027 forecast. Task actions always ask for your confirmation first.
              </p>
              {!keyConnected && serverConfigured === false && (
                <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                  Enter a session key above (or add <code>GEMINI_API_KEY</code> to <code>.env.local</code>) to run live queries.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Try a question
              </p>
              <div className="flex flex-col gap-1.5">
                {SUGGESTION_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={!ready || thinking}
                    onClick={() => void sendMessage(chip)}
                    className="text-left text-xs px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50/70 dark:bg-slate-800/40 hover:border-[#3C78D8]/60 hover:bg-blue-50/50 dark:hover:bg-blue-950/30 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`space-y-2 ${msg.role === 'user' ? 'flex flex-col items-end' : ''}`}
              >
                <div
                  className={`rounded-2xl px-3.5 py-2.5 text-xs max-w-[95%] break-words ${
                    msg.role === 'user'
                      ? 'bg-[#3C78D8] text-white rounded-br-sm'
                      : 'bg-stone-50 dark:bg-slate-800/80 border border-stone-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-bl-sm'
                  }`}
                >
                  {msg.role === 'user' ? msg.text : renderFormattedText(msg.text)}
                </div>

                {msg.proposals?.map((prop) => (
                  <div
                    key={prop.proposal_id}
                    className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 p-3 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                        Proposed Task
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                          prop.status === 'confirmed'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : prop.status === 'dismissed'
                            ? 'bg-stone-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            : 'bg-[#FFE70B] text-slate-900'
                        }`}
                      >
                        {prop.status === 'confirmed'
                          ? `Saved (${prop.created_task_id ?? 'done'})`
                          : prop.status === 'dismissed'
                          ? 'Dismissed'
                          : 'Awaiting confirmation'}
                      </span>
                    </div>

                    <div className="font-bold text-slate-900 dark:text-slate-100">{prop.title}</div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                      <div>
                        Owner: <strong>{prop.owner}</strong> · Due: <strong>{prop.due}</strong>
                      </div>
                      <div>
                        KPI: <strong>{prop.kpi}</strong>
                      </div>
                      {prop.reason && <div className="text-slate-500 dark:text-slate-400">{prop.reason}</div>}
                    </div>

                    {prop.status === 'pending' && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={thinking}
                          onClick={() => handleProposalAction(msg.id, prop, 'confirm')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#3C78D8] hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-3 h-3" />
                          Confirm
                        </button>
                        <button
                          type="button"
                          disabled={thinking}
                          onClick={() => handleProposalAction(msg.id, prop, 'dismiss')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-stone-100 cursor-pointer disabled:opacity-50"
                        >
                          <X className="w-3 h-3" />
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {msg.role === 'assistant' && msg.toolsUsed && msg.toolsUsed.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400 px-1">
                    <Wrench className="w-2.5 h-2.5 shrink-0" />
                    <span>Tools:</span>
                    {msg.toolsUsed.map((t) => (
                      <span
                        key={t}
                        className="font-mono px-1.5 py-0.5 rounded bg-stone-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {!thinking && (
              <div className="flex flex-wrap gap-1 pt-1">
                {SUGGESTION_CHIPS.slice(0, 3).map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => void sendMessage(chip)}
                    className="text-[10px] px-2 py-1 rounded-full border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-800/50 hover:border-[#3C78D8] text-slate-600 dark:text-slate-300 cursor-pointer truncate max-w-full"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {thinking && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 px-3 py-2 text-xs text-[#3C78D8] dark:text-blue-300">
            <span className="font-semibold animate-pulse">Thinking…</span>
            <button
              type="button"
              onClick={handleStop}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-blue-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-stone-100 cursor-pointer"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              Stop
            </button>
          </div>
        )}

        {errorState && (
          <div className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-800 dark:text-red-200 space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-snug">{errorState.message}</p>
            </div>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Retry
            </button>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Chat Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const val = input;
          setInput('');
          void sendMessage(val);
        }}
        className="p-3 bg-stone-50/80 dark:bg-slate-900 border-t border-stone-200 dark:border-slate-800"
      >
        <div className="flex items-center gap-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-1.5 focus-within:ring-2 focus-within:ring-[#3C78D8]">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={!ready || thinking}
            placeholder="Ask about campaigns, goals, or 2027 plan..."
            className="w-full bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!ready || thinking || !input.trim()}
            aria-label="Send message"
            className="p-1.5 rounded-lg bg-[#3C78D8] hover:bg-blue-700 disabled:bg-stone-200 dark:disabled:bg-slate-700 text-white disabled:text-slate-400 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>
    </aside>
  );
};
