import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  KeyRound,
  RefreshCw,
  Send,
  Square,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  AnalystApiError,
  checkServerAiStatus,
  GROQ_FREE_MODELS,
  runAnalystTurn,
  type AIProvider,
  type ConversationState,
  type ServerAiStatus,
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
  provider?: AIProvider;
  toolsUsed?: string[];
  proposals?: TaskProposal[];
}

const EMPTY_CONVERSATION: ConversationState = { gemini: [], groq: [] };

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
  const [convState, setConvState] = useState<ConversationState>(EMPTY_CONVERSATION);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [provider, setProvider] = useState<AIProvider>('gemini');
  const [groqModel, setGroqModel] = useState<string>('auto');
  const [errorState, setErrorState] = useState<{
    message: string;
    lastPrompt: string;
    needsKey?: boolean;
  } | null>(null);

  const [serverStatus, setServerStatus] = useState<ServerAiStatus | null>(null);
  const [sessionKeys, setSessionKeys] = useState<{ gemini: string; groq: string }>({
    gemini: '',
    groq: '',
  });
  const [keyDraft, setKeyDraft] = useState<string>('');
  const [showKeyForm, setShowKeyForm] = useState<boolean>(false);

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    void checkServerAiStatus().then((st) => {
      if (!active) return;
      setServerStatus(st);
      if (!st.geminiConfigured && st.groqConfigured) {
        setProvider('groq');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, thinking, errorState]);

  const isProviderServerConfigured = (p: AIProvider) =>
    p === 'gemini' ? serverStatus?.geminiConfigured === true : serverStatus?.groqConfigured === true;

  const isProviderConnected = (p: AIProvider) =>
    isProviderServerConfigured(p) || Boolean(sessionKeys[p]);

  const sendMessage = async (
    promptText: string,
    opts?: {
      baseState?: ConversationState;
      hideUserBubble?: boolean;
      overrideProvider?: AIProvider;
      overrideKey?: string;
    }
  ) => {
    const trimmed = promptText.trim();
    if (!trimmed || !engine || !model || !collections || thinking) return;

    const activeProvider = opts?.overrideProvider ?? provider;
    const activeState = opts?.baseState ?? convState;
    const effectiveKey = opts?.overrideKey ?? sessionKeys[activeProvider];

    setErrorState(null);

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
        provider: activeProvider,
        state: activeState,
        userMessage: trimmed,
        context: {
          engine,
          model,
          asOf,
          collections,
        },
        groqModel,
        sessionApiKey: effectiveKey,
        abortSignal: controller.signal,
      });

      setConvState(result.updatedState);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: result.answerText,
          provider: activeProvider,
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
            provider: activeProvider,
            toolsUsed: [],
          },
        ]);
      } else {
        const needsKey =
          err instanceof AnalystApiError &&
          (err.code === 'GEMINI_API_KEY_NOT_CONFIGURED' ||
            err.code === 'GROQ_API_KEY_NOT_CONFIGURED' ||
            err.status === 503 ||
            err.status === 401 ||
            err.status === 403);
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
    void sendMessage(retryPrompt, { baseState: convState, hideUserBubble: true });
  };

  const handleSaveSessionKey = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = keyDraft.trim();
    if (!cleaned) return;

    // Auto-detect provider if prefix clearly matches Groq (gsk_) or Gemini (AIza)
    let targetProvider = provider;
    if (cleaned.startsWith('gsk_')) targetProvider = 'groq';
    else if (cleaned.startsWith('AIza')) targetProvider = 'gemini';

    if (targetProvider !== provider) setProvider(targetProvider);
    setSessionKeys((prev) => ({ ...prev, [targetProvider]: cleaned }));
    setKeyDraft('');
    setShowKeyForm(false);

    if (errorState?.needsKey) {
      const retryPrompt = errorState.lastPrompt;
      setErrorState(null);
      void sendMessage(retryPrompt, {
        baseState: convState,
        hideUserBubble: true,
        overrideProvider: targetProvider,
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

    void sendMessage(followUp, { baseState: convState });
  };

  const handleClearChat = () => {
    abortRef.current?.abort();
    setMessages([]);
    setConvState(EMPTY_CONVERSATION);
    setErrorState(null);
    setThinking(false);
  };

  const ready = Boolean(engine && model && collections);
  const currentServerConfigured = isProviderServerConfigured(provider);
  const currentConnected = isProviderConnected(provider);

  return (
    <aside className="min-w-0 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col lg:sticky lg:top-[64px] lg:h-[calc(100vh-5rem)]">
      {/* Header */}
      <div className="px-4 py-3 bg-stone-50/90 dark:bg-slate-900 border-b border-stone-200 dark:border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Metrics Q&amp;A
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Query live 2025 numbers, edits &amp; 2027 model
            </p>
          </div>

          <div className="flex items-center gap-1">
            {!currentServerConfigured && (
              <button
                type="button"
                onClick={() => setShowKeyForm((s) => !s)}
                title={
                  sessionKeys[provider]
                    ? `Session ${provider} key active (click to manage)`
                    : `Configure ${provider} API key for Metrics Q&A`
                }
                aria-label="Configure Metrics Q&A API key"
                className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md cursor-pointer transition-colors border ${
                  sessionKeys[provider]
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900'
                    : 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900'
                }`}
              >
                <KeyRound className="w-2.5 h-2.5" />
                <span>{sessionKeys[provider] ? 'Key active' : 'Metrics Q&A key'}</span>
              </button>
            )}
            {currentServerConfigured && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 px-2 py-0.5 rounded-md">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                Connected
              </span>
            )}
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearChat}
                title="Clear conversation"
                aria-label="Clear conversation"
                className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-stone-200/60 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Provider Switcher: Gemini | Groq */}
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="inline-flex rounded-lg bg-stone-200/70 dark:bg-slate-800 p-0.5">
            <button
              type="button"
              onClick={() => {
                setProvider('gemini');
                setErrorState(null);
              }}
              className={`px-2.5 py-0.5 rounded-md font-semibold transition-colors cursor-pointer ${
                provider === 'gemini'
                  ? 'bg-[#3C78D8] text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              Gemini
            </button>
            <button
              type="button"
              onClick={() => {
                setProvider('groq');
                setErrorState(null);
              }}
              className={`px-2.5 py-0.5 rounded-md font-semibold transition-colors cursor-pointer ${
                provider === 'groq'
                  ? 'bg-[#FFE70B] text-slate-900 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              Groq
            </button>
          </div>
          {provider === 'gemini' ? (
            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
              gemini-3-flash-preview
            </span>
          ) : (
            <select
              aria-label="Groq free model"
              value={groqModel}
              onChange={(e) => setGroqModel(e.target.value)}
              className="max-w-[175px] px-2 py-0.5 rounded-md text-[10px] font-mono bg-white dark:bg-slate-950 border border-stone-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
            >
              {GROQ_FREE_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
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

      {/* Session-Only API Key Card (supports Gemini or Groq) */}
      {!currentServerConfigured && showKeyForm && (
        <div className="px-3.5 py-2.5 bg-amber-50/90 dark:bg-amber-950/35 border-b border-amber-200 dark:border-amber-900/70 space-y-1.5 text-xs shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-300">
              <KeyRound className="w-3.5 h-3.5" />
              <span>{provider === 'groq' ? 'Groq' : 'Gemini'} API Key (This Tab Only)</span>
            </div>
            {sessionKeys[provider] && (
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
            Paste a <strong>Gemini</strong> or <strong>Groq</strong> (<code className="text-[10px]">gsk_...</code>) key in memory for this session.
          </p>
          <form onSubmit={handleSaveSessionKey} className="flex items-center gap-1.5">
            <input
              type="password"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder={provider === 'groq' ? 'Paste Groq key (gsk_...)' : 'Paste Gemini or Groq key...'}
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
            {sessionKeys[provider] && (
              <button
                type="button"
                onClick={() => setSessionKeys((prev) => ({ ...prev, [provider]: '' }))}
                className="px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Clear
              </button>
            )}
          </form>
        </div>
      )}

      {/* Messages / Empty State */}
      <div className="p-3.5 flex-1 min-h-0 overflow-y-auto space-y-3">
        {messages.length === 0 ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-stone-200 dark:border-slate-800 bg-stone-50/70 dark:bg-slate-800/35 p-3 text-xs text-slate-700 dark:text-slate-300 space-y-1">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Query 2025 performance or the 2027 model
              </p>
              <p className="leading-relaxed text-[11px] text-slate-600 dark:text-slate-400">
                Figures pull from live campaign data, saved edits, and tasks. Proposed tasks wait for your confirmation.
              </p>
              {!currentConnected && serverStatus !== null && !showKeyForm && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowKeyForm(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-amber-100 hover:bg-amber-200 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200 border border-amber-300 dark:border-amber-800 cursor-pointer"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>Connect {provider === 'groq' ? 'Groq' : 'Gemini'} key for Metrics Q&amp;A</span>
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Suggested questions
              </p>
              <div className="flex flex-col gap-1.5">
                {SUGGESTION_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={!ready || thinking}
                    onClick={() => void sendMessage(chip)}
                    className="text-left text-xs px-3 py-2 rounded-lg border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#3C78D8] hover:bg-blue-50/40 dark:hover:bg-blue-950/25 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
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
                    <span>{msg.provider === 'groq' ? 'Groq tools:' : 'Gemini tools:'}</span>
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
            <span className="font-semibold animate-pulse">
              Thinking ({provider === 'groq' ? 'Groq' : 'Gemini'})…
            </span>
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
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRetry}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Retry
              </button>
              {provider === 'gemini' && (
                <button
                  type="button"
                  onClick={() => {
                    setProvider('groq');
                    setErrorState(null);
                    setShowKeyForm(true);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
                >
                  Switch to Groq
                </button>
              )}
            </div>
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
            placeholder="Ask about metrics, campaigns, or 2027..."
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
