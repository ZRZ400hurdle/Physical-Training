/* 限流保护自检：分类、错误提示、429 退避重试、额度耗尽不重试 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function loadCloud() {
  const sandbox = { window: {}, setTimeout, clearTimeout, Promise };
  vm.createContext(sandbox);
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, '..', 'planner', 'planner-cloud.js'), 'utf8'),
    sandbox
  );
  return sandbox.window.PlannerCloud;
}
function mockCloud(errors, chunks) {
  let calls = 0;
  return {
    cloud: {
      llm: { chat: { completions: { create: async function* () {
        calls++;
        const err = errors[calls - 1];
        if (err) throw err;
        for (const c of (chunks || [])) yield c;
      } } } }
    },
    count: function () { return calls; }
  };
}
function okChunk(text) {
  return { choices: [{ delta: { content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1 } };
}

test('限流与额度错误可区分', () => {
  const C = loadCloud();
  assert.equal(C.isRateLimitError({ status: 429 }), true);
  assert.equal(C.isRateLimitError({ error: { code: 'rate_limit_exceeded' } }), true);
  assert.equal(C.isRateLimitError({ message: '请求太频繁' }), true);
  assert.equal(C.isRateLimitError({ error: { code: 'quota_exceeded' } }), false);
  assert.equal(C.isQuotaError({ error: { code: 'quota_exceeded' } }), true);
  assert.ok(C.errText({ status: 429 }).includes('等待重试'));
  assert.ok(C.errText({ error: { code: 'quota_exceeded' } }).includes('额度已用完'));
});

test('llmChat：429 自动退避后重试成功', async () => {
  const C = loadCloud();
  const m = mockCloud([{ status: 429, message: 'Too Many Requests' }], [okChunk('ok')]);
  C.state.cloud = m.cloud;
  C.state.modelId = 'mock-model';
  const delays = [];
  const r = await C.llmChat({
    messages: [], retries: 2,
    sleep: async function (ms) { delays.push(ms); }
  });
  assert.equal(r.content, 'ok');
  assert.equal(m.count(), 2);
  assert.deepEqual(delays, [700]);
});

test('llmChat：额度耗尽直接失败，不做无效重试', async () => {
  const C = loadCloud();
  const m = mockCloud([{ error: { code: 'quota_exceeded', message: 'quota' } }], [okChunk('ok')]);
  C.state.cloud = m.cloud;
  C.state.modelId = 'mock-model';
  await assert.rejects(C.llmChat({
    messages: [], retries: 2,
    sleep: async function () { throw new Error('不应等待'); }
  }));
  assert.equal(m.count(), 1);
});

test('llmChat：连续 429 达到重试上限后抛出', async () => {
  const C = loadCloud();
  const m = mockCloud([{ status: 429 }, { status: 429 }], [okChunk('ok')]);
  C.state.cloud = m.cloud;
  C.state.modelId = 'mock-model';
  await assert.rejects(C.llmChat({
    messages: [], retries: 1, sleep: async function () {}
  }));
  assert.equal(m.count(), 2);
});
