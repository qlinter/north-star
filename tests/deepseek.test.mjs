import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeepSeekProvider, ProviderError } from '../src/server/llm/providers/deepseek.ts';

const request = {
  messages: [{ role: 'user', content: 'Return JSON with the available evidence.' }],
  maxOutputTokens: 256,
};
const tool = {
  name: 'query_metric_series',
  description: 'Read registered observations',
  parameters: {
    type: 'object',
    properties: { asset: { type: 'string' } },
    required: ['asset'],
    additionalProperties: false,
  },
};
const usage = {
  prompt_tokens: 100,
  completion_tokens: 20,
  total_tokens: 120,
  prompt_cache_hit_tokens: 40,
  prompt_cache_miss_tokens: 60,
};
const answer = (message, finish_reason = 'stop') => ({
  id: 'synthetic-run',
  model: 'test-model',
  choices: [{ index: 0, finish_reason, message }],
  usage,
});
const provider = (fetchImpl) =>
  createDeepSeekProvider({ apiKey: 'synthetic-secret', model: 'test-model', fetchImpl });
const jsonResponse = (data) =>
  new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
const code = (expected) => (error) => error instanceof ProviderError && error.code === expected;

test('maps standard request and normalizes JSON and cached token usage', async () => {
  let calls = 0;
  const client = provider(async (url, init) => {
    calls++;
    assert.equal(url, 'https://api.deepseek.com/chat/completions');
    assert.equal(init.headers.authorization, 'Bearer synthetic-secret');
    const body = JSON.parse(init.body);
    assert.equal(body.max_tokens, 256);
    assert.deepEqual(body.response_format, { type: 'json_object' });
    assert.deepEqual(body.thinking, { type: 'disabled' });
    return jsonResponse(answer({ content: '{"fact_ref":"obs-1"}' }));
  });
  const result = await client.generate({ ...request, jsonMode: true });
  assert.equal(calls, 1);
  assert.equal(result.verified, false);
  assert.equal(result.json.fact_ref, 'obs-1');
  assert.deepEqual(result.usage, {
    state: 'reported',
    inputTokens: 100,
    outputTokens: 20,
    totalTokens: 120,
    cachedInputTokens: 40,
    uncachedInputTokens: 60,
  });
});

test('returns whitelisted tool call for application validation, without executing it', async () => {
  const result = await provider(async () =>
    jsonResponse(
      answer(
        {
          content: null,
          tool_calls: [
            {
              id: 'call-1',
              type: 'function',
              function: { name: tool.name, arguments: '{"asset":"btc"}' },
            },
          ],
        },
        'tool_calls',
      ),
    ),
  ).generate({ ...request, tools: [tool] });
  assert.equal(result.status, 'tool_calls');
  assert.deepEqual(result.toolCalls, [
    { id: 'call-1', name: tool.name, arguments: { asset: 'btc' } },
  ]);
});

test('rejects unknown tools and invalid JSON arguments', async () => {
  for (const [name, args, error] of [
    ['shell', '{}', 'INVALID_TOOL_CALL'],
    [tool.name, 'broken', 'INVALID_JSON'],
  ]) {
    await assert.rejects(
      provider(async () =>
        jsonResponse(
          answer(
            { tool_calls: [{ id: 'x', type: 'function', function: { name, arguments: args } }] },
            'tool_calls',
          ),
        ),
      ).generate({ ...request, tools: [tool] }),
      code(error),
    );
  }
});

test('streams across UTF-8 and CRLF boundaries, assembles fragmented tool arguments and final usage', async () => {
  const frames = [
    ': keepalive\r\n\r\n',
    `data: ${JSON.stringify({ id: 's', choices: [{ index: 0, delta: { content: '证据', tool_calls: [{ index: 0, id: 'c1', type: 'function', function: { name: tool.name, arguments: '{"asset":' } }] } }] })}\r\n\r\n`,
    `data: ${JSON.stringify({ id: 's', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: '"sol"}' } }] }, finish_reason: 'tool_calls' }] })}\n\n`,
    `data: ${JSON.stringify({ id: 's', choices: [], usage })}\n\n`,
    'data: [DONE]\n\n',
  ].join('');
  const bytes = new TextEncoder().encode(frames);
  const progress = [];
  const client = provider(async (_url, init) => {
    assert.deepEqual(JSON.parse(init.body).stream_options, { include_usage: true });
    return new Response(
      new ReadableStream({
        start(controller) {
          for (let i = 0; i < bytes.length; i += 7) controller.enqueue(bytes.slice(i, i + 7));
          controller.close();
        },
      }),
    );
  });
  const result = await client.generate(
    { ...request, stream: true, tools: [tool] },
    { onProgress: (event) => progress.push(event) },
  );
  assert.equal(result.content, '证据');
  assert.equal(result.toolCalls[0].arguments.asset, 'sol');
  assert.equal(result.usage.inputTokens, 100);
  assert.ok(progress.length > 1);
  assert.equal('content' in progress[0], false);
});

test('missing usage stays pending and truncated JSON cannot become a completed answer', async () => {
  const raw = answer({ content: '{"fact":' }, 'length');
  delete raw.usage;
  const result = await provider(async () => jsonResponse(raw)).generate({
    ...request,
    jsonMode: true,
  });
  assert.equal(result.status, 'incomplete');
  assert.equal(result.json, null);
  assert.equal(result.usage.state, 'pending');
  assert.equal(result.usage.totalTokens, null);
});

test('rejects a prematurely closed stream', async () => {
  const data = `data: ${JSON.stringify({ id: 's', choices: [{ index: 0, delta: { content: 'partial' }, finish_reason: 'stop' }] })}\n\n`;
  await assert.rejects(
    provider(async () => new Response(data)).generate({ ...request, stream: true }),
    code('INCOMPLETE_STREAM'),
  );
});

test('rate limit produces sanitized error and does not auto-retry', async () => {
  let calls = 0;
  await assert.rejects(
    provider(async () => {
      calls++;
      return new Response('synthetic-secret private-data', { status: 429 });
    }).generate(request),
    (error) => {
      assert.equal(error.code, 'RATE_LIMIT');
      assert.equal(error.retryable, true);
      assert.equal(error.usageState, 'pending');
      assert.ok(!JSON.stringify(error).includes('synthetic-secret'));
      return true;
    },
  );
  assert.equal(calls, 1);
});

test('pre-cancelled request never reaches transport', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    provider(async () => {
      assert.fail('must not call');
    }).generate(request, { signal: controller.signal }),
    code('CANCELLED'),
  );
});

test('timeout and mid-flight cancellation preserve unknown billing', async () => {
  const waitForAbort = (_url, init) =>
    new Promise((resolve, reject) =>
      init.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }),
    );
  const client = createDeepSeekProvider({
    apiKey: 'synthetic-secret',
    model: 'test-model',
    timeoutMs: 10,
    fetchImpl: waitForAbort,
  });
  await assert.rejects(client.generate(request), code('TIMEOUT'));
  const controller = new AbortController();
  const run = provider(waitForAbort).generate(request, { signal: controller.signal });
  controller.abort();
  await assert.rejects(run, code('CANCELLED'));
});

test('configuration rejects credential forwarding and malformed requests before network', async () => {
  assert.throws(
    () => createDeepSeekProvider({ apiKey: 'x', model: 'm', baseUrl: 'https://example.com' }),
    code('INVALID_BASE_URL'),
  );
  assert.throws(
    () => createDeepSeekProvider({ apiKey: 'x', model: 'm', baseUrl: 'not a valid URL' }),
    code('INVALID_BASE_URL'),
  );
  assert.throws(() => createDeepSeekProvider({ apiKey: '', model: 'm' }), code('MISSING_CONFIG'));
  const client = provider(async () => {
    assert.fail('must not call');
  });
  await assert.rejects(
    client.generate({ ...request, maxOutputTokens: 0 }),
    code('INVALID_REQUEST'),
  );
  await assert.rejects(
    client.generate({ ...request, jsonMode: true, messages: [{ role: 'user', content: 'hello' }] }),
    code('JSON_INSTRUCTION_REQUIRED'),
  );
});
