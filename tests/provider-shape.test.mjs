import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeepSeekProvider } from '../src/server/llm/providers/deepseek.ts';

test('malformed JSON and stream tool shapes fail without executing a tool', async () => {
  const request = { messages: [{ role: 'user', content: 'Synthetic test' }], maxOutputTokens: 10 };
  const client = createDeepSeekProvider({
    apiKey: 'synthetic',
    model: 'synthetic',
    fetchImpl: async () =>
      Response.json({ id: 'test', choices: [{ finish_reason: 'stop', message: [] }] }),
  });
  await assert.rejects(client.generate(request), (error) => error.code === 'INVALID_RESPONSE');
  const event = {
    id: 'test',
    choices: [
      {
        index: 0,
        delta: {
          tool_calls: [
            { index: 0, id: 'call', type: 42, function: { name: 'read', arguments: '{}' } },
          ],
        },
        finish_reason: 'tool_calls',
      },
    ],
  };
  const streaming = createDeepSeekProvider({
    apiKey: 'synthetic',
    model: 'synthetic',
    fetchImpl: async () => new Response(`data: ${JSON.stringify(event)}\n\ndata: [DONE]\n\n`),
  });
  await assert.rejects(
    streaming.generate({
      ...request,
      stream: true,
      tools: [{ name: 'read', description: 'Read only', parameters: {} }],
    }),
    (error) => error.code === 'INVALID_TOOL_CALL',
  );
});
