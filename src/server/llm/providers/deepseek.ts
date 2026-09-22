import 'server-only';

// Server-only transport. Research scope, evidence checks and durable budgets belong
// to the application service; this module never executes tools or retries billing.
export type ToolCall = { id: string; name: string; arguments: Record<string, unknown> };
export type Message =
  | { role: 'system' | 'user'; content: string }
  | { role: 'tool'; content: string; tool_call_id: string }
  | {
      role: 'assistant';
      content: string | null;
      reasoning_content?: string;
      tool_calls?: {
        id: string;
        type: 'function';
        function: { name: string; arguments: string };
      }[];
    };
export type Tool = { name: string; description: string; parameters: Record<string, unknown> };
export type GenerateRequest = {
  messages: Message[];
  maxOutputTokens: number;
  tools?: Tool[];
  jsonMode?: boolean;
  stream?: boolean;
};
export type Usage = {
  state: 'reported' | 'pending';
  inputTokens: number | null;
  outputTokens: number | null;
  cachedInputTokens: number | null;
  uncachedInputTokens: number | null;
  totalTokens: number | null;
};
export type GenerateResult = {
  provider: 'deepseek';
  id: string;
  model: string;
  content: string | null;
  json: unknown;
  toolCalls: ToolCall[];
  finishReason: string;
  status: 'completed' | 'tool_calls' | 'incomplete';
  usage: Usage;
  verified: false;
};
export class ProviderError extends Error {
  code: string;
  status: number | null;
  retryable: boolean;
  usageState = 'pending' as const;
  constructor(code: string, status: number | null = null, retryable = false) {
    super(`DeepSeek request failed: ${code}`);
    this.name = 'ProviderError';
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}
type Json = Record<string, unknown>;
type WireToolCall = { id: string; type: string; function: { name: string; arguments: string } };
const record = (value: unknown): Json =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {};
const token = (value: unknown): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
function usageOf(value: unknown): Usage {
  const raw = record(value);
  const inputTokens = token(raw?.prompt_tokens),
    outputTokens = token(raw?.completion_tokens);
  return {
    state: inputTokens !== null && outputTokens !== null ? 'reported' : 'pending',
    inputTokens,
    outputTokens,
    cachedInputTokens: token(
      raw?.prompt_cache_hit_tokens ?? record(raw?.prompt_tokens_details).cached_tokens,
    ),
    uncachedInputTokens: token(raw?.prompt_cache_miss_tokens),
    totalTokens: token(raw?.total_tokens),
  };
}
function objectJson(text: string): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new ProviderError('INVALID_JSON');
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    throw new ProviderError('INVALID_JSON_OBJECT');
  return value as Record<string, unknown>;
}
function normalize(raw: Json, request: GenerateRequest, model: string): GenerateResult {
  const choice = record(Array.isArray(raw.choices) ? raw.choices[0] : undefined),
    message = record(choice.message);
  if (
    !raw.id ||
    typeof raw.id !== 'string' ||
    !choice.message ||
    typeof choice.message !== 'object' ||
    Array.isArray(choice.message) ||
    typeof choice.finish_reason !== 'string'
  )
    throw new ProviderError('INVALID_RESPONSE');
  if (message.content != null && typeof message.content !== 'string')
    throw new ProviderError('INVALID_RESPONSE');
  if (message.tool_calls != null && !Array.isArray(message.tool_calls))
    throw new ProviderError('INVALID_RESPONSE');
  const complete = ['stop', 'tool_calls'].includes(choice.finish_reason);
  // Truncated content/arguments are not parsed or made executable.
  const calls: ToolCall[] = complete
    ? (message.tool_calls ?? []).map((value: unknown) => {
        const call = record(value);
        const fn = record(call.function);
        if (
          typeof call.id !== 'string' ||
          !call.id ||
          call.type !== 'function' ||
          typeof fn.name !== 'string' ||
          !request.tools?.some((t) => t.name === fn.name) ||
          typeof fn.arguments !== 'string'
        )
          throw new ProviderError('INVALID_TOOL_CALL');
        return {
          id: call.id,
          name: fn.name,
          arguments: objectJson(fn.arguments),
        };
      })
    : [];
  if (choice.finish_reason === 'tool_calls' && calls.length === 0)
    throw new ProviderError('INVALID_TOOL_CALL');
  if (new Set(calls.map((c) => c.id)).size !== calls.length)
    throw new ProviderError('DUPLICATE_TOOL_CALL');
  return {
    provider: 'deepseek',
    id: raw.id,
    model: typeof raw.model === 'string' ? raw.model : model,
    content: message.content ?? null,
    json:
      request.jsonMode && choice.finish_reason === 'stop'
        ? objectJson(message.content ?? '')
        : null,
    toolCalls: calls,
    finishReason: choice.finish_reason,
    status: !complete ? 'incomplete' : calls.length ? 'tool_calls' : 'completed',
    usage: usageOf(raw.usage),
    verified: false,
  };
}

export function createDeepSeekProvider(config: {
  apiKey: string;
  model: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}) {
  if (typeof window !== 'undefined') throw new ProviderError('SERVER_ONLY');
  if (!config.apiKey?.trim() || !config.model?.trim()) throw new ProviderError('MISSING_CONFIG');
  let base: URL;
  try {
    base = new URL(config.baseUrl ?? 'https://api.deepseek.com');
  } catch {
    throw new ProviderError('INVALID_BASE_URL');
  }
  if (
    base.protocol !== 'https:' ||
    base.hostname !== 'api.deepseek.com' ||
    base.port ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    !['', '/', '/v1', '/v1/'].includes(base.pathname)
  )
    throw new ProviderError('INVALID_BASE_URL');
  const timeoutMs = config.timeoutMs ?? 60_000;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 300_000)
    throw new ProviderError('INVALID_TIMEOUT');
  const endpoint = `${base.href.replace(/\/$/, '')}/chat/completions`;
  const transport = config.fetchImpl ?? fetch;

  return {
    provider: 'deepseek' as const,
    capabilities: {
      toolCalls: true,
      jsonObject: true,
      strictAnswerSchema: false,
      streaming: true,
      clientCancellation: true,
      serverCancellationConfirmed: false,
    },
    async generate(
      request: GenerateRequest,
      options: {
        signal?: AbortSignal;
        onProgress?: (event: { phase: 'receiving'; bytes: number }) => void;
      } = {},
    ): Promise<GenerateResult> {
      if (
        !Array.isArray(request.messages) ||
        request.messages.length === 0 ||
        !Number.isSafeInteger(request.maxOutputTokens) ||
        request.maxOutputTokens < 1 ||
        request.maxOutputTokens > 393216
      )
        throw new ProviderError('INVALID_REQUEST');
      if (
        request.tools &&
        (!Array.isArray(request.tools) ||
          request.tools.some(
            (t) =>
              !/^[a-zA-Z0-9_-]{1,64}$/.test(t.name) ||
              !t.parameters ||
              typeof t.parameters !== 'object',
          ) ||
          new Set(request.tools.map((t) => t.name)).size !== request.tools.length)
      )
        throw new ProviderError('INVALID_TOOLS');
      if (
        request.jsonMode &&
        !request.messages.some(
          (m) => (m.role === 'system' || m.role === 'user') && /json/i.test(m.content),
        )
      )
        throw new ProviderError('JSON_INSTRUCTION_REQUIRED');
      const timeout = new AbortController();
      const timer = setTimeout(() => timeout.abort(), timeoutMs);
      const signal = options.signal
        ? AbortSignal.any([options.signal, timeout.signal])
        : timeout.signal;
      try {
        signal.throwIfAborted();
        const response = await transport(endpoint, {
          method: 'POST',
          redirect: 'error',
          signal,
          headers: { 'content-type': 'application/json', authorization: `Bearer ${config.apiKey}` },
          body: JSON.stringify({
            model: config.model,
            messages: request.messages,
            max_tokens: request.maxOutputTokens,
            thinking: { type: 'disabled' },
            stream: request.stream ?? false,
            ...(request.stream ? { stream_options: { include_usage: true } } : {}),
            ...(request.jsonMode ? { response_format: { type: 'json_object' } } : {}),
            ...(request.tools?.length
              ? { tools: request.tools.map((t) => ({ type: 'function', function: t })) }
              : {}),
          }),
        });
        if (!response.ok) {
          await response.body?.cancel();
          throw new ProviderError(
            response.status === 401
              ? 'AUTH_FAILED'
              : response.status === 402
                ? 'INSUFFICIENT_BALANCE'
                : response.status === 429
                  ? 'RATE_LIMIT'
                  : 'HTTP_ERROR',
            response.status,
            response.status === 429 || response.status >= 500,
          );
        }
        if (!response.body) throw new ProviderError('EMPTY_RESPONSE');
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let pending = '',
          body = '',
          bytes = 0,
          doneMarker = false,
          finish: string | null = null;
        const message = { content: '', tool_calls: [] as WireToolCall[] };
        const assembledChoice = { message, finish_reason: null as string | null };
        const assembled: Json = { choices: [assembledChoice] };
        const toolParts = new Map<number, WireToolCall>();
        const processFrame = (frame: string) => {
          const data = frame
            .split(/\r?\n/)
            .filter((l) => l.startsWith('data:'))
            .map((l) => l.slice(5).trimStart())
            .join('\n');
          if (!data) return;
          if (data === '[DONE]') {
            doneMarker = true;
            return;
          }
          const event: Json = objectJson(data);
          if (event.error) throw new ProviderError('STREAM_ERROR');
          if (event.id) assembled.id = event.id;
          if (event.model) assembled.model = event.model;
          if (event.usage) assembled.usage = event.usage;
          const choice = record(
              Array.isArray(event.choices)
                ? event.choices.find((c: unknown) => record(c).index === 0)
                : undefined,
            ),
            delta = record(choice.delta);
          if (typeof choice.finish_reason === 'string') finish = choice.finish_reason;
          if (typeof delta?.content === 'string') message.content += delta.content;
          if (delta.tool_calls != null && !Array.isArray(delta.tool_calls))
            throw new ProviderError('INVALID_TOOL_CALL');
          for (const value of delta.tool_calls ?? []) {
            const part = record(value);
            const fn = record(part.function);
            if (
              [part.id, part.type, fn.name, fn.arguments].some(
                (value) => value != null && typeof value !== 'string',
              )
            )
              throw new ProviderError('INVALID_TOOL_CALL');
            if (
              typeof part.index !== 'number' ||
              !Number.isSafeInteger(part.index) ||
              part.index < 0
            )
              throw new ProviderError('INVALID_TOOL_CALL');
            const call = toolParts.get(part.index) ?? {
              id: '',
              type: 'function',
              function: { name: '', arguments: '' },
            };
            if (typeof part.id === 'string') call.id += part.id;
            if (typeof part.type === 'string') call.type = part.type;
            if (typeof fn.name === 'string') call.function.name += fn.name;
            if (typeof fn.arguments === 'string') call.function.arguments += fn.arguments;
            toolParts.set(part.index, call);
          }
        };
        try {
          while (true) {
            const chunk = await reader.read();
            signal.throwIfAborted();
            if (chunk.done) break;
            bytes += chunk.value.byteLength;
            if (bytes > 4 * 1024 * 1024) throw new ProviderError('RESPONSE_TOO_LARGE');
            const text = decoder.decode(chunk.value, { stream: true });
            if (!request.stream) {
              body += text;
              continue;
            }
            options.onProgress?.({ phase: 'receiving', bytes });
            pending += text;
            let match: RegExpExecArray | null;
            while ((match = /\r?\n\r?\n/.exec(pending))) {
              processFrame(pending.slice(0, match.index));
              pending = pending.slice(match.index + match[0].length);
            }
          }
          const tail = decoder.decode();
          if (!request.stream) return normalize(objectJson(body + tail), request, config.model);
          pending += tail;
          if (pending.trim()) processFrame(pending);
          if (!doneMarker || !finish) throw new ProviderError('INCOMPLETE_STREAM');
          message.tool_calls = [...toolParts.entries()]
            .sort(([a], [b]) => a - b)
            .map(([, call]) => call);
          assembledChoice.finish_reason = finish;
          return normalize(assembled, request, config.model);
        } finally {
          await reader.cancel().catch(() => {});
          reader.releaseLock();
        }
      } catch (error) {
        if (options.signal?.aborted) throw new ProviderError('CANCELLED');
        if (timeout.signal.aborted) throw new ProviderError('TIMEOUT', null, true);
        if (error instanceof ProviderError) throw error;
        // Never expose response bodies, request headers, or transport errors with credentials.
        throw new ProviderError('NETWORK_OR_PROTOCOL_ERROR', null, true);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
