/* =====================================================================
 * planner-rag.js — 四类资料分隔与证据检索
 * 四类：research_evidence / public_practice / exercise_knowledge / coach_cases
 * 项目要求、教练默认值、论文结果分别标记，不得互相冒充。
 * 生产只用已入库且审核过的材料；检索命中可打开支持段落。
 * 纯模块：可被浏览器与 Node 共用。
 * ===================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlannerRAG = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var VERSION = 'planner-rag-1.0.0';
  var STATUS = { ACTIVE: 'active', SUPERSEDED: 'superseded', WITHDRAWN: 'withdrawn', UNREVIEWED: 'unreviewed' };

  var deps = {
    references: function () { return []; },       // [{ t, k }] 来自 data.js REFERENCES
    exercises: function () { return []; },         // EXERCISES
    cases: function () { return []; }              // 教练案例 [{ id, text, reviewedAt, workspace }]
  };
  function configure(d) { Object.keys(deps).forEach(function (k) { if (d[k]) deps[k] = d[k]; }); }

  function card(fields) {
    return {
      sourceId: fields.sourceId || '',
      documentVersion: fields.documentVersion || '1',
      category: fields.category || 'research_evidence',
      claim: fields.claim || '',
      population: fields.population || '',
      sport: fields.sport || '',
      trainingLevel: fields.trainingLevel || '',
      protocol: fields.protocol || '',
      dose: fields.dose || '',
      comparator: fields.comparator || '',
      outcomes: fields.outcomes || '',
      limitations: fields.limitations || '',
      passageLocator: fields.passageLocator || '',
      originLabel: fields.originLabel || 'research', // research | practice | project | coach
      reviewedBy: fields.reviewedBy || 'library-import',
      reviewedAt: fields.reviewedAt || '',
      status: fields.status || STATUS.ACTIVE,
      raw: fields.raw || ''
    };
  }

  /* 从 data.js 的 E 编号文献建立证据卡；保留适用边界作为反对/不适用证据 */
  function buildEvidenceCards() {
    var refs = deps.references() || [];
    return refs.map(function (r, i) {
      var t = r.t || '';
      var k = r.k || '';
      var m = t.match(/^(E\d+)/);
      var id = m ? m[1] : ('REF' + (i + 1));
      var doi = (t.match(/DOI\s+(10\.\S+)/) || [])[1] || '';
      var claim = k.split(/\s*适用边界[：:]/)[0].trim();
      var limits = (k.split(/\s*适用边界[：:]/)[1] || '').trim();
      return card({
        sourceId: id,
        category: 'research_evidence',
        originLabel: 'research',
        claim: claim,
        limitations: limits,
        passageLocator: doi ? ('DOI ' + doi) : ('REFERENCES[' + i + ']'),
        reviewedAt: '2026-11-25',
        status: STATUS.ACTIVE,
        raw: k
      });
    });
  }

  /* 动作知识卡：动作 ID、目的、剂量单位、技术前提、负荷方式、升降阶 */
  function buildExerciseCards() {
    return (deps.exercises() || []).map(function (ex) {
      return card({
        sourceId: 'EX:' + ex.id,
        category: 'exercise_knowledge',
        originLabel: 'coach',
        claim: [ex.name, ex.cat || ex.category || '', ex.mode || '', ex.note || ''].filter(Boolean).join(' · '),
        passageLocator: 'EXERCISES[' + ex.id + ']',
        reviewedAt: '2026-11-25',
        status: STATUS.ACTIVE,
        raw: JSON.stringify(ex)
      });
    });
  }

  /* 教练案例：受工作空间权限控制；未审核的不进入生产检索 */
  function buildCaseCards() {
    return (deps.cases() || []).filter(function (c) {
      return c && c.reviewedAt && c.status !== STATUS.UNREVIEWED;
    }).map(function (c) {
      return card({
        sourceId: 'CASE:' + c.id,
        category: 'coach_cases',
        originLabel: 'coach',
        claim: c.text || '',
        limitations: '单个教练案例，非研究证据；受工作空间权限控制',
        passageLocator: 'case:' + c.id,
        reviewedAt: c.reviewedAt,
        status: c.status || STATUS.ACTIVE,
        raw: JSON.stringify(c)
      });
    });
  }

  /* 公开实践卡：标准计划 xlsx 作为公开训练实践，明确对象/时间/上下文/是否完整 */
  var practiceCards = [
    card({
      sourceId: 'PRA:standard-12w',
      category: 'public_practice',
      originLabel: 'practice',
      claim: '12 周篮球冬训体能储备标准计划：上下肢分课、奇偶周交替 A/PAP ↔ B/SSC、阶段递进、主项≥5′、Met 循环。',
      population: '篮球运动员（示例计划，个人信息已去标识）',
      sport: 'basketball',
      trainingLevel: '未标明',
      protocol: '12 周，每周 5 次体能课',
      limitations: '单一示例计划、无对照；群聚 1×15 不在本表中，属于项目要求而非本表证明。',
      passageLocator: '.workbuddy/standard_plan_dump.md',
      reviewedAt: '2026-11-26',
      status: STATUS.ACTIVE
    })
  ];

  function allCards() {
    return [].concat(buildEvidenceCards(), practiceCards, buildExerciseCards(), buildCaseCards());
  }

  function byId(id) {
    return allCards().find(function (c) { return c.sourceId === id; }) || null;
  }

  /* 按具体决策提问检索：不按“篮球体能”宽泛命中；同时返回反对/不适用证据 */
  function search(query, opts) {
    opts = opts || {};
    var category = opts.category;
    var raw = String(query || '').toLowerCase();
    var terms = raw.split(/[\s,，、；;]+/).filter(function (x) { return x.length >= 2; });
    var scored = [];
    allCards().forEach(function (c) {
      if (c.status === STATUS.WITHDRAWN || c.status === STATUS.SUPERSEDED) return;
      if (category && c.category !== category) return;
      var hay = (c.claim + ' ' + c.limitations + ' ' + c.raw).toLowerCase();
      var score = 0;
      terms.forEach(function (t) { if (hay.indexOf(t) >= 0) score += 1; });
      if (score > 0) scored.push({ card: c, score: score });
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    var out = scored.slice(0, opts.limit || 6).map(function (x) { return x.card; });
    // 主动附出适用边界证据（反对/不适用）
    var counter = out.filter(function (c) { return !!c.limitations; }).slice(0, 3);
    return { matches: out, counterEvidence: counter, query: query, version: VERSION };
  }

  function passage(sourceId) {
    var c = byId(sourceId);
    if (!c) return { found: false, reason: 'sourceId 不存在或未经审核' };
    if (c.status !== STATUS.ACTIVE) return { found: false, reason: '状态为 ' + c.status };
    return { found: true, card: c };
  }

  return {
    VERSION: VERSION,
    STATUS: STATUS,
    configure: configure,
    card: card,
    buildEvidenceCards: buildEvidenceCards,
    buildExerciseCards: buildExerciseCards,
    buildCaseCards: buildCaseCards,
    practiceCards: practiceCards,
    allCards: allCards,
    byId: byId,
    search: search,
    passage: passage
  };
});
