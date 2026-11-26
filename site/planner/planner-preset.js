/* =====================================================================
 * planner-preset.js — 固定模型预设（硅基流动 · DeepSeek V4.1 Flash）
 * ---------------------------------------------------------------------
 * ★ API Key 就在这里（唯一位置）：apiKey 字段。
 * 安全提醒：本文件会被 scripts/build.py 打包进 site/ 与单文件版，并随 Git
 * 提交到私有仓库。协作助手可见此 Key。请勿把仓库转为公开，也不要把单文件版
 * 发给不受信任的人。若要轮换 Key，只改这里和 localStorage 的覆盖值。
 *
 * 调用契约固定，不随每次请求改措辞，以便命中平台上下文缓存：
 *   - baseUrl / modelId / apiKey 固定；
 *   - generation 里的关闭思考、max_tokens、JSON 输出固定；
 *   - 系统提示词在 planner-prompt.js，工具说明在 planner-tools.js，均固定。
 * ===================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlannerPreset = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var PRESET = {
    provider: 'siliconflow',
    label: '硅基流动 · DeepSeek V4.1 Flash',
    baseUrl: 'https://api.siliconflow.cn/v1',
    /* 平台模型列表返回的原文 ID，按原文保存，不改名、不拼接、不替换 */
    modelId: 'deepseek-ai/DeepSeek-V4.1-Flash',
    apiKey: 'sk-unuohwlqwrbfrcwugeanhcwopvtpqveutdzvcpixumuebbbt',

    generation: {
      /* 关闭深度思考：硅基流动用 enable_thinking（不是 thinking） */
      enable_thinking: false,
      /* 输出上限：给计划 JSON 留足空间，但不顶到窗口上界 */
      max_tokens: 8192,
      temperature: 0.3,
      /* 要求只返回 JSON。注意：带 tools 的轮次不叠加 response_format
         （部分兼容实现会冲突），由固定系统提示词强约束 + 程序侧解析保证。 */
      forceJsonMode: true,
      response_format: { type: 'json_object' }
    },

    /* 估算费用用：每百万 token 单价。未从官方价目确认前留 null，
       界面显示"按平台账单为准"，不编造价格；填了即自动计算。 */
    pricePerMillion: { input: null, output: null, cached: null },

    /* 每个用户每天最多生成次数（设备维度，见 协作说明） */
    dailyLimit: 3
  };

  return {
    VERSION: 'planner-preset-1.0.0',
    PRESET: PRESET,
    /* 返回可直接用于 BYOK 通道的配置对象 */
    asCustomConfig: function () {
      return {
        baseUrl: PRESET.baseUrl,
        apiKey: PRESET.apiKey,
        modelId: PRESET.modelId,
        label: PRESET.label
      };
    }
  };
});
