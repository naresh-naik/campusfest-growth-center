import {
  GEMINI_TOOL_DECLARATIONS,
  SYSTEM_INSTRUCTION,
  executeToolCall,
  toOpenAITools,
  type TaskProposal,
  type ToolExecutionContext,
} from './geminiTools';

export type AIProvider = 'gemini' | 'groq';

export interface GeminiPart {
  text?: string;
  functionCall?: {
    name: string;
    args?: Record<string, unknown>;
  };
  functionResponse?: {
    name: string;
    response: {
      result: unknown;
    };
  };
}

export interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

export interface GroqToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface GroqMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: GroqToolCall[];
  tool_call_id?: string;
}

export interface ConversationState {
  gemini: GeminiContent[];
  groq: GroqMessage[];
}

export interface AnalystTurnResult {
  updatedState: ConversationState;
  answerText: string;
  toolsUsed: string[];
  proposals: TaskProposal[];
}

export interface ServerAiStatus {
  geminiConfigured: boolean;
  groqConfigured: boolean;
}

interface GeminiApiResponse {
  candidates?: Array<{
    content?: GeminiContent;
    finishReason?: string;
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

interface GroqApiResponse {
  choices?: Array<{
    message?: {
      role: 'assistant';
      content: string | null;
      tool_calls?: GroqToolCall[];
    };
  }>;
  error?: {
    message?: string;
    type?: string;
    code?: string;
  };
}

export class AnalystApiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export async function checkServerAiStatus(): Promise<ServerAiStatus> {
  try {
    const res = await fetch('/api/gemini/status');
    if (!res.ok) return { geminiConfigured: false, groqConfigured: false };
    const data = (await res.json()) as {
      serverConfigured?: boolean;
      geminiConfigured?: boolean;
      groqConfigured?: boolean;
    };
    return {
      geminiConfigured: Boolean(data.geminiConfigured ?? data.serverConfigured),
      groqConfigured: Boolean(data.groqConfigured),
    };
  } catch {
    return { geminiConfigured: false, groqConfigured: false };
  }
}

const MAX_TOOL_ROUNDS = 8;

async function runGeminiLoop(params: {
  state: ConversationState;
  userMessage: string;
  toolCtx: ToolExecutionContext;
  sessionApiKey?: string;
  abortSignal?: AbortSignal;
}): Promise<AnalystTurnResult> {
  const { state, userMessage, toolCtx, sessionApiKey, abortSignal } = params;
  const workingHistory: GeminiContent[] = [
    ...state.gemini,
    { role: 'user', parts: [{ text: userMessage }] },
  ];

  const toolsUsed: string[] = [];
  const proposals: TaskProposal[] = [];
  const collectedTexts: string[] = [];

  const wrappedCtx: ToolExecutionContext = {
    ...toolCtx,
    onProposeTask: (proposal) => {
      proposals.push(proposal);
      toolCtx.onProposeTask(proposal);
    },
  };

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sessionApiKey?.trim()) {
      headers['x-gemini-api-key'] = sessionApiKey.trim();
    }

    const res = await fetch('/api/gemini', {
      method: 'POST',
      headers,
      signal: abortSignal,
      body: JSON.stringify({
        contents: workingHistory,
        tools: [{ functionDeclarations: GEMINI_TOOL_DECLARATIONS }],
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        generationConfig: { temperature: 0.2 },
      }),
    });

    const data = (await res.json().catch(() => ({}))) as GeminiApiResponse & {
      error?: string | { code?: number; message?: string; status?: string };
      message?: string;
    };

    if (!res.ok) {
      const errCode =
        typeof data.error === 'string' ? data.error : data.error?.status || `HTTP_${res.status}`;
      const errMsg =
        typeof data.error === 'string'
          ? data.message || data.error
          : data.error?.message || data.message || `Gemini API returned HTTP ${res.status}`;
      if (res.status === 429) {
        throw new AnalystApiError(`Quota exceeded (HTTP 429): ${errMsg}`, 'QUOTA_EXCEEDED', 429);
      }
      throw new AnalystApiError(errMsg, errCode, res.status);
    }

    const candidateContent = data.candidates?.[0]?.content;
    if (!candidateContent || !Array.isArray(candidateContent.parts)) {
      throw new AnalystApiError('Gemini returned an empty response.', 'EMPTY_RESPONSE', 502);
    }

    workingHistory.push({ role: 'model', parts: candidateContent.parts });

    const roundText = candidateContent.parts
      .map((p) => p.text ?? '')
      .join('')
      .trim();
    if (roundText) collectedTexts.push(roundText);

    const functionCalls = candidateContent.parts.filter(
      (p): p is GeminiPart & { functionCall: { name: string; args?: Record<string, unknown> } } =>
        Boolean(p.functionCall?.name)
    );

    if (functionCalls.length === 0) {
      const answerText = collectedTexts.join('\n\n').trim() || '(No text response returned)';
      return {
        updatedState: {
          gemini: workingHistory,
          groq: [
            ...state.groq,
            { role: 'user', content: userMessage },
            { role: 'assistant', content: answerText },
          ],
        },
        answerText,
        toolsUsed,
        proposals,
      };
    }

    const responseParts: GeminiPart[] = functionCalls.map((part) => {
      const fnName = part.functionCall.name;
      const fnArgs = part.functionCall.args ?? {};
      toolsUsed.push(fnName);
      const result = executeToolCall(fnName, fnArgs, wrappedCtx);
      return {
        functionResponse: {
          name: fnName,
          response: { result },
        },
      };
    });

    workingHistory.push({ role: 'user', parts: responseParts });
  }

  const fallback =
    'Stopped after reaching the 8-round tool-calling limit without a final summary. Please try a narrower follow-up question.';
  return {
    updatedState: {
      gemini: workingHistory,
      groq: [
        ...state.groq,
        { role: 'user', content: userMessage },
        { role: 'assistant', content: fallback },
      ],
    },
    answerText: fallback,
    toolsUsed,
    proposals,
  };
}

export const GROQ_FREE_MODELS = [
  { id: 'auto', label: 'Auto (all free models)' },
  { id: 'openai/gpt-oss-120b', label: 'openai/gpt-oss-120b' },
  { id: 'qwen/qwen3.8-27b', label: 'qwen/qwen3.8-27b' },
  { id: 'qwen/qwen3-32b', label: 'qwen/qwen3-32b' },
  { id: 'openai/gpt-oss-20b', label: 'openai/gpt-oss-20b' },
  { id: 'llama-3.3-70b-versatile', label: 'llama-3.3-70b-versatile' },
  { id: 'meta-llama/llama-4-scout-17b-16e-instruct', label: 'llama-4-scout-17b' },
  { id: 'meta-llama/llama-4-maverick-17b-128e-instruct', label: 'llama-4-maverick-17b' },
  { id: 'llama-3.1-8b-instant', label: 'llama-3.1-8b-instant' },
] as const;

async function runGroqLoop(params: {
  state: ConversationState;
  userMessage: string;
  toolCtx: ToolExecutionContext;
  groqModel?: string;
  sessionApiKey?: string;
  abortSignal?: AbortSignal;
}): Promise<AnalystTurnResult> {
  const { state, userMessage, toolCtx, groqModel, sessionApiKey, abortSignal } = params;

  const baseMessages: GroqMessage[] =
    state.groq.length > 0
      ? [...state.groq]
      : [{ role: 'system', content: SYSTEM_INSTRUCTION }];

  const workingMessages: GroqMessage[] = [
    ...baseMessages,
    { role: 'user', content: userMessage },
  ];

  const openAiTools = toOpenAITools(GEMINI_TOOL_DECLARATIONS);
  const toolsUsed: string[] = [];
  const proposals: TaskProposal[] = [];
  const collectedTexts: string[] = [];

  const wrappedCtx: ToolExecutionContext = {
    ...toolCtx,
    onProposeTask: (proposal) => {
      proposals.push(proposal);
      toolCtx.onProposeTask(proposal);
    },
  };

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sessionApiKey?.trim()) {
      headers['x-groq-api-key'] = sessionApiKey.trim();
    }

    const res = await fetch('/api/groq', {
      method: 'POST',
      headers,
      signal: abortSignal,
      body: JSON.stringify({
        ...(groqModel && groqModel !== 'auto' ? { model: groqModel } : {}),
        messages: workingMessages,
        tools: openAiTools,
        tool_choice: 'auto',
        temperature: 0.2,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as GroqApiResponse & {
      error?: string | { message?: string; type?: string; code?: string };
      message?: string;
    };

    if (!res.ok) {
      const errCode =
        typeof data.error === 'string' ? data.error : data.error?.code || `HTTP_${res.status}`;
      const errMsg =
        typeof data.error === 'string'
          ? data.message || data.error
          : data.error?.message || data.message || `Groq API returned HTTP ${res.status}`;
      if (res.status === 429) {
        throw new AnalystApiError(`Groq rate limit (HTTP 429): ${errMsg}`, 'QUOTA_EXCEEDED', 429);
      }
      throw new AnalystApiError(errMsg, errCode, res.status);
    }

    const msg = data.choices?.[0]?.message;
    if (!msg) {
      throw new AnalystApiError('Groq returned an empty response.', 'EMPTY_RESPONSE', 502);
    }

    workingMessages.push({
      role: 'assistant',
      content: msg.content ?? null,
      ...(msg.tool_calls && msg.tool_calls.length > 0 ? { tool_calls: msg.tool_calls } : {}),
    });

    if (msg.content && msg.content.trim()) {
      collectedTexts.push(msg.content.trim());
    }

    const toolCalls = msg.tool_calls ?? [];
    if (toolCalls.length === 0) {
      const answerText = collectedTexts.join('\n\n').trim() || '(No text response returned)';
      return {
        updatedState: {
          groq: workingMessages,
          gemini: [
            ...state.gemini,
            { role: 'user', parts: [{ text: userMessage }] },
            { role: 'model', parts: [{ text: answerText }] },
          ],
        },
        answerText,
        toolsUsed,
        proposals,
      };
    }

    for (const tc of toolCalls) {
      const fnName = tc.function.name;
      let fnArgs: Record<string, unknown> = {};
      try {
        fnArgs = tc.function.arguments ? (JSON.parse(tc.function.arguments) as Record<string, unknown>) : {};
      } catch {
        fnArgs = {};
      }
      toolsUsed.push(fnName);
      const result = executeToolCall(fnName, fnArgs, wrappedCtx);
      workingMessages.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: JSON.stringify(result),
      });
    }
  }

  const fallback =
    'Stopped after reaching the 8-round tool-calling limit without a final summary. Please try a narrower follow-up question.';
  return {
    updatedState: {
      groq: workingMessages,
      gemini: [
        ...state.gemini,
        { role: 'user', parts: [{ text: userMessage }] },
        { role: 'model', parts: [{ text: fallback }] },
      ],
    },
    answerText: fallback,
    toolsUsed,
    proposals,
  };
}

export async function runAnalystTurn(params: {
  provider: AIProvider;
  state: ConversationState;
  userMessage: string;
  context: Omit<ToolExecutionContext, 'onProposeTask'>;
  groqModel?: string;
  sessionApiKey?: string;
  abortSignal?: AbortSignal;
}): Promise<AnalystTurnResult> {
  const toolCtx: ToolExecutionContext = {
    ...params.context,
    onProposeTask: () => {
      // overridden inside loop
    },
  };

  if (params.provider === 'groq') {
    return runGroqLoop({
      state: params.state,
      userMessage: params.userMessage,
      toolCtx,
      groqModel: params.groqModel,
      sessionApiKey: params.sessionApiKey,
      abortSignal: params.abortSignal,
    });
  }

  return runGeminiLoop({
    state: params.state,
    userMessage: params.userMessage,
    toolCtx,
    sessionApiKey: params.sessionApiKey,
    abortSignal: params.abortSignal,
  });
}
