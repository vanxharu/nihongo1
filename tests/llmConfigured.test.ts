import test from 'node:test';
import assert from 'node:assert/strict';
import { generateGemini, hasLlm, hasMedia, textRequest, userLlmMiddleware } from '../src/server/llm';

test('AI được coi là đã cấu hình khi có bất kỳ key nào, không chỉ Gemini', () => {
  const names = ['GROQ_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY'];
  const saved = names.map(n => process.env[n]);
  try {
    names.forEach(n => delete process.env[n]);
    assert.equal(hasLlm(), false);
    userLlmMiddleware({ headers: { 'x-llm-key': 'gsk_test' } }, {}, () => assert.equal(hasLlm(), true));
    process.env.GROQ_API_KEY = 'x';
    assert.equal(hasLlm(), true);
  } finally { names.forEach((n, i) => { if (saved[i] === undefined) delete process.env[n]; else process.env[n] = saved[i]; }); }
});

test('ảnh và audio không bao giờ gửi cho Groq; schema được viết vào lời dặn', async () => {
  const image = [{ inlineData: { mimeType: 'image/png', data: 'AAAA' } }, 'Chấm chữ này'];
  assert.equal(hasMedia(image), true);
  assert.equal(hasMedia([{ role: 'user', parts: [{ inlineData: { data: 'A' } }, { text: 'x' }] }]), true);
  assert.equal(hasMedia('chữ'), false);
  const r = textRequest({ contents: [{ role: 'user', parts: [{ text: 'a' }, { text: 'b' }] }], config: { systemInstruction: 'S', responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', properties: { on: {} } } } });
  assert.equal(r.text, 'a\nb');
  assert.match(r.system, /^S\nReturn ONLY valid JSON.*"on"/);

  const names = ['GROQ_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY'], saved = names.map(n => process.env[n]), realFetch = globalThis.fetch;
  const sent: any[] = [];
  globalThis.fetch = (async (url: any, init: any) => { sent.push(JSON.parse(init.body)); return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] })); }) as any;
  try {
    names.forEach(n => delete process.env[n]); process.env.GROQ_API_KEY = 'x';
    await assert.rejects(generateGemini({ contents: image }), /Gemini API key/);
    assert.equal(sent.length, 0);
    assert.equal((await generateGemini({ contents: [{ role: 'user', parts: [{ text: 'chào' }] }] })).text, 'ok');
    assert.equal(sent[0].messages.at(-1).content, 'chào');
  } finally { globalThis.fetch = realFetch; names.forEach((n, i) => { if (saved[i] === undefined) delete process.env[n]; else process.env[n] = saved[i]; }); }
});
