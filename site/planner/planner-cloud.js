/* =====================================================================
 * planner-cloud.js — 云服务桥接（仅浏览器）
 * 职责：加载固定版本 SDK、初始化唯一的 cloud 客户端、封装带 function calling 的
 * 流式模型调用、任务与草稿的云端持久化（登录后）。
 * 安全：前端只有 publishableKey；不写任何 long-lived key；不手写 .cloud/fetch。
 * 失败路径明确报错，不静默降级为规则引擎；未登录时任务只落本机并明确提示。
 * ===================================================================== */
(function (root) {
  'use strict';

  var PLANNER_CLOUD = (function () {
    var VERSION = 'planner-cloud-1.0.0';

    /* 纯函数：把流式 tool_calls 分片按 index 归并（可独立测试） */
    function accumulateToolCall(calls, deltaCalls) {
      (deltaCalls || []).forEach(function (tc) {
        var idx = tc.index || 0;
        var cur = calls.get(idx) || { id: '', name: '', args: '' };
        if (tc.id) cur.id = tc.id;
        if (tc.function && tc.function.name) cur.name += tc.function.name;
        if (tc.function && tc.function.arguments) cur.args += tc.function.arguments;
        calls.set(idx, cur);
      });
      return calls;
    }
    function parseToolCalls(calls) {
      return Array.from(calls.values()).map(function (c) {
        var args = {};
        try { args = c.args ? JSON.parse(c.args) : {}; }
        catch (e) { args = { _parseError: true, raw: c.args }; }
        return { id: c.id, name: c.name, args: args };
      });
    }

    var CLOUD = {
      endpoint: 'https://basketball-snc-desk.app.workbuddy.host',
      oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
      publishableKey: 'wbpk_wbTirVffVfhJQX84tU8U50_6oLP9SnnXWzeTspQSNiHcEsN5yuqt3di'
    };
    var SDK = {
      src: 'https://cdn.jsdelivr.net/npm/@tencent-ai/workbuddy-cloud-sdk@0.1.4-dev.71e5d1e.202611161655/lib/index.global.js',
      integrity: 'sha384-6yxnkOdsYedUWX/Z+ulluqqMcfvl4EimVdKA7jFGD8P8a6yUWNPqK+du0PSKiGWJ'
    };

    var state = {
      cloud: null, modelId: null, model: null, ready: false, sdkPromise: null,
      signedIn: false, user: null, session: null,
      custom: null, // 实际生效配置：预设或用户覆盖；非空时完全走自带通道
      lastUsage: null, // 最近一次调用的 token 明细
      usageLog: [] // 本机调用记录（token / 费用 / 时间）
    };

    /* ---------- 模型配置：固定预设（硅基流动），本机可覆盖 ---------- */
    var CUSTOM_STORE = 'planner_custom_model_v1';
    var USAGE_STORE = 'planner_usage_log_v1';
    function readStorage() {
      try { return window.localStorage; } catch (e) { return null; }
    }
    function presetConfig() {
      if (typeof PlannerPreset === 'undefined' || !PlannerPreset || !PlannerPreset.PRESET) return null;
      return PlannerPreset.asCustomConfig();
    }
    function customConfig() {
      // 用户手动覆盖优先；没有覆盖就用固定预设（硅基流动 DeepSeek V4.1 Flash）
      var ls = readStorage();
      if (ls) {
        try {
          var c = JSON.parse(ls.getItem(CUSTOM_STORE) || 'null');
          if (c && c.baseUrl && c.apiKey && c.modelId) {
            return {
              baseUrl: String(c.baseUrl).replace(/\/+$/, ''),
              apiKey: String(c.apiKey),
              modelId: String(c.modelId),
              label: c.label ? String(c.label) : '',
              overridden: true
            };
          }
        } catch (e) { /* 覆盖值损坏则回退预设 */ }
      }
      return presetConfig();
    }
    function setCustomConfig(cfg) {
      var ls = readStorage();
      if (!ls) return false;
      if (!cfg || !cfg.baseUrl || !cfg.apiKey || !cfg.modelId) return false;
      var c = {
        baseUrl: String(cfg.baseUrl).trim().replace(/\/+$/, ''),
        apiKey: String(cfg.apiKey).trim(),
        modelId: String(cfg.modelId).trim(),
        label: cfg.label ? String(cfg.label) : ''
      };
      // 允许填 https://api.deepseek.com/v1 或 https://api.deepseek.com，统一到 /chat/completions
      if (/\/chat\/completions$/.test(c.baseUrl)) c.baseUrl = c.baseUrl.replace(/\/chat\/completions$/, '');
      ls.setItem(CUSTOM_STORE, JSON.stringify(c));
      resetRuntime();
      state.custom = c;
      return true;
    }
    function clearCustomConfig() {
      var ls = readStorage();
      if (ls) ls.removeItem(CUSTOM_STORE);
      resetRuntime();
      state.custom = presetConfig(); // 恢复固定预设，不回退到 WorkBuddy 内置模型
    }
    function resetRuntime() {
      state.ready = false; state.modelId = null; state.model = null; state.sdkPromise = null;
    }
    function initFromStorage() {
      state.custom = customConfig();
      state.usageLog = readUsageLog();
    }

    /* ---------- 调用记录与费用估算（token 明细来自平台 usage，费用不编造） ---------- */
    function readUsageLog() {
      var ls = readStorage();
      if (!ls) return [];
      try { return JSON.parse(ls.getItem(USAGE_STORE) || '[]') || []; }
      catch (e) { return []; }
    }
    function writeUsageLog(rows) {
      var ls = readStorage();
      if (!ls) return;
      try { ls.setItem(USAGE_STORE, JSON.stringify(rows.slice(0, 60))); } catch (e) { /* ignore */ }
    }
    function estimateCost(usage) {
      var p = (typeof PlannerPreset !== 'undefined' && PlannerPreset && PlannerPreset.PRESET)
        ? PlannerPreset.PRESET.pricePerMillion : null;
      if (!p || p.input == null || p.output == null) return null; // 官方价格未确认，不编造
      var u = usage || {};
      var cached = (u.prompt_tokens_details && u.prompt_tokens_details.cached_tokens) ||
        u.prompt_cache_hit_tokens || 0;
      var input = Math.max(0, (u.prompt_tokens || 0) - cached);
      var output = u.completion_tokens || 0;
      return (input * p.input + cached * (p.cached == null ? p.input : p.cached) + output * p.output) / 1e6;
    }
    function recordUsage(usage, meta) {
      var u = usage || {};
      var cached = (u.prompt_tokens_details && u.prompt_tokens_details.cached_tokens) ||
        u.prompt_cache_hit_tokens || 0;
      var row = {
        at: new Date().toLocaleString('zh-CN'),
        model: (meta && meta.model) || state.modelId,
        stage: (meta && meta.stage) || '',
        input: (u.prompt_tokens || 0) - cached,
        output: u.completion_tokens || 0,
        cached: cached,
        total: u.total_tokens || ((u.prompt_tokens || 0) + (u.completion_tokens || 0)),
        cost: estimateCost(u),
        ok: meta && meta.ok !== false
      };
      state.lastUsage = row;
      state.usageLog.unshift(row);
      writeUsageLog(state.usageLog);
      return row;
    }
    initFromStorage();

    /* 把自带模型的 baseUrl 拼成完整接口地址（纯函数，可测） */
    function completionsUrl(baseUrl) {
      var b = String(baseUrl || '').trim().replace(/\/+$/, '');
      if (/\/chat\/completions$/.test(b)) return b;
      return b + '/chat/completions';
    }

    function loadSDK() {
      if (typeof WorkBuddyCloud !== 'undefined') return Promise.resolve();
      if (state.sdkPromise) return state.sdkPromise;
      state.sdkPromise = new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = SDK.src; s.integrity = SDK.integrity; s.crossOrigin = 'anonymous'; s.async = true;
        var timer = setTimeout(function () { s.remove(); reject(new Error('AI 规划服务加载超时，请检查网络')); }, 15000);
        s.onload = function () { clearTimeout(timer); resolve(); };
        s.onerror = function () { clearTimeout(timer); s.remove(); reject(new Error('AI 规划服务加载失败或完整性校验未通过')); };
        document.head.appendChild(s);
      }).catch(function (e) { state.sdkPromise = null; throw e; });
      return state.sdkPromise;
    }

    function createClient() {
      if (state.cloud) return state.cloud;
      state.cloud = WorkBuddyCloud.createWorkBuddyCloud({
        endpoint: CLOUD.endpoint,
        oauthRelayBaseUrl: CLOUD.oauthRelayBaseUrl,
        publishableKey: CLOUD.publishableKey
      });
      return state.cloud;
    }

    async function ensure(opts) {
      opts = opts || {};
      if (state.ready && state.modelId) return true;
      // 自带模型：不做 SDK 加载、不拉模型列表、不校验 OAuth，直接就绪
      var cfg = state.custom || customConfig();
      if (cfg) {
        state.custom = cfg;
        state.model = {
          id: cfg.modelId,
          name: cfg.label || cfg.modelId,
          supportsToolCall: true,
          source: 'custom'
        };
        state.modelId = cfg.modelId;
        state.ready = true;
        return true;
      }
      await loadSDK();
      var cloud = createClient();
      // OAuth 回调优先处理（在 route guard 之前）
      if (!opts.skipAuthCallback) await restoreAuth(cloud);
      var models = await cloud.llm.models.list();
      var m = (models || []).find(function (x) { return x.disabled !== true; });
      if (!m) throw new Error('暂无可用的规划模型');
      state.model = m; state.modelId = m.id; state.ready = true;
      return true;
    }

    /* 自带模型：标准 OpenAI 兼容流式请求，SSE 解析与 tool_calls 归并复用同一套函数 */
    async function streamCustom(opts) {
      var cfg = state.custom || customConfig();
      if (!cfg) throw new Error('请先配置自带模型');
      var messages = opts.messages || [];
      var controller = opts.signal || (typeof AbortController !== 'undefined' ? new AbortController() : null);
      var gen = (typeof PlannerPreset !== 'undefined' && PlannerPreset && PlannerPreset.PRESET)
        ? PlannerPreset.PRESET.generation : {};
      // 固定参数：关闭深度思考 + max_tokens 上限 + 低随机性；不随请求改措辞，利于缓存
      var body = {
        model: state.modelId,
        messages: messages,
        stream: true,
        temperature: gen.temperature === undefined ? 0.3 : gen.temperature
      };
      if (gen.enable_thinking !== undefined) body.enable_thinking = gen.enable_thinking;
      if (gen.thinking_budget !== undefined) body.thinking_budget = gen.thinking_budget;
      if (gen.max_tokens) body.max_tokens = gen.max_tokens;
      var hasTools = !!(opts.tools && opts.tools.length);
      if (hasTools) {
        body.tools = opts.tools;
        body.tool_choice = opts.tool_choice || 'auto';
      } else if (gen.forceJsonMode && gen.response_format) {
        // 只在无 tools 的轮次叠加 JSON 模式，避免与 function calling 冲突
        body.response_format = gen.response_format;
      }
      // 流式请求带 usage（含缓存命中 token）
      body.stream_options = { include_usage: true };
      var resp;
      try {
        resp = await fetch(completionsUrl(cfg.baseUrl), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + cfg.apiKey
          },
          body: JSON.stringify(body),
          signal: controller ? controller.signal : undefined
        });
      } catch (e) {
        // 浏览器直连第三方 API 常见失败：CORS / 网络 / 地址错误，给出可操作提示
        throw new Error('自带模型连接失败（浏览器直连需 API 支持跨域）：' + ((e && e.message) || e));
      }
      if (!resp.ok) {
        var detail = '';
        try { detail = (await resp.text()).slice(0, 500); } catch (e) { /* ignore */ }
        var err = new Error(detail || ('HTTP ' + resp.status));
        err.status = resp.status;
        err.source = 'custom';
        err.body = detail;
        throw err;
      }
      if (!resp.body || typeof resp.body.getReader !== 'function') {
        throw new Error('自带模型返回不支持流式读取，请确认接口为 OpenAI 兼容流式端点');
      }
      var reader = resp.body.getReader();
      var decoder = new TextDecoder('utf-8');
      var buffer = '', content = '', reasoning = '', usage = null;
      var calls = new Map(), finishReason = null;
      var consume = function (line) {
        if (!line || line.charAt(0) !== '{') return;
        var chunk;
        try { chunk = JSON.parse(line); } catch (e) { return; }
        var ch = chunk.choices && chunk.choices[0];
        var delta = ch && ch.delta;
        if (delta && delta.content) content += delta.content;
        if (delta && delta.reasoning_content) reasoning += delta.reasoning_content;
        if (delta && delta.tool_calls) accumulateToolCall(calls, delta.tool_calls);
        if (ch && ch.finish_reason) finishReason = ch.finish_reason;
        if (chunk.usage) usage = chunk.usage;
      };
      while (true) {
        var rd = await reader.read();
        if (rd.done) break;
        buffer += decoder.decode(rd.value, { stream: true });
        var nl;
        while ((nl = buffer.indexOf('\n')) >= 0) {
          var line = buffer.slice(0, nl).replace(/\r$/, '');
          buffer = buffer.slice(nl + 1);
          if (line.indexOf('data:') === 0) {
            var payload = line.slice(5).trim();
            if (payload === '[DONE]') continue;
            consume(payload);
          }
        }
      }
      if (buffer.trim().indexOf('data:') === 0) {
        var tail = buffer.trim().slice(5).trim();
        if (tail && tail !== '[DONE]') consume(tail);
      }
      var toolCalls = parseToolCalls(calls);
      var assistantMessage = {
        role: 'assistant',
        content: content || null,
        tool_calls: toolCalls.length ? toolCalls.map(function (t) {
          return { id: t.id, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.args) } };
        }) : undefined
      };
      if (usage) recordUsage(usage, { model: state.modelId, stage: opts.stage || '', ok: true });
      return {
        content: content, reasoning: reasoning, toolCalls: toolCalls,
        assistantMessage: assistantMessage, usage: usage, finishReason: finishReason
      };
    }

    /* 最小测试请求：不含任何运动员隐私，验证鉴权/模型名/接口/JSON 解析 */
    async function testCustom(cfg) {
      var c = cfg || customConfig();
      if (!c || !c.baseUrl || !c.apiKey || !c.modelId) throw new Error('请填写接口地址、API Key 与模型名称');
      var gen = (typeof PlannerPreset !== 'undefined' && PlannerPreset && PlannerPreset.PRESET)
        ? PlannerPreset.PRESET.generation : {};
      var body = {
        model: c.modelId,
        messages: [
          { role: 'system', content: '只输出合法 JSON，格式：{"ok":true}。不要输出其它文字。' },
          { role: 'user', content: 'ping' }
        ],
        stream: false,
        max_tokens: 64,
        temperature: gen.temperature === undefined ? 0.3 : gen.temperature,
        response_format: { type: 'json_object' }
      };
      if (gen.enable_thinking !== undefined) body.enable_thinking = gen.enable_thinking;
      var resp;
      try {
        resp = await fetch(completionsUrl(c.baseUrl), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.apiKey },
          body: JSON.stringify(body)
        });
      } catch (e) {
        throw new Error('连接失败（浏览器直连需 API 支持跨域）：' + ((e && e.message) || e));
      }
      var text = await resp.text();
      if (!resp.ok) {
        var err = new Error(text.slice(0, 300) || ('HTTP ' + resp.status));
        err.status = resp.status;
        err.source = 'custom';
        err.body = text.slice(0, 300);
        throw err;
      }
      var j;
      try {
        j = JSON.parse(text);
        if (!j.choices || !j.choices.length) throw new Error('响应中无 choices');
        var msg = j.choices[0].message || {};
        var raw = msg.content || '';
        // 验证 JSON 解析：模型返回的文本必须能被解析（允许 ```json 包裹）
        var cleaned = String(raw).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
        var parsed = JSON.parse(cleaned);
        if (!parsed || typeof parsed !== 'object') throw new Error('返回 JSON 不是对象');
      } catch (e) {
        var je = new Error('返回格式错误：' + ((e && e.message) || e) + '（原始片段：' + String(text).slice(0, 160) + '）');
        je.source = 'custom'; je.parseFailed = true;
        throw je;
      }
      if (j.usage) recordUsage(j.usage, { model: c.modelId, stage: 'test', ok: true });
      return { ok: true, usage: j.usage || null, model: j.model || c.modelId };
    }

    async function restoreAuth(cloud) {
      try {
        var url = new URL(location.href);
        var hasCb = url.searchParams.has('code') || url.searchParams.has('error');
        if (hasCb) {
          var provider = url.searchParams.get('provider');
          if (provider === 'workbuddy' && typeof cloud.auth.handleWorkBuddyCallback === 'function') {
            var r = await cloud.auth.handleWorkBuddyCallback();
            if (!r.error && r.data) {
              for (var k of ['code', 'state', 'provider']) url.searchParams.delete(k);
              history.replaceState(null, '', url.pathname + url.search + url.hash);
            }
          }
          // 其它 provider 不处理，避免误报
        }
        var sess = await cloud.auth.getSession();
        state.session = sess && sess.data ? sess.data : null;
        state.signedIn = !!state.session;
        state.user = state.session && state.session.user ? state.session.user : null;
      } catch (e) {
        state.signedIn = false; state.user = null;
      }
    }

    async function signIn() {
      await loadSDK();
      var cloud = createClient();
      var back = new URL(location.href);
      back.pathname = '/';
      for (var k of ['code', 'state', 'provider']) back.searchParams.delete(k);
      var r = await cloud.auth.signInWithOAuth({ provider: 'workbuddy', redirectTo: back.toString() });
      if (r.error) throw new Error(r.error.message || '登录失败');
      if (r.data && r.data.url) location.assign(r.data.url);
      else throw new Error('未获得登录跳转地址');
    }

    async function signOut() {
      if (!state.cloud) return;
      await state.cloud.auth.signOut();
      state.signedIn = false; state.user = null; state.session = null;
    }

    function errorCode(err) {
      return String((err && err.error && err.error.code) || (err && err.code) || '');
    }
    function errorStatus(err) {
      return Number((err && err.status) || (err && err.error && err.error.status) ||
        (err && err.response && err.response.status) || 0);
    }
    function errorText(err) {
      return String((err && err.error && err.error.message) || (err && err.message) || '');
    }
    function isQuotaError(err) {
      return /^quota_|quota_exceeded|insufficient_quota|额度|quota/i.test(errorCode(err) + ' ' + errorText(err));
    }
    function isRateLimitError(err) {
      if (errorStatus(err) === 429) return true;
      return /rate[_ -]?limit|too_many_requests|请求.{0,4}频繁|限流/i.test(errorCode(err) + ' ' + errorText(err));
    }

    function errText(err) {
      var code = errorCode(err);
      var status = errorStatus(err);
      if (err && err.source === 'custom') {
        var body = String(err.body || errorText(err) || '');
        if (status === 401 || status === 403 || /invalid token|鉴权|authentication|unauthorized/i.test(body))
          return '鉴权失败：API Key 无效或已过期，请检查硅基流动密钥。';
        if (status === 402 || /balance is insufficient|insufficient balance|余额不足/i.test(body))
          return '账户余额不足：硅基流动账户余额不足，请先充值后重试（原数据已保留）。';
        if (status === 404 && /model|模型/i.test(body))
          return '模型名称不存在：请核对模型 ID 是否与硅基流动控制台一致。';
        if (status === 404 || /404 page not found/i.test(body))
          return '接口地址不匹配：请确认 Base URL 为 https://api.siliconflow.cn/v1。';
        if (status === 400 && /model/i.test(body))
          return '模型名称或参数不被接受：' + body.slice(0, 160);
        if (isRateLimitError(err)) return '触发平台限流（TPM/RPM），请稍后再试。';
        if (isQuotaError(err)) return '平台额度不足，请检查硅基流动账户。';
        return '模型服务返回错误：' + (body || ('HTTP ' + status) || '未知错误');
      }
      if (code.indexOf('auth_') === 0) return '当前环境未授权调用 AI 规划（请在已发布的在线网页中打开）。';
      if (isQuotaError(err)) return '模型额度已用完，请到云端控制台查看或重置额度后再生成。';
      if (isRateLimitError(err)) return '模型请求过于频繁，已自动等待重试；若仍受限，请稍后再试。';
      if (code.indexOf('gateway_') === 0 || code.indexOf('model_') === 0) return '模型服务暂时不可用，可重试。';
      if (code === 'request_stream_required') return '请求参数有误，请重试。';
      return errorText(err) || '模型调用失败';
    }

    /* 单次流式调用：把 tool_calls 片段按 index 归并 */
    async function streamOnce(opts) {
      if (state.custom || customConfig()) return streamCustom(opts);
      var messages = opts.messages || [];
      var controller = opts.signal || (typeof AbortController !== 'undefined' ? new AbortController() : null);
      var content = '', reasoning = '', usage = null;
      var calls = new Map();
      var finishReason = null;
      var callParams = {
        model: state.modelId,
        messages: messages,
        stream: true,
        stream_options: { include_usage: true },
        signal: controller ? controller.signal : undefined
      };
      if (opts.tools && opts.tools.length) {
        callParams.tools = opts.tools;
        callParams.tool_choice = opts.tool_choice || 'auto';
      }
      if (opts.conversationId) callParams.conversationId = opts.conversationId;
      if (opts.temperature !== undefined) callParams.temperature = opts.temperature;

      for await (var chunk of state.cloud.llm.chat.completions.create(callParams)) {
        var ch = chunk.choices && chunk.choices[0];
        var delta = ch && ch.delta;
        if (delta && delta.content) content += delta.content;
        if (delta && delta.reasoning_content) reasoning += delta.reasoning_content;
        if (delta && delta.tool_calls) accumulateToolCall(calls, delta.tool_calls);
        if (ch && ch.finish_reason) finishReason = ch.finish_reason;
        if (chunk.usage) usage = chunk.usage;
      }

      var toolCalls = parseToolCalls(calls);
      var assistantMessage = {
        role: 'assistant',
        content: content || null,
        tool_calls: toolCalls.length ? toolCalls.map(function (t) {
          return { id: t.id, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.args) } };
        }) : undefined
      };
      return {
        content: content, reasoning: reasoning, toolCalls: toolCalls,
        assistantMessage: assistantMessage, usage: usage, finishReason: finishReason
      };
    }

    /* 429 退避重试：只在明确限流时重试；额度耗尽直接报明原因，不做无效等待 */
    async function llmChat(opts) {
      if (!state.modelId || (!state.cloud && !state.custom)) throw new Error('请先初始化 AI 规划服务');
      var maxRetries = opts.retries === undefined ? 2 : Math.max(0, Number(opts.retries) || 0);
      var sleep = opts.sleep || function (ms) {
        return new Promise(function (resolve) { setTimeout(resolve, ms); });
      };
      for (var attempt = 0; ; attempt++) {
        try {
          return await streamOnce(opts);
        } catch (e) {
          var aborted = opts.signal && opts.signal.aborted;
          if (attempt < maxRetries && isRateLimitError(e) && !aborted) {
            await sleep(Math.min(4000, 700 * Math.pow(2, attempt)));
            continue;
          }
          throw e;
        }
      }
    }

    /* ---------- 任务与草稿持久化：优先云数据库（需登录），未登录落本机并明确标注 ---------- */
    var TABLES = {
      jobs: 'planning_jobs',
      artifacts: 'planning_artifacts',
      reviews: 'plan_reviews'
    };

    async function dbReady() {
      await loadSDK(); createClient(); await restoreAuth(state.cloud);
      return state.signedIn;
    }

    function dbRowForJob(job) {
      return {
        job_key: job.id,
        athlete_id: job.snapshot && job.snapshot.athleteId || '',
        input_version: job.snapshot && job.snapshot.version || '',
        state: job.state || 'queued',
        prompt: job.prompt || '',
        snapshot: job.snapshot || {},
        blueprint: job.blueprint || null,
        audit: job.audit || null,
        tool_call_log: job.toolCallLog || [],
        usage: job.usage || null,
        error: job.error || null,
        updated_at: new Date().toISOString()
      };
    }

    async function saveJob(job) {
      if (!await dbReady()) return { persisted: 'local', reason: '未登录，任务仅保存在本机浏览器' };
      var row = dbRowForJob(job);
      var cloud = createClient();
      var existing = await cloud.database.from(TABLES.jobs).select('id').eq('job_key', job.id).maybeSingle();
      if (existing.error) return { persisted: 'local', reason: existing.error.message };
      if (existing.data) {
        var up = await cloud.database.from(TABLES.jobs).update(row).eq('job_key', job.id).select();
        if (up.error || !up.data || !up.data.length) return { persisted: 'local', reason: (up.error && up.error.message) || '更新未生效（无权限或不存在）' };
        return { persisted: 'cloud' };
      }
      var ins = await cloud.database.from(TABLES.jobs).insert(row).select();
      if (ins.error || !ins.data || !ins.data.length) return { persisted: 'local', reason: (ins.error && ins.error.message) || '写入未生效' };
      return { persisted: 'cloud' };
    }

    async function listJobs(limit) {
      if (!await dbReady()) return { persisted: 'local', jobs: [] };
      var cloud = createClient();
      var r = await cloud.database.from(TABLES.jobs).select('*').order('updated_at', { ascending: false }).limit(limit || 30);
      if (r.error) return { persisted: 'local', jobs: [], reason: r.error.message };
      return { persisted: 'cloud', jobs: r.data || [] };
    }

    async function saveArtifact(artifactId, obj) {
      if (!await dbReady()) return { persisted: 'local' };
      var cloud = createClient();
      var row = {
        artifact_key: artifactId,
        plan: obj,
        state: (obj.review && obj.review.approval) || 'draft',
        updated_at: new Date().toISOString()
      };
      var ex = await cloud.database.from(TABLES.artifacts).select('id').eq('artifact_key', artifactId).maybeSingle();
      if (ex.error) return { persisted: 'local', reason: ex.error.message };
      if (ex.data) {
        var up = await cloud.database.from(TABLES.artifacts).update(row).eq('artifact_key', artifactId).select();
        return (up.error || !up.data || !up.data.length) ? { persisted: 'local', reason: up.error && up.error.message } : { persisted: 'cloud' };
      }
      var ins = await cloud.database.from(TABLES.artifacts).insert(row).select();
      return (ins.error || !ins.data || !ins.data.length) ? { persisted: 'local', reason: ins.error && ins.error.message } : { persisted: 'cloud' };
    }

    return {
      VERSION: VERSION, CLOUD: CLOUD, TABLES: TABLES, state: state,
      accumulateToolCall: accumulateToolCall, parseToolCalls: parseToolCalls,
      isRateLimitError: isRateLimitError, isQuotaError: isQuotaError,
      completionsUrl: completionsUrl, customConfig: customConfig,
      setCustomConfig: setCustomConfig, clearCustomConfig: clearCustomConfig,
      presetConfig: presetConfig, testCustom: testCustom, resetRuntime: resetRuntime,
      recordUsage: recordUsage, estimateCost: estimateCost,
      getUsageLog: function () { return state.usageLog.slice(); },
      getLastUsage: function () { return state.lastUsage; },
      ensure: ensure, signIn: signIn, signOut: signOut, errText: errText,
      llmChat: llmChat, dbReady: dbReady, saveJob: saveJob, listJobs: listJobs, saveArtifact: saveArtifact
    };
  })();

  root.PlannerCloud = PLANNER_CLOUD;
})(window);
