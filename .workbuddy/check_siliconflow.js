/* 硅基流动固定预设自检：配置、固定参数、错误分类、限额、token/费用 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
function loadModules(storage, fetchImpl) {
  const sandbox = {
    window: { localStorage: storage },
    fetch: fetchImpl || (async () => {}),
    TextDecoder, TextEncoder, AbortController,
    Date, Math, JSON, console,
    setTimeout, clearTimeout
  };
  vm.createContext(sandbox);
  for (const n of ['planner/planner-preset.js', 'planner/planner-cloud.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, n), 'utf8'), sandbox, { filename: n });
  }
  // 浏览器里 window === globalThis；vm 沙箱里需手动映射，供 typeof PlannerPreset 生效
  sandbox.PlannerPreset = sandbox.window.PlannerPreset;
  return { C: sandbox.window.PlannerCloud, P: sandbox.window.PlannerPreset, sandbox };
}
function memoryStorage() {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } };
}

test('固定预设：模型 ID 原文、baseUrl、关闭思考、max_tokens、JSON 模式', () => {
  const { C, P } = loadModules(memoryStorage());
  assert.equal(P.PRESET.baseUrl, 'https://api.siliconflow.cn/v1');
  assert.equal(P.PRESET.modelId, 'deepseek-ai/DeepSeek-V4.1-Flash');
  assert.equal(P.PRESET.generation.enable_thinking, false);
  assert.ok(P.PRESET.generation.max_tokens > 0);
  assert.equal(P.PRESET.generation.response_format.type, 'json_object');
  const cfg = C.customConfig();
  assert.equal(cfg.modelId, 'deepseek-ai/DeepSeek-V4.1-Flash');
  assert.equal(cfg.baseUrl, 'https://api.siliconflow.cn/v1');
  assert.ok(!cfg.overridden, '无覆盖时应为固定预设');
});

test('无手动覆盖时 ensure 直接用硅基流动预设，不加载 SDK', async () => {
  const { C } = loadModules(memoryStorage());
  const ok = await C.ensure();
  assert.equal(ok, true);
  assert.equal(C.state.model.source, 'custom');
  assert.equal(C.state.modelId, 'deepseek-ai/DeepSeek-V4.1-Flash');
  assert.equal(C.state.cloud, null);
});

test('streamCustom 请求体固定参数：enable_thinking/max_tokens/JSON，仅无 tools 时叠 JSON', async () => {
  let seen = null;
  const sse = 'data: ' + JSON.stringify({ choices: [{ delta: { content: '{"ok":true}' }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15, prompt_tokens_details: { cached_tokens: 3 } } }) + '\n' + 'data: [DONE]\n';
  const fetchImpl = async (url, opts) => {
    seen = { url, headers: opts.headers, body: JSON.parse(opts.body) };
    return { ok: true, body: { getReader: () => ({ _d: false, read() { if (this._d) return Promise.resolve({ done: true }); this._d = true; return Promise.resolve({ done: false, value: new TextEncoder().encode(sse) }); } }) } };
  };
  const { C } = loadModules(memoryStorage(), fetchImpl);
  await C.ensure();
  // 无 tools：应叠加 response_format + 固定参数
  await C.llmChat({ messages: [{ role: 'user', content: 'x' }] });
  assert.equal(seen.url, 'https://api.siliconflow.cn/v1/chat/completions');
  assert.equal(seen.body.enable_thinking, false);
  assert.equal(seen.body.max_tokens, 8192);
  assert.equal(seen.body.response_format.type, 'json_object');
  assert.equal(seen.body.stream_options.include_usage, true);
  assert.match(seen.headers.Authorization, /^Bearer sk-/);
  assert.equal(seen.body.tools, undefined);
  // 有 tools：不叠 response_format，避免与 function calling 冲突
  await C.llmChat({ messages: [{ role: 'user', content: 'x' }], tools: [{ type: 'function', function: { name: 'f' } }] });
  assert.ok(seen.body.tools);
  assert.equal(seen.body.response_format, undefined);
});

test('usage 记录：缓存 token 拆分正确，未配单价时费用为 null', async () => {
  const storage = memoryStorage();
  const sse = 'data: ' + JSON.stringify({ choices: [{ delta: { content: '{}' }, finish_reason: 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120, prompt_tokens_details: { cached_tokens: 40 } } }) + '\n';
  const fetchImpl = async () => ({ ok: true, body: { getReader: () => ({ _d: false, read() { if (this._d) return Promise.resolve({ done: true }); this._d = true; return Promise.resolve({ done: false, value: new TextEncoder().encode(sse) }); } }) } });
  const { C } = loadModules(storage, fetchImpl);
  await C.ensure();
  await C.llmChat({ messages: [] });
  const log = C.getUsageLog();
  assert.equal(log.length, 1);
  assert.equal(log[0].cached, 40);
  assert.equal(log[0].input, 60);
  assert.equal(log[0].output, 20);
  assert.equal(log[0].total, 120);
  assert.equal(log[0].cost, null, '官方价格未确认，不编造费用');
  assert.ok(C.getLastUsage());
});

test('错误分类：鉴权失败/余额不足/模型不存在/接口不匹配/限流 各自精确', () => {
  const { C } = loadModules(memoryStorage());
  const mk = (status, body) => { const e = new Error(body); e.status = status; e.source = 'custom'; e.body = body; return e; };
  assert.match(C.errText(mk(401, 'Invalid token')), /鉴权失败/);
  assert.match(C.errText(mk(403, 'Forbidden')), /鉴权失败/);
  assert.match(C.errText(mk(402, '{"code":30001,"message":"Sorry, your account balance is insufficient"}')), /余额不足/);
  assert.match(C.errText(mk(404, '{"message":"model not found"}')), /模型名称不存在/);
  assert.match(C.errText(mk(404, '404 page not found')), /接口地址不匹配/);
  assert.match(C.errText(mk(429, 'TPM limit reached')), /限流/);
  const generic = C.errText(mk(500, 'boom'));
  assert.ok(!/模型选择失败/.test(generic), '不得出现笼统的"模型选择失败"');
});

test('最小测试请求：不含运动员隐私、关闭思考、返回 JSON 与 token', async () => {
  let body = null;
  const reply = { choices: [{ message: { content: '{"ok":true}' } }], model: 'deepseek-ai/DeepSeek-V4.1-Flash', usage: { prompt_tokens: 12, completion_tokens: 4, total_tokens: 16 } };
  const fetchImpl = async (url, opts) => { body = JSON.parse(opts.body); return { ok: true, text: async () => JSON.stringify(reply) }; };
  const { C } = loadModules(memoryStorage(), fetchImpl);
  const r = await C.testCustom();
  assert.equal(r.ok, true);
  assert.equal(r.model, 'deepseek-ai/DeepSeek-V4.1-Flash');
  assert.equal(body.messages.length, 2);
  assert.equal(body.enable_thinking, false);
  assert.equal(body.response_format.type, 'json_object');
  assert.equal(body.max_tokens, 64);
  const allText = JSON.stringify(body.messages);
  assert.ok(!/身高|体重|1RM|姓名|student|athlete/i.test(allText), '测试请求不得含运动员隐私');
  assert.equal(r.usage.total_tokens, 16);
});

test('返回格式错误：非 JSON 响应给出明确原因，不是笼统提示', async () => {
  const fetchImpl = async () => ({ ok: true, text: async () => '{"choices":[{"message":{"content":"not json"}}]}' });
  const { C } = loadModules(memoryStorage(), fetchImpl);
  await assert.rejects(() => C.testCustom(), e => /返回格式错误/.test(e.message));
});

test('每日限额：预设 3 次，超限提示次日恢复（逻辑常量）', () => {
  const { P } = loadModules(memoryStorage());
  assert.equal(P.PRESET.dailyLimit, 3);
});
