const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';

const DEFAULT_TIMEOUT_MS = 30_000;

export type OpenRouterChatOptions = {
  /** @default 30000 */
  timeoutMs?: number;
};

/**
 * Chat completions. Sends `Authorization: Bearer <apiKey>` (trimmed).
 * Uses AbortController so the outbound request does not hang past `timeoutMs`.
 */
export async function openRouterChat(
  apiKey: string,
  body: Record<string, unknown>,
  options?: OpenRouterChatOptions
): Promise<{ content: string; raw: unknown }> {
  const key = apiKey.trim();
  if (!key) {
    throw new Error('OpenRouter API key is empty after trim');
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const model = typeof body.model === 'string' ? body.model : '(unknown model)';

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  console.log('[openrouter] fetch start', { url: OPENROUTER_CHAT_URL, model, timeoutMs });

  let res: Response;
  try {
    res = await fetch(OPENROUTER_CHAT_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  } catch (e: unknown) {
    const aborted =
      (e instanceof DOMException && e.name === 'AbortError') ||
      (e instanceof Error && e.name === 'AbortError');
    if (aborted) {
      console.error('[openrouter] fetch aborted (timeout)', { model, timeoutMs });
      throw new Error(`OpenRouter request timed out after ${timeoutMs / 1000}s`);
    }
    console.error('[openrouter] fetch failed', { model, err: String(e) });
    throw e;
  } finally {
    clearTimeout(timeoutId);
  }

  console.log('[openrouter] fetch done', { model, status: res.status, ok: res.ok });

  const raw = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    const err = (raw as { error?: { message?: string } }).error?.message ?? JSON.stringify(raw);
    throw new Error(`OpenRouter chat error: ${err}`);
  }
  const choices = raw.choices as Array<{ message?: { content?: string } }> | undefined;
  const content = choices?.[0]?.message?.content ?? '';
  return { content: typeof content === 'string' ? content : String(content), raw };
}

/* ── Fallback chain (all via OpenRouter) ── */

const MODEL_CHAIN = [
  'meta-llama/llama-3.3-70b-instruct',
  'deepseek/deepseek-r1',
  'qwen/qwen3-480b',
  'mistralai/mistral-small-3.1-24b-instruct',
  'google/gemini-2.0-flash-lite-001',
  'x-ai/grok-4.1-fast',
];

export type FallbackResult = {
  content: string;
  model: string;
  fallbacksUsed: number;
  raw: unknown;
};

/**
 * Try each model in MODEL_CHAIN until one succeeds.
 * `body` should contain everything except `model` — it will be set per attempt.
 */
export async function callWithFallback(
  apiKey: string,
  body: Record<string, unknown>,
  options?: OpenRouterChatOptions
): Promise<FallbackResult> {
  for (let i = 0; i < MODEL_CHAIN.length; i++) {
    const model = MODEL_CHAIN[i]!;
    try {
      const { content, raw } = await openRouterChat(apiKey, { ...body, model }, options);
      if (!content) {
        console.warn(`[fallback] ${model} returned empty content, trying next`);
        continue;
      }
      if (i > 0) {
        console.log(`[fallback] succeeded on ${model} after ${i} fallback(s)`);
      }
      return { content, model, fallbacksUsed: i, raw };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[fallback] ${model} failed: ${msg}`);
      continue;
    }
  }
  throw new Error('All models in fallback chain failed');
}

// ── Streaming chat completions with tool-use support ───────────────────────

export type StreamEvent =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_call_start'; id: string; name: string }
  | { type: 'tool_call_delta'; id: string; arguments_delta: string }
  | { type: 'tool_call_end'; id: string; name: string; arguments: string }
  | { type: 'done'; finish_reason: string }
  | { type: 'error'; message: string };

/**
 * Streaming chat completions via OpenRouter. Returns an async iterator of StreamEvents.
 * Supports tool-use: emits tool_call_start/delta/end events mid-stream.
 * Does NOT break the non-streaming openRouterChat() function.
 */
export async function openRouterChatStream(
  apiKey: string,
  body: Record<string, unknown>,
  options?: OpenRouterChatOptions
): Promise<{ stream: ReadableStream<Uint8Array>; events: () => AsyncGenerator<StreamEvent> }> {
  const key = apiKey.trim();
  if (!key) throw new Error('OpenRouter API key is empty');

  const timeoutMs = options?.timeoutMs ?? 60_000; // longer timeout for streaming
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const res = await fetch(OPENROUTER_CHAT_URL, {
    method: 'POST',
    signal: controller.signal,
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...body, stream: true }),
  });

  clearTimeout(timeoutId);

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`OpenRouter stream error ${res.status}: ${errBody}`);
  }

  if (!res.body) throw new Error('OpenRouter returned no stream body');

  const rawStream = res.body;

  async function* parseSSE(): AsyncGenerator<StreamEvent> {
    const reader = rawStream.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    const toolCallArgs = new Map<string, string>(); // id → accumulated args
    const indexToId = new Map<number, string>();    // index → real tool_call id
    const indexToName = new Map<number, string>();  // index → function name

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop()!; // keep incomplete line

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const data = line.slice(6).trim();
          if (data === '[DONE]') {
            yield { type: 'done', finish_reason: 'stop' };
            return;
          }

          let parsed: any;
          try { parsed = JSON.parse(data); } catch { continue; }

          const choice = parsed.choices?.[0];
          if (!choice) continue;

          const delta = choice.delta;
          if (!delta) {
            if (choice.finish_reason) {
              yield { type: 'done', finish_reason: choice.finish_reason };
            }
            continue;
          }

          // Text content
          if (delta.content) {
            yield { type: 'text_delta', text: delta.content };
          }

          // Tool calls — track by index (stable), map to real IDs
          if (delta.tool_calls) {
            for (const tc of delta.tool_calls) {
              const idx = tc.index ?? 0;
              if (tc.id) indexToId.set(idx, tc.id);
              const id = indexToId.get(idx) ?? `tool_${idx}`;

              if (tc.function?.name) {
                indexToName.set(idx, tc.function.name);
                toolCallArgs.set(id, '');
                yield { type: 'tool_call_start', id, name: tc.function.name };
              }
              if (tc.function?.arguments) {
                const prev = toolCallArgs.get(id) ?? '';
                toolCallArgs.set(id, prev + tc.function.arguments);
                yield { type: 'tool_call_delta', id, arguments_delta: tc.function.arguments };
              }
            }
          }

          // Finish reason with tool_calls means all tool calls are complete
          if (choice.finish_reason === 'tool_calls' || choice.finish_reason === 'stop') {
            if (toolCallArgs.size > 0 && choice.finish_reason === 'tool_calls') {
              for (const [id, args] of toolCallArgs) {
                const name = [...indexToName.values()].find((_, i) => {
                  const mappedId = indexToId.get(i);
                  return mappedId === id || `tool_${i}` === id;
                }) ?? '';
                yield { type: 'tool_call_end', id, name, arguments: args };
              }
              yield { type: 'done', finish_reason: 'tool_calls' };
              return;
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  return { stream: rawStream, events: parseSSE };
}

export function parseJsonFromModelText(content: string): unknown {
  const trimmed = content.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const jsonStr = fence ? fence[1]!.trim() : trimmed;
  return JSON.parse(jsonStr);
}
