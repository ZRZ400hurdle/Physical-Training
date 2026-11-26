/* 自带模型（BYOK）自检：配置、URL、SSE 解析、错误分类、通道切换 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function loadCloud(storage) {
  const code = fs.readFileSync(path.join(__dirname, '..', 'planner', 'planner-cloud.js'), 'utf8');
  const sandbox = { window: { localStorage: storage }, fetch: async () => {}, TextDecoder };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: 'planner-cloud.js' });
  return sandbox.window.PlannerCloud;
}
function memoryStorage() {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } };
}

test('URL 拼接：去尾斜杠、保留已有 /chat/completions、不重复', () => {
  const C = loadCloud(memoryStorage());
  assert.equal(C.completionsUrl('https://api.deepseek.com/v1/'), 'https://api.deepseek.com/v1/chat/completions');
  assert.equal(C.completionsUrl('https://api.deepseek.com/v1/chat/completions'), 'https://api.deepseek.com/v1/chat/completions');
  assert.equal(C.completionsUrl('https://x.com/v1'), 'https://x.com/v1/chat/completions');
});

test('配置读写：非法配置返回 null，保存后可读取，清除后为空', () => {
  const storage = memoryStorage();
  const C = loadCloud(storage);
  assert.equal(C.customConfig(), null);
  assert.equal(C.setCustomConfig({ baseUrl: '', apiKey: 'k', modelId: 'm' }), false);
  assert.equal(C.setCustomConfig({ baseUrl: 'https://api.deepseek.com/v1', apiKey: 'sk-x', modelId: 'deepseek-chat', label: 'DS' }), true);
  const c = C.customConfig();
  assert.equal(c.baseUrl, 'https://api.deepseek.com/v1');
  assert.equal(c.apiKey, 'sk-x');
  assert.equal(c.modelId, 'deepseek-chat');
  assert.equal(c.label, 'DS');
  C.clearCustomConfig();
  assert.equal(C.customConfig(), null);
});

test('ensure：有自带配置时不加载 SDK，直接用自带模型就绪', async () => {
  const storage = memoryStorage();
  const C = loadCloud(storage);
  C.setCustomConfig({ baseUrl: 'https://api.deepseek.com/v1', apiKey: 'sk-x', modelId: 'deepseek-chat' });
  const ok = await C.ensure();
  assert.equal(ok, true);
  assert.equal(C.state.model.source, 'custom');
  assert.equal(C.state.modelId, 'deepseek-chat');
  assert.equal(C.state.cloud, null, '不应创建 WorkBuddy 云客户端');
});

test('错误分类：自带模型 401/402/404/429 给出针对性提示', () => {
  const C = loadCloud(memoryStorage());
  const mk = (status, msg) => ({ source: 'custom', status, message: msg });
  assert.match(C.errText(mk(401, 'invalid key')), /API Key 无效/);
  assert.match(C.errText(mk(403, 'no permission')), /API Key 无效/);
  assert.match(C.errText(mk(402, 'quota')), /余额不足|额度不足/);
  assert.match(C.errText(mk(404, 'not found')), /接口地址不匹配|模型名称不存在/);
  assert.match(C.errText(mk(429, 'rate limit')), /限流/);
  assert.match(C.errText({ source: 'custom', status: 500, message: 'boom' }), /模型服务返回错误/);
});

test('SSE 流式解析：分片 tool_calls 归并后与内置通道一致', async () => {
  const storage = memoryStorage();
  const C = loadCloud(storage);
  C.setCustomConfig({ baseUrl: 'https://x.com/v1', apiKey: 'k', modelId: 'm' });
  await C.ensure();
  const sse = [
    'data: ' + JSON.stringify({ choices: [{ delta: { content: '前' } }] }) + '\n',
    'data: ' + JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'getAthlete', arguments: '{"ver' } }] } }] }) + '\n',
    'data: ' + JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'sion":"v1"}' } }] } }] }) + '\n',
    'data: ' + JSON.stringify({ choices: [{ delta: { content: '后' }, finish_reason: 'stop' }], usage: { total_tokens: 9 } }) + '\n',
    'data: [DONE]\n'
  ].join('');
  const reader = {
    _done: false,
    read() {
      if (this._done) return Promise.resolve({ done: true });
      this._done = true;
      return Promise.resolve({ done: false, value: new TextEncoder().encode(sse) });
    }
  };
  const sandbox2 = { window: { localStorage: storage }, TextDecoder };
  const code2 = fs.readFileSync(path.join(__dirname, '..', 'planner', 'planner-cloud.js'), 'utf8');
  vm.createContext(sandbox2);
  sandbox2.fetch = async () => ({ ok: true, body: { getReader: () => reader } });
  vm.runInContext(code2, sandbox2, { filename: 'planner-cloud.js' });
  const C2 = sandbox2.window.PlannerCloud;
  C2.setCustomConfig({ baseUrl: 'https://x.com/v1', apiKey: 'k', modelId: 'm' });
  await C2.ensure();
  const r = await C2.llmChat({ messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(r.content, '前后');
  assert.equal(r.toolCalls.length, 1);
  assert.equal(r.toolCalls[0].name, 'getAthlete');
  assert.equal(JSON.stringify(r.toolCalls[0].args), '{"version":"v1"}');
  assert.equal(r.usage.total_tokens, 9);
  assert.equal(r.assistantMessage.role, 'assistant');
});
