import {
  GEMINI_TOOL_DECLARATIONS,
  SYSTEM_INSTRUCTION,
  executeToolCall,
  type TaskProposal,
  type ToolExecutionContext,
} from './geminiTools';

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

export interface AnalystTurnResult {
  updatedHistory: GeminiContent[];
  answerText: string;
  toolsUsed: string[];
  proposals: TaskProposal[];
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

export class AnalystApiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export async function checkGeminiServerStatus(): Promise<boolean> {
  try {
    const res = await fetch('/api/gemini/status');
    if (!res.ok) return false;
    const data = (await res.json()) as { serverConfigured?: boolean };
    return Boolean(data.serverConfigured);
  } catch {
    return false;
  }
}

const MAX_TOOL_ROUNDS = 8;

export async function runAnalystTurn(params: {
  history: GeminiContent[];
  userMessage: string;
  context: Omit<ToolExecutionContext, 'onProposeTask'>;
  sessionApiKey?: string;
  abortSignal?: AbortSignal;
}): Promise<AnalystTurnResult> {
  const { history, userMessage, context, sessionApiKey, abortSignal } = params;

  const workingHistory: GeminiContent[] = [
    ...history,
    { role: 'user', parts: [{ text: userMessage }] },
  ];

  const toolsUsed: string[] = [];
  const proposals: TaskProposal[] = [];
  const collectedTexts: string[] = [];

  const toolCtx: ToolExecutionContext = {
    ...context,
    onProposeTask: (proposal) => {
      proposals.push(proposal);
    },
  };

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (sessionApiKey && sessionApiKey.trim()) {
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
        generationConfig: {
          temperature: 0.2,
        },
      }),
    });

    const data = (await res.json().catch(() => ({}))) as GeminiApiResponse & {
      error?: string | { code?: number; message?: string; status?: string };
      message?: string;
    };

    if (!res.ok) {
      const errCode =
        typeof data.error === 'string'
          ? data.error
          : data.error?.status || `HTTP_${res.status}`;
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

    workingHistory.push({
      role: 'model',
      parts: candidateContent.parts,
    });

    const roundText = candidateContent.parts
      .map((p) => p.text ?? '')
      .join('')
      .trim();
    if (roundText) {
      collectedTexts.push(roundText);
    }

    const functionCalls = candidateContent.parts.filter(
      (p): p is GeminiPart & { functionCall: { name: string; args?: Record<string, unknown> } } =>
        Boolean(p.functionCall?.name)
    );

    if (functionCalls.length === 0) {
      const answerText = collectedTexts.join('\n\n').trim();

      return {
        updatedHistory: workingHistory,
        answerText: answerText || '(No text response returned)',
        toolsUsed,
        proposals,
      };
    }

    const responseParts: GeminiPart[] = functionCalls.map((part) => {
      const fnName = part.functionCall.name;
      const fnArgs = part.functionCall.args ?? {};
      toolsUsed.push(fnName);
      const result = executeToolCall(fnName, fnArgs, toolCtx);
      return {
        functionResponse: {
          name: fnName,
          response: { result },
        },
      };
    });

    workingHistory.push({
      role: 'user',
      parts: responseParts,
    });
  }

  return {
    updatedHistory: workingHistory,
    answerText:
      'Stopped after reaching the 8-round tool-calling limit without a final summary. Please try a narrower follow-up question.',
    toolsUsed,
    proposals,
  };
}
