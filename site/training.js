/* Pure training policy. Evidence identifiers refer to docs/research/. No DOM or storage. */
"use strict";
const TrainingEngine = (function () {
  const VERSION = 4;
  const DUAL = [
    "mid_thigh_pull",
    "power_clean",
    "push_press_behind_neck",
  ];
  const INTRODUCED = "weighted_step_up rack_quarter_squat high_pull jump_rope step_up clean_pull hang_power_clean push_press assisted_pullup".split(" ");
  const CURATED =
    "back_squat deadlift bench_press incline_bench db_bench db_deadbug_press weighted_pushup ohp push_press_behind_neck split_jerk landmine_press front_squat rdl single_leg_rdl bulgarian_split_squat reverse_lunge walking_lunge quarter_squat split_quarter_squat box_squat power_clean power_snatch mid_thigh_pull mid_thigh_jump barbell_squat_jump kb_swing db_snatch depth_jump drop_jump drop_landing bounds single_leg_hop pogo_jump straight_knee_jump box_jump squat_jump broad_jump cm_jump pullup lat_pulldown db_row barbell_row nordic_curl leg_curl standing_calf_raise seated_calf_raise copenhagen face_pull hip_thrust goblet_squat split_squat kb_deadlift pushup sprint_10m sprint_30m decel_drill change_of_direction reactive_agility lateral_bound sled_push mb_chest_pass mb_rotational_throw dead_bug plank side_plank pallof_press bear_crawl rowing air_bike interval_run".split(
      " ",
    ).concat(INTRODUCED);
  const POWER = [
    "power_clean",
    "power_snatch",
    "mid_thigh_pull",
    "mid_thigh_jump",
    "high_pull",
    "clean_pull",
    "hang_power_clean",
    "push_press",
    "barbell_squat_jump",
    "kb_swing",
    "db_snatch",
    "push_press_behind_neck",
    "split_jerk",
    "mb_chest_pass",
    "mb_rotational_throw",
  ];
  const OVERHEAD = [
    "ohp",
    "push_press",
    "power_snatch",
    "db_snatch",
    "split_jerk",
    "push_press_behind_neck",
  ];
  const TESTS = {
    back_squat: "squat",
    deadlift: "deadlift",
    bench_press: "bench",
    power_clean: "clean",
    push_press_behind_neck: "pushpress",
    split_jerk: "jerk",
    power_snatch: "snatch",
    mid_thigh_pull: "midThighPull",
    box_squat: "boxSquat",
  };
  const PHASE = {
    gpp: { summary: "2种基础增强式 ×4组；背蹲5×10，从62.5%起；前蹲5×5，保加利亚蹲和RDL各4×8，首组留1–2次。" },
    power: { summary: "3种增强式 ×4组；背蹲/箱蹲5×5从77.5%起，后段3×3从85%起；架上1/4蹲5×5、负重单腿上箱4×6–8、RDL4×8。" },
    speed: { summary: "3种增强式 ×4组；一种举重衍生项3×5，再高翻；1/4蹲4×8、箱蹲5×5、保加利亚蹲与RDL各4×8。" },
    conversion: { summary: "保留专项跳、举重衍生和少量力量，用比赛距离与输出质量控制训练量。" },
  };
  const RULES = "上肢推、上肢拉、下肢力量、下肢爆发、核心分课。增强式和功率前置、再做力量主项；辅项按弱项补强。计划百分比是目标，不等于当次可执行重量。只有颈后急推、中腿拉、高翻可改群聚1×15；新课默认传统组。速度/最大功率/专项推进爆发负荷需验证功率损失≤5%。";
  const n = (x) =>
    Number.isFinite(Number(x)) && x !== "" && x != null ? Number(x) : null;
  const round = (x, step = 2.5) => Math.round(x / step) * step;
  const ex = (id) => EXERCISES.find((e) => e.id === id);
  const date = (d) => d.toISOString().slice(0, 10);
  const plus = (s, k) => {
    const d = new Date(s + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + k);
    return date(d);
  };
  const diff = (a, b) =>
    Math.round(
      (new Date(a + "T12:00:00Z") - new Date(b + "T12:00:00Z")) / 86400000,
    );
  function profile(s) {
    const sport = /足球|soccer|football/i.test(s.specialty || "")
      ? "football"
      : /排球|volleyball/i.test(s.specialty || "")
        ? "volleyball"
        : "basketball";
    const pos = s.position || "";
    const role =
      sport === "football"
        ? /门将|goalkeeper/i.test(pos)
          ? "keeper"
          : /边|翼|前锋|wing/i.test(pos)
            ? "runner"
            : "field"
        : sport === "volleyball"
          ? /自由|libero/i.test(pos)
            ? "libero"
            : /副攻|middle/i.test(pos)
              ? "middle"
              : "hitter"
          : /中锋|内线|center/i.test(pos)
            ? "inside"
            : /前锋|forward/i.test(pos)
              ? "wing"
              : "guard";
    const years = n(s.years) || 0;
    const level =
      s.level === "初级"
        ? 0
        : s.level === "精英"
          ? 2
          : s.level === "中级"
            ? 1
            : years < 1
              ? 0
              : years < 4
                ? 1
                : 2;
    const goals = String(s.goals || "");
    const deficits = weakness(s, sport, role);
    const restrictions =
      String(s.restrictions || "") + " " + String(s.notes || "");
    const shoulder = /肩痛|肩伤|肩.*不适|避免过顶|禁.*过顶/.test(restrictions);
    const knee = /膝痛|膝伤|避免跳|禁.*跳/.test(restrictions);
    const back = /腰痛|腰伤|避免轴向|禁.*轴向/.test(restrictions);
    const priority = /上肢/.test(goals)
      ? "upper"
      : /速度|加速|冲刺/.test(goals)
        ? "speed"
        : /功率|爆发|弹跳/.test(goals)
          ? "power"
          : /下肢|最大力量/.test(goals)
            ? "lower"
            : sport === "football"
              ? "posterior"
              : sport === "volleyball"
                ? "landing"
                : role === "inside"
                  ? "contact"
                  : "deceleration";
    const focus =
      sport === "football"
        ? role === "keeper"
          ? "侧向扑救起动、上肢支撑、髋内收与落地"
          : "加速/高速暴露、后链、内收肌与小腿；按比赛分钟控制跑量"
        : sport === "volleyball"
          ? role === "libero"
            ? "低姿制动、侧向移动与肩部容量"
            : "助跑/拦网起跳、落地与小腿、肩部负荷；扣除技术课跳次"
          : role === "inside"
            ? "起跳与落地、接触下的下肢力量、上肢推拉"
            : "短加速、制动变向、单侧力量与上肢对抗";
    const warnings = [];
    if (s.skills !== "advanced")
      warnings.push("奥举/落地熟练度未确认：先用无需接杠的功率动作与基础跳");
    if (shoulder || knee || back)
      warnings.push("按已填限制降阶；疼痛动作不安排，当前不能替代康复评估");
    if (!s.testDate)
      warnings.push("体测日期缺失：已有1RM只作起始参考，用热身和当日RIR校准");
    return {
      sport,
      role,
      level,
      priority,
      focus,
      goals,
      deficits,
      shoulder,
      knee,
      back,
      warnings,
      ready: s.readiness || "normal",
      skills: s.skills || "basic",
    };
  }
  function allowed(id, s, c) {
    const e = ex(id),
      p = profile(s);
    if (
      !e ||
      !CURATED.includes(id) ||
      !c.available.includes(id) ||
      !e.equip.every((k) => c.equip.includes(k))
    )
      return false;
    if (
      (s.excludedExercises || []).includes(id) ||
      (s.exerciseHolds || []).includes(id)
    )
      return false;
    if (
      p.shoulder &&
      (OVERHEAD.includes(id) ||
        [
          "bench_press",
          "incline_bench",
          "db_bench",
          "weighted_pushup",
          "pushup",
          "db_deadbug_press",
          "mb_chest_pass",
          "mb_rotational_throw",
          "landmine_press",
        ].includes(id))
    )
      return false;
    if (
      p.knee &&
      (e.tags.includes("弹跳") ||
        ["jump_rope", "bounds", "weighted_step_up", "step_up", "rack_quarter_squat", "nordic_curl", "copenhagen", ...POWER.filter((k) => !["mb_chest_pass", "mb_rotational_throw"].includes(k))].includes(id) ||
        [
          "back_squat",
          "front_squat",
          "quarter_squat",
          "split_quarter_squat",
          "box_squat",
          "bulgarian_split_squat",
          "reverse_lunge",
          "walking_lunge",
          "split_squat",
          "goblet_squat",
          "barbell_squat_jump",
          "mid_thigh_jump",
        ].includes(id))
    )
      return false;
    if (
      p.back &&
      [
        "back_squat",
        "front_squat",
        "box_squat",
        "rack_quarter_squat",
        "deadlift",
        "rdl",
        "barbell_row",
        "quarter_squat",
        "split_quarter_squat",
        ...POWER.filter((k) => !k.startsWith("mb_")),
      ].includes(id)
    )
      return false;
    if (
      p.level === 0 &&
      [
        "depth_jump",
        "drop_jump",
        "rack_quarter_squat",
        "single_leg_hop",
        "quarter_squat",
        "split_quarter_squat",
        "barbell_squat_jump",
      ].includes(id)
    )
      return false;
    if (
      p.skills !== "advanced" &&
      [
        "depth_jump",
        "drop_jump",
        "rack_quarter_squat",
        "quarter_squat",
        "split_quarter_squat",
        "power_clean",
        "power_snatch",
        "hang_power_clean",
        "split_jerk",
        "push_press",
        "push_press_behind_neck",
      ].includes(id)
    )
      return false;
    return true;
  }
  function measured(s, id) {
    const reset=(s.exerciseResets||{})[id];
    if(reset&&(!s.testDate||s.testDate<reset.slice(0,10)))return null;
    return Object.hasOwn(TESTS, id) && n(s[TESTS[id]]) > 0 ? n(s[TESTS[id]]) : null;
  }
  function struct(sets, reps) {
    return {
      type: "traditional",
      sets,
      reps,
      plus: 0,
      segments: 1,
      intraRest: 0,
    };
  }
  function mode(st) {
    return st.type === "cluster" ? "cluster15" : st.sets + "x" + st.reps;
  }
  function unit(id) {
    return [
      "db_bench",
      "db_deadbug_press",
      "single_leg_rdl",
      "bulgarian_split_squat",
      "reverse_lunge",
      "walking_lunge",
      "split_squat",
      "db_row",
      "weighted_step_up",
      "seated_calf_raise",
      "standing_calf_raise",
      "db_snatch",
    ].includes(id)
      ? "kg/手"
      : id === "weighted_pushup"
        ? "kg外加"
        : id === "assisted_pullup" ? "kg减载" : ["pullup", "nordic_curl", "copenhagen", "pushup"].includes(id)
          ? "自重/外加kg"
          : "kg总重";
  }
  function prescriptionMode(row) {
    return row.policy?.fixedRir ? mode(row.struct) : row.kind === "aux"
      ? "aux|" + row.struct.sets + "|" + row.repMin + "-" + row.repMax
      : mode(row.struct);
  }
  function matchDistance(s, d, c) {
    const dates = String(s.matchDates || "")
      .split(/[\s,，;；]+/)
      .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x));
    if (c.competitionDate) dates.push(c.competitionDate);
    const scheduled = (s.schedule || []).filter((x) =>
      /比赛|match/i.test(x.content || ""),
    );
    scheduled.forEach((x) => {
      for (let k = -3; k <= 3; k++) {
        const t = plus(d, k);
        if (
          ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][
            new Date(t + "T12:00:00Z").getUTCDay()
          ] === x.day
        )
          dates.push(t);
      }
    });
    return dates.length
      ? Math.min(...dates.map((x) => Math.abs(diff(d, x))))
      : 99;
  }
  function mutable(day, row) {
    return (
      !["completed", "locked"].includes(day.status) &&
      !["completed", "locked"].includes(row.status) &&
      !day.locked &&
      !row.locked &&
      !row.actual
    );
  }
  function legacyFeedback(s, plan, di, ri, actual) {
    const day = plan.days[di],
      row = day && day.rows[ri];
    if (!row || !row.liftId || !mutable(day, row))
      throw Error("请选择未完成且未锁定的负重动作");
    const weight = n(actual.weight),
      reps = n(actual.reps),
      sets = n(actual.sets),
      rpe = n(actual.rpe);
    if (
      weight == null ||
      weight < 0 ||
      !Number.isInteger(reps) ||
      reps < 1 ||
      reps > 30 ||
      !Number.isInteger(sets) ||
      sets < 1 ||
      sets > 30 ||
      rpe < 1 ||
      rpe > 10 ||
      rpe == null
    )
      throw Error("实际重量、组数、次数与RPE不完整或超范围");
    if (actual.date && actual.date < day.dateStr)
      throw Error("完成日期不能早于关联训练日");
    const key = plan.id + "|" + day.dateStr + "|" + (row.id || ri);
    s.trainingHistory = s.trainingHistory || [];
    if (s.trainingHistory.some((h) => h.id === key))
      throw Error("该动作已反馈，请保留原完成记录");
    const min = row.repMin || row.struct.reps,
      max = row.repMax || row.struct.reps,
      target = row.targetRpe || 8;
    const power = row.kind === "power" || row.kind === "contrast";
    const full =
      sets >=
        (row.struct.type === "cluster"
          ? row.struct.segments
          : row.struct.sets) && reps >= min;
    let factor = 1,
      nextReps = reps,
      action = "维持重量";
    if (
      actual.pain ||
      actual.quality === false ||
      !full ||
      rpe >= target + 1 ||
      actual.sessionRpe >= 9 ||
      actual.intensity === "high"
    ) {
      factor = 0.95;
      nextReps = min;
      action = "降低约5%，复核恢复与技术";
    } else if (full && rpe <= target && reps >= max) {
      factor = 1.025;
      nextReps = min;
      action = "完成次数上限且保留储备，小幅加重";
    } else if (!power && full && rpe <= target) {
      nextReps = Math.min(max, reps + 1);
      action = "同重量增加1次，双重渐进";
    }
    const step = row.unit === "kg/手" ? 1 : 2.5;
    let nextWeight = round(weight * factor, step);
    if (factor > 1 && nextWeight === weight && weight > 0)
      nextWeight = weight + step;
    if (factor < 1 && nextWeight === weight && weight > 0)
      nextWeight = Math.max(0, weight - step);
    // RPE does not authorize increasing explosive loads without confirmed output quality.
    if (power && actual.quality !== true && factor > 1) {
      nextWeight = weight;
      action = "功率输出尚未确认，维持重量";
    }
    if (actual.pain) {
      s.exerciseHolds = Array.from(
        new Set((s.exerciseHolds || []).concat(row.liftId)),
      );
      nextWeight = 0;
      action = "疼痛：暂停该动作，后续待教练重新确认";
    }
    if (weight === 0 && factor > 1) {
      nextWeight = 0;
      action = "自重动作：先满足次数/RIR，再由教练确认升阶或外加负重";
    }
    const h = {
      id: key,
      exerciseId: row.liftId,
      mode: prescriptionMode(row),
      unit: row.unit || unit(row.liftId),
      date: actual.date || day.dateStr,
      time: new Date().toISOString(),
      weight,
      reps,
      sets,
      rpe,
      nextWeight,
      nextReps,
      action,
      sessionRpe: actual.sessionRpe || null,
      intensity: actual.intensity || "normal",
      quality: actual.quality === true,
      pain:!!actual.pain,
    };
    s.trainingHistory.push(h);
    row.actual = { ...actual, weight, reps, sets, rpe };
    row.status = "completed";
    let updated = 0;
    // Propagate only to chronologically later, identical prescriptions; never revise past work.
    plan.days.forEach((d) => {
      if (d.dateStr <= day.dateStr) return;
      d.rows.forEach((r) => {
        if (
          r.liftId !== row.liftId ||
          !r.struct ||
          prescriptionMode(r) !== h.mode ||
          r.unit !== h.unit ||
          !mutable(d, r)
        )
          return;
        const scale = r.deload && !row.deload ? 0.9 : 1;
        const wgt = round(nextWeight * scale, step);
        r.revisions = r.revisions || [];
        r.revisions.push({
          feedbackId: key,
          previousWeight: r.weight,
          time: h.time,
        });
        if (actual.pain) {
          r.status = "locked";
          r.note += "；反馈出现疼痛，暂停并待教练复核";
        }
        r.weight = wgt;
        r.source = "已完成反馈 " + day.dateStr;
        r.intensity = wgt + " " + h.unit + " · RPE " + r.targetRpe;
        if (r.kind === "aux" && !r.deload) {
          r.struct.reps = Math.min(r.repMax, Math.max(r.repMin, nextReps));
          r.dose = repDose(r);
        }
        updated++;
      });
    });
    return { ...h, updated };
  }
  const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const RESERVE_JUMPS = ["jump_rope", "pogo_jump", "bounds", "drop_jump"];
  const FAST_JUMPS = ["cm_jump", "broad_jump", "box_jump", "lateral_bound", "single_leg_hop", "depth_jump"];
  const JUMP_DOSE = { jump_rope: "20s", pogo_jump: "12", bounds: "6步", drop_jump: "4", lateral_bound: "4/侧", single_leg_hop: "4/侧" };
  const FOCUS = {
    squat: ["蹲力/下肢力量", /深蹲|下肢力量|股四|蹲力|膝主导/, ["reverse_lunge", "split_squat", "goblet_squat"]],
    posterior: ["后链/腘绳", /后链|腘绳|髋伸|臀弱/, ["nordic_curl", "leg_curl", "single_leg_rdl", "hip_thrust"]],
    unilateral: ["单腿/左右差", /单腿|单侧|左右差|不对称/, ["weighted_step_up", "single_leg_rdl", "reverse_lunge", "step_up"]],
    ankle: ["踝弹性/落地制动", /脚踝|踝|小腿|落地|制动|缓冲/, ["standing_calf_raise", "seated_calf_raise"]],
    adductor: ["内收肌", /内收|腹股沟/, ["copenhagen"]],
    push: ["上肢推力", /上肢推|推力|卧推|推弱|对抗/, ["weighted_pushup", "incline_bench", "landmine_press", "pushup"]],
    pull: ["上肢拉力/肩胛", /上肢拉|拉力|拉弱|引体|肩胛|上背/, ["db_row", "lat_pulldown", "face_pull"]],
    core: ["躯干稳定", /核心|抗旋|躯干/, ["pallof_press", "side_plank", "dead_bug"]],
  };
  const DRILLS = {
    elastic: ["下肢爆发", 1], push: ["上肢推", 2], core: ["核心", 3], pull: ["上肢拉", 4], lower: ["下肢力量", 6],
  };
  const weekday = (d) => WEEKDAYS[new Date(d + "T12:00:00Z").getUTCDay()];
  const rotation = (ids, seed) => ids.map((_, i) => ids[(i + seed) % ids.length]);
  const UNILATERAL = new Set(["weighted_step_up", "step_up", "reverse_lunge", "split_squat", "bulgarian_split_squat", "single_leg_rdl", "db_row"]);
  const pctLabel = (v) => Number(v.toFixed(1)) + "%";
  function weakness(s, sport, role) {
    const keys = Object.keys(FOCUS).filter((key) => FOCUS[key][1].test(s.goals || ""));
    if (Object.hasOwn(FOCUS, s.weakness)) {
      const i = keys.indexOf(s.weakness);
      if (i >= 0) keys.splice(i, 1);
      keys.unshift(s.weakness);
    }
    if (n(s.pullup) !== null && n(s.pullup) < 5 && !keys.includes("pull")) keys.push("pull");
    const inferred = sport === "football" ? ["posterior", "adductor"] : sport === "volleyball" ? ["ankle", "pull"] : role === "inside" ? ["squat", "push"] : ["unilateral", "ankle"];
    return [...new Set([...keys, ...inferred])];
  }
  function scheduleFor(s, c) {
    if ((s.schedule || []).length) return s.schedule;
    return c.reference && profile(s).sport === "basketball"
      ? ["周一", "周三", "周五"].map((day) => ({ day, content: "篮球专项（参考排布，待教练确认）" }))
      : [];
  }
  function scheduleWeek(s, c, base) {
    const types = c.sessionDays === 5 ? ["elastic", "push", "core", "pull", "lower"]
      : c.sessionDays === 4 ? ["elastic", "push", "pull", "lower"] : ["push", "pull", "lower"];
    const dates = Array.from({ length: 6 }, (_, i) => plus(base, i)); // Sunday is recovery.
    const days = dates.map((d) => ({
      date: d, match: matchDistance(s, d, c),
      special: s.schedule.filter((x) => x.day === weekday(d) && !/休息|不可训练/.test(x.content || "")),
      off: d < c.startDate || s.schedule.some((x) => x.day === weekday(d) && /休息|不可训练/.test(x.content || "")),
    }));
    let best = [], bestScore = -Infinity;
    function search(i, start, chosen, score) {
      if (i === types.length) {
        if (score > bestScore) { bestScore = score; best = chosen; }
        return;
      }
      const type = types[i], preferred = DRILLS[type][1] - 1;
      search(i + 1, start, chosen, score);
      for (let j = start; j < days.length; j++) {
        const d = days[j];
        if (d.off || d.match === 0) continue;
        const isLower = type === "lower", paired = type === "elastic" || type === "core";
        const lastElastic = chosen.find((x) => x.type === "elastic");
        if (isLower && lastElastic && diff(d.date, lastElastic.date) < 2) continue;
        const special = d.special.length > 0, high = d.special.some((x) => /高|大/.test(x.level || ""));
        const slotScore = 100 + (paired ? 0 : 10) - 4 * Math.abs(j - preferred)
          + (special ? (paired ? 7 : -7) : 0) - (high && type !== "core" ? 4 : 0)
          - (d.match < 3 && type !== "core" ? (isLower ? 8 : 5) : 0);
        search(i + 1, j + 1, [...chosen, { ...d, type }], score + slotScore);
      }
    }
    search(0, 0, [], 0);
    return best;
  }
  function period(phase, w, len, c, week) {
    const mode = c.deload.mode;
    if (phase === "gpp" && len === 12) {
      const label = w <= 2 ? "引导期" : w <= 6 ? "累积期" : w <= 9 ? "强度期" : w <= 11 ? "转化/维持" : "调整";
      return { label, drop: mode === "none" ? 0 : mode === "auto" ? (week % 4 === 0 ? c.deload.drop / 100 : 0) : w === 6 ? .20 : w === 12 ? .50 : 0, longReserve: true };
    }
    const drop = mode === "none" ? 0 : (mode === "auto" ? week % 4 === 0 : len >= 3 && w === len) ? c.deload.drop / 100 : 0;
    return { label: drop ? "减量" : phase === "power" ? (w <= Math.ceil(len / 2) ? "5×5 力量速度" : "3×3 力量速度") : w === 1 ? "开把" : "推进", drop };
  }
  const progress = (key, start, cap, extra = {}) => ({ key, start, index: 0, cap, ...extra });
  const rir = (key, fixedRir = true) => ({ key, fixedRir });
  function squatPolicy(phase, w, len, block, base = false) {
    if (phase === "gpp") {
      if (block.longReserve && w >= 7 && w <= 9) return [5, 3, progress("reserve-intensity", 80, 87.5, { byExposure: true })];
      if (block.longReserve && w >= 10) return [3, 3, progress("reserve-maintain", 85, 85)];
      return [5, 10, progress("reserve-volume", 62.5, 75, { byExposure: true })];
    }
    if (phase === "power") {
      const pivot = Math.ceil(len / 2);
      if (w > pivot) return [3, 3, progress("force-speed-heavy", 85, 92.5, { byExposure: true })];
      return [5, 5, progress("force-speed-volume", 77.5, 85, { byExposure: true })];
    }
    return base ? [5, 5, rir("speed-box")] : [3, 3, rir("conversion-squat")];
  }
  function compareHistory(s, row, context) {
    return (s.trainingHistory || []).filter((h) => h.exerciseId === row.liftId && h.mode === prescriptionMode(row) && h.unit === row.unit
      && h.phase === context.phase && h.policyKey === row.policy.key && h.date < context.date
      && !h.deload && !h.pain && (!(s.exerciseResets || {})[row.liftId] || h.time > s.exerciseResets[row.liftId]))
      .sort((a, b) => b.date.localeCompare(a.date) || String(b.time).localeCompare(String(a.time)))[0];
  }
  function loadFor(s, row, context) {
    const q = row.policy, test = measured(s, row.liftId), h = compareHistory(s, row, context);
    const step = row.unit === "kg/手" ? 1 : 2.5;
    // Round the absolute 1RM target, never force a plate jump larger than the prescribed percentage.
    const kg = (p) => test && p != null ? round(test * p / 100, step) || null : null;
    const nominal = q.start == null ? null : Math.min(q.cap, q.start + (q.index || 0) * 2.5);
    const workingPct = q.start == null ? null : h && h.nextPct != null
      ? Math.min(q.gate ? q.cap : nominal, h.nextPct)
      : nominal === q.start ? q.start : null;
    let weight = h && h.nextPct == null ? h.nextWeight : kg(workingPct);
    if (context.drop && weight != null && row.unit !== "kg减载") weight = round(weight * .9, step) || null;
    const rirGoal = q.fixedRir ? "首组留1–2次（RIR 1–2），后组不力竭" : row.kind === "power" ? "轻起步，按本动作速度定重" : "逐级试重，保留约2次余量";
    const quality = q.gate ? "；只在功率损失≤5%时加重" : row.kind === "power" ? "；最大加速，输出或技术变差即停" : "";
    const target = nominal == null ? "" : (q.gate ? "开把 " : "计划 " ) + pctLabel(nominal) + " 本动作1RM · ";
    const output = weight != null ? "执行参考 " + weight + " " + row.unit
      : q.start != null ? (test ? "待上一课反馈，未授权加重" : "缺本动作1RM，教练试重，不跨动作折算") : rirGoal;
    const source = h ? "同动作同阶段/处方反馈 " + h.date : weight != null ? "本动作实测1RM " + test + " kg" : "教练热身校准";
    return { weight, source, plannedPct: nominal, workingPct, rm: test, intensity: target + output + quality,
      targetRpe: context.drop ? 6 : row.kind === "power" ? (row.struct.type === "cluster" ? 8 : 7) : 8,
      loadCue: (q.fixedRir && weight != null ? "；" + rirGoal : "") + (context.drop ? "；减量课 RPE≤6–7，不推进" : "") };
  }
  function repDose(row) {
    const st = row.struct;
    if (st.type === "cluster") return "1×15（15个单次）";
    const reps = row.repMax > row.repMin ? row.repMin + "–" + row.repMax : st.reps;
    return st.sets + "×" + reps + (row.perSide ? "/侧" : "");
  }
  function applyLoad(s, row, context) {
    Object.assign(row, loadFor(s, row, context));
    if (row.repMax > row.repMin && row.weight != null && !context.drop) {
      const h = compareHistory(s, row, context);
      if (h && h.nextReps != null) row.intensity += " · 目标每组" + Math.max(row.repMin, Math.min(row.repMax, h.nextReps)) + "次";
    }
    row.dose = repDose(row);
    row.note = row.baseNote + row.loadCue;
    row.rest = row.struct.type === "cluster" ? "单次间15–30s起，按输出与技术延长" : row.kind === "aux" ? "≥2 min" : "≥5 min";
    return row;
  }
  function lift(s, id, group, kind, sets, reps, policy, context, opts = {}) {
    const e = ex(id), perSide = !!opts.perSide;
    const st = struct(Math.max(1, Math.round(sets * (1 - context.drop))), reps);
    const baseNote = e.cues + (opts.note ? "；" + opts.note : "");
    const row = { id: context.date + "-" + id, exerciseId: id, liftId: id, name: e.name, kind, g: group, group,
      struct: st, repMin: reps, repMax: opts.max || reps, unit: unit(id), perSide, baseNote, policy,
      traditional: { struct: { ...st }, policy }, deload: !!context.drop,
      olySwitch: kind === "power" && DUAL.includes(id) && !context.drop && profile(s).skills === "advanced",
      modeSource: "default", status: "planned", alt: opts.alt || { down: [], up: [] } };
    return applyLoad(s, row, context);
  }
  function simple(id, kind, group, dose, intensity, rest, note) {
    return { exerciseId: id, name: ex(id).name, kind, group, g: group, dose, intensity, rest, note: note || ex(id).cues, status: "planned" };
  }
  function buildDay(s, c, p, slot, phase, w, len, week, block, stableSquat, exposures) {
    const { type, date, match, special } = slot;
    const heavySpecial = special.some((x) => /高|大/.test(x.level || ""));
    const jumpLoad = n(s.jumpContacts) || 0;
    const drop = Math.max(block.drop, match <= 2 ? (match === 1 ? .50 : .30) : 0,
      p.ready !== "normal" || (heavySpecial && type !== "core") ? .30 : 0,
      type === "elastic" && (jumpLoad >= 160 || c.specHours >= 14) ? .30 : 0,
      p.level === 0 && (type === "lower" || type === "elastic") ? .25 : 0);
    const context = { phase, week: w, date, drop };
    const rows = [], warnings = [];
    const available = (ids) => ids.filter((id) => !rows.some((r) => r.exerciseId === id) && allowed(id, s, c));
    const add = (ids, group, kind, sets, reps, policy, opts) => {
      const choices = available(ids);
      if (!choices.length) return null;
      const id = choices[0];
      let policyForLift = id !== ids[0] && policy.start != null && !["back_squat", "box_squat", "power_clean"].includes(id)
        ? rir(policy.key + "-alternative", false) : policy;
      if (kind === "power" && phase !== "gpp" && !["mb_chest_pass", "mb_rotational_throw"].includes(id)) policyForLift = { ...policyForLift, gate: true };
      if (policyForLift.byExposure) {
        const key = [phase, id, policyForLift.key].join("|");
        const index = exposures.get(key) || 0;
        policyForLift = { ...policyForLift, index: drop ? Math.max(0, index - 1) : index };
        if (!drop) exposures.set(key, index + 1);
      }
      const r = lift(s, id, group, kind, sets, reps, policyForLift, context, { perSide: UNILATERAL.has(id), ...opts, alt: { down: choices.slice(1).map((k) => ex(k).name), up: [] } });
      rows.push(r);
      return r;
    };
    const core = (ids, group, dose) => {
      const id = available(ids)[0];
      if (id) rows.push(simple(id, "core", group, dose, "保持稳定，不力竭", "≥2 min"));
    };
    const dip = Math.max(1, Math.round(3 * (1 - drop)));
    const supplement = (keys, fallback, sets = 3) => {
      for (const k of keys) {
        const pool = FOCUS[k][2];
        const choices = rotation(pool, (week - 1) % pool.length);
        const chosen = available(choices)[0];
        if (!chosen) continue;
        const group = "弱项补强 · " + FOCUS[k][0];
        if (chosen === "copenhagen") core([chosen], group, dip + "×20–30s/侧");
        else add(choices, group, "aux", sets, 8, rir("weak-" + k, false), { max: 10 });
        return;
      }
      if (fallback) add(rotation(fallback, (week - 1) % fallback.length), "辅助", "aux", sets, 8, rir("accessory", false), { max: 10 });
    };
    const plyo = () => {
      const pairs = [["jump_rope", "pogo_jump"], ["drop_jump", "bounds"], ["pogo_jump", "bounds"], ["drop_jump", "jump_rope"]];
      const preferred = pairs[(week - 1 + (type === "elastic" ? 0 : 2)) % pairs.length];
      const base = phase === "gpp" ? [...preferred, ...RESERVE_JUMPS.filter((id) => !preferred.includes(id))] : [...FAST_JUMPS, ...RESERVE_JUMPS];
      let jumpIds = base;
      if (drop >= .30 || jumpLoad >= 160 || match <= 2) jumpIds = base.filter((id) => ["pogo_jump", "jump_rope", "cm_jump", "box_jump"].includes(id));
      // Rotate weekly; offset the lower-power day so the two lower days need not share a jump pair.
      const requested = phase === "gpp" ? 2 : 3;
      const ids = available(phase === "gpp" ? jumpIds : rotation(jumpIds, (week - 1 + (type === "elastic" ? 0 : 2)) % jumpIds.length)).slice(0, requested);
      const count = Math.max(1, Math.round(4 * (1 - Math.max(drop, block.longReserve && w === 1 && type === "elastic" ? .25 : 0))));
      if (ids.length < requested) warnings.push("增强式动作不足，未越过周期动作池或禁忌补齐");
      ids.forEach((id) => rows.push(simple(id, "plyometric", "增强式跳跃", count + "×" + (JUMP_DOSE[id] || "4"), "快起跳、稳落地", "2–3 min", ex(id).cues + "；输出或落地变差即停")));
    };
    const lowerKeys = p.deficits.filter((k) => ["posterior", "unilateral", "ankle", "adductor", "squat"].includes(k));
    const upperPush = p.deficits.filter((k) => k === "push");
    const upperPull = p.deficits.filter((k) => k === "pull");
    let title = DRILLS[type][0];
    if (type === "lower") {
      plyo();
      const clean = () => add(["power_clean", "hang_power_clean", "mid_thigh_pull", "kb_swing"], "高翻 / 功率主项", "power", 3, 3,
        progress("clean-traditional", phase === "gpp" ? 80 : 75, phase === "gpp" ? 85 : 90, { gate: phase !== "gpp", byExposure: phase === "gpp" }), { note: "爆发动作前置，后接力量主项" });
      const addSquat = (ids, base) => {
        const [sets, reps, load] = squatPolicy(phase, w, len, block, base);
        return add(ids, "下肢力量主项", "strength", sets, reps, load);
      };
      const hinge = (sets = 4) => add(["rdl", "single_leg_rdl", "hip_thrust", "kb_deadlift"], "后链辅助", "aux", sets, 8, rir("hinge"));
      const unilateral = (ids, sets = 4, reps = 8, max = reps) => add(ids, "单腿辅助", "aux", sets, reps, rir("single-leg"), { max, perSide: true });
      if (phase === "speed" || phase === "conversion") {
        const pullIds = ["power_snatch", "high_pull", "mid_thigh_pull", "clean_pull", "hang_power_clean", "split_jerk", "mid_thigh_jump"];
        const choice = { snatch: "power_snatch", pull: "mid_thigh_pull", jerk: "split_jerk" }[s.olyFocus];
        const pool = choice && w % 2 === 1 ? [choice, ...pullIds.filter((k) => k !== choice)] : rotation(pullIds, (w - 1) % pullIds.length);
        add(pool, "举重衍生主项", "power", 3, 5, rir("derivative", false), { note: "按本动作速度和技术选负荷，不借用高翻1RM" });
      }
      clean();
      if (phase === "gpp") {
        addSquat(["back_squat", "box_squat", "goblet_squat"], true);
        if (!(drop >= .50)) add(["front_squat", "goblet_squat"], "次主项", "strength", block.longReserve && w >= 7 ? 3 : 5,
          block.longReserve && w >= 7 ? 3 : 5, rir("front-squat"));
        unilateral(["bulgarian_split_squat", "reverse_lunge", "split_squat"]);
        hinge();
      } else if (phase === "power") {
        addSquat([stableSquat, stableSquat === "back_squat" ? "box_squat" : "back_squat", "goblet_squat"], true);
        add(["rack_quarter_squat", "quarter_squat", "front_squat"], "次主项", "strength", 5, 5, rir("rack-quarter"));
        unilateral(["weighted_step_up", "step_up", "reverse_lunge"], 4, 6, 8);
        hinge();
      } else if (phase === "speed") {
        add(["quarter_squat", "rack_quarter_squat", "goblet_squat"], "下肢力量主项", "strength", 4, 8, rir("speed-quarter"));
        addSquat(["box_squat", "back_squat", "goblet_squat"], true);
        unilateral(["bulgarian_split_squat", "reverse_lunge", "split_squat"]);
        hinge();
      } else {
        addSquat(["box_squat", "back_squat", "goblet_squat"]);
        if (drop < .5) unilateral(["weighted_step_up", "bulgarian_split_squat", "step_up"], 3, 6, 8);
        hinge(phase === "conversion" ? 2 : 4);
      }
      if (!drop && p.level > 0) supplement(lowerKeys);
    } else if (type === "elastic") {
      title += (week % 2 === 1 ? " · A 踝弹性/快起跳" : " · B 反应/落地") ;
      plyo();
      if (drop < .5) {
        const derivativeWeek = phase !== "gpp" || (week % 2 === 0 && !drop && p.skills === "advanced");
        if (derivativeWeek) {
          const pool = rotation(["mid_thigh_pull", "high_pull", "clean_pull", "mid_thigh_jump", "kb_swing"], (w - 1) % 5);
          add(pool, "下肢爆发主项", "power", 3, 5, rir("elastic-derivative", false), { note: "与跳跃错开疲劳，按本动作输出定重" });
        }
        add(["weighted_step_up", "step_up", "reverse_lunge"], "单腿辅助", "aux", 3, 6, rir("step-up", false), { perSide: true });
        if (!drop && (phase !== "gpp" || !derivativeWeek)) supplement(lowerKeys, ["reverse_lunge", "single_leg_rdl", "standing_calf_raise"]);
      }
      const hasSport = s.schedule.some((x) => !/休息|不可训练/.test(x.content || ""));
      if (c.cond.perWeek && !hasSport && !drop && match >= 3) {
        const opts = c.cond.venue === "indoor" ? ["air_bike", "rowing"] : c.cond.venue === "track" ? ["interval_run"] : ["interval_run", "air_bike", "rowing"];
        const id = available(opts)[0];
        const focus = c.cond.focus === "auto" ? (phase === "gpp" ? "aerobic" : "speed") : c.cond.focus;
        const dose = focus === "aerobic" ? "6×60s / 60s轻松" : focus === "lactate" ? "4×15s / 90s轻松" : id === "interval_run" ? "4×20m" : "4×6s";
        if (id && !p.knee && !p.back) rows.push(simple(id, "conditioning", "专项体能（下肢爆发课内）", dose, focus === "aerobic" ? "RPE 5–6" : "高质量，不追疲劳", focus === "speed" ? "2–3 min" : "见组次"));
      }
    } else if (type === "push") {
      const explosive = week % 2 === 0;
      title += explosive ? " · B 爆发力" : " · A 绝对力量";
      if (explosive) {
        const ids = ["push_press_behind_neck", "push_press", "mb_chest_pass"];
        add(ids, "上肢速度主项", "power", 3, 3, progress("push-power", phase === "gpp" ? 35 : 45, phase === "gpp" ? 45 : 70, { gate: phase !== "gpp", byExposure: phase === "gpp" }));
        add(["ohp", "landmine_press", "db_bench", "bench_press"], "上肢推主项", "strength", 5, 5, rir("vertical-press"));
        if (!drop) add(["landmine_press", "weighted_pushup", "db_bench"], "上肢推辅助", "aux", 4, 6, rir("push-assistance", false), { max: 8 });
      } else {
        add(["bench_press", "db_bench", "pushup"], "上肢推主项", "strength", 5, 5, progress("bench", 75, 85, { byExposure: true }));
        add(["ohp", "landmine_press"], "上肢推次主项", "strength", 5, 5, rir("vertical-press"));
        if (!drop) add(["incline_bench", "weighted_pushup"], "上肢推辅助", "aux", 4, 8, rir("push-volume"));
      }
      if (!drop) supplement(upperPush, ["landmine_press", "weighted_pushup"]);
      core(["side_plank", "dead_bug"], "核心收尾", dip + "×20–30s/侧");
    } else if (type === "pull") {
      const count = n(s.pullup);
      if (count != null && count < 5) add(["assisted_pullup", "lat_pulldown", "db_row"], "垂直拉主项", "strength", 4, 8, rir("pull-assisted"));
      else add(["pullup", "lat_pulldown"], "垂直拉主项", "strength", 4, 5, rir("pull"), { note: count >= 8 ? "可由轻到重做递增金字塔，顶组RIR1–2；反馈填写一致的工作重量" : "先用自重完成；不足时改减载或下拉" });
      add(["barbell_row", "db_row"], "水平拉主项", "strength", 4, 6, rir("row"));
      if (!drop) supplement(upperPull, ["face_pull", "db_row"]);
    } else {
      const ids = rotation(p.deficits.includes("core") ? ["pallof_press", "dead_bug", "side_plank"] : ["dead_bug", "side_plank", "pallof_press"], (week - 1) % 3);
      ids.slice(0, drop ? 2 : 3).forEach((id) => core([id], "核心 · 专项后", dip + "×" + (id === "side_plank" ? "20–30s/侧" : "6–8/侧")));
    }
    const met = c.cond.metcon === "each" ? ["push", "pull", "lower"].includes(type) : c.cond.metcon === "once" && type === "lower";
    if (met && !drop && rows.length && phase !== "conversion") {
      const pool = type === "push" ? ["pushup", "mb_chest_pass", "landmine_press"] : type === "pull" ? ["face_pull", "db_row", "lat_pulldown"] : ["kb_swing", "step_up", "jump_rope"];
      const ids = pool.filter((id) => allowed(id, s, c)).slice(0, 2);
      if (ids.length === 2) rows.push({ name: "Met · " + ids.map((id) => ex(id).name).join(" / "), exerciseIds: ids,
        kind: "metcon", group: "同区域低技术收尾", dose: "2轮 × 每站20s · 转换" + (c.cond.discrete ? "60" : "40") + "s", intensity: "RPE 6，不练至力竭", rest: "轮间≥2 min", note: "可取消；不与高强度专项叠加", status: "planned" });
    }
    if (!rows.length) warnings.push("动作池或限制不足，保留排课位置待教练安排，不混入其他区域动作");
    rows.forEach((r, i) => { if (!r.id) r.id = date + "-slot" + i; });
    return { dateStr: date, weekday: weekday(date), phaseKey: phase, phaseName: PHASES[phase].name, week, weekInPhase: w,
      blockName: block.label, title, status: "planned", sessionType: type, deload: !!drop, drop, rows, context,
      specialty: special.map((x) => x.content + (x.minutes ? " " + x.minutes + "min" : "")).join("；"),
      rationale: (special.length && type === "core" ? "专项训练后；" : "") + "先热身，再执行主项；辅项按薄弱部位补强。" + (drop ? " 本课减量约" + Math.round(drop * 100) + "%（按组数取整），不推进负荷。" : "") + (c.specScheduleText ? " 专项备注：" + c.specScheduleText : ""), warnings };
  }
  function generate(athlete, config) {
    const c = { ...config, cond: { perWeek: 0, metcon: "none", ...config.cond }, deload: { mode: "phase", drop: 40, ...config.deload } };
    const s = { ...athlete, schedule: scheduleFor(athlete, c) }, p = profile(s), days = [], calendar = [], warnings = [...p.warnings], exposures = new Map();
    if (c.reference && !(athlete.schedule || []).length && s.schedule.length) warnings.push("周一/三/五专项为参考表模板，并非已确认赛程；可在运动员档案填写实际安排。");
    if (c.cond.perWeek && (c.sessionDays === 3 || s.schedule.some((x) => !/休息|不可训练/.test(x.content || "")))) warnings.push("已有专项安排或只排3课：优先保留分课结构，不额外叠加专项体能间歇。");
    if (s.contrastMode && s.contrastMode !== "none") warnings.push("分课计划不自动插入PAPE/法式对比组；储备期遵守限定增强式动作池。");
    const monday = plus(c.startDate, -((new Date(c.startDate + "T12:00:00Z").getUTCDay() + 6) % 7));
    const stableSquat = s.squatVariant === "box" && allowed("box_squat", s, c) ? "box_squat" : "back_squat";
    let week = 0;
    for (const phase of PHASE_ORDER) {
      const len = c.phaseWeeks[phase] || 0;
      for (let w = 1; w <= len; w++) {
        const base = plus(monday, week++ * 7), block = period(phase, w, len, c, week);
        const thisWeek = scheduleWeek(s, c, base).map((slot) => buildDay(s, c, p, slot, phase, w, len, week, block, stableSquat, exposures));
        thisWeek.forEach((d) => d.warnings.forEach((msg) => warnings.push(d.dateStr + " " + msg)));
        if (thisWeek.length < c.sessionDays) warnings.push("第" + week + "周仅排" + thisWeek.length + "课：起始日、休息日或比赛冲突");
        days.push(...thisWeek);
        calendar.push({ week, phaseKey: phase, phaseName: PHASES[phase].name, blockName: block.label, days: Array.from({ length: 7 }, (_, i) => {
          const date = plus(base, i), day = thisWeek.find((d) => d.dateStr === date), wk = weekday(date);
          const special = s.schedule.filter((x) => x.day === wk && !/休息|不可训练/.test(x.content || "")).map((x) => x.content).join("；");
          const label = date < c.startDate ? "计划未开始" : matchDistance(s, date, c) === 0 ? "比赛" : day ? [special, day.title].filter(Boolean).join("＋") : special ? special + (c.reference && phase === "gpp" && w === 12 ? "（建议减量）" : "") : "完全休息";
          return { date, weekday: wk, label };
        }) });
      }
    }
    return { engineVersion: VERSION, profile: p, warnings: [...new Set(warnings)], days, calendar };
  }
  function setRowMode(s, day, row, preset, origin, clusterStartWeek) {
    const base = row.traditional;
    if (preset === "cluster15") {
      const start = ["gpp", "power"].includes(day.phaseKey) ? 80 : 75;
      row.struct = { ...struct(1, 1), type: "cluster", segments: 15, intraRest: 20, preset };
      row.repMin = row.repMax = 1;
      const gate = day.phaseKey !== "gpp";
      row.policy = progress("cluster", start, 90, { gate, index: gate ? 0 : Math.max(0, day.weekInPhase - clusterStartWeek) });
      row.clusterStartWeek = clusterStartWeek;
    } else {
      row.struct = preset === "default" ? { ...base.struct } : { ...struct(3, preset === "trad5" ? 5 : 3), preset };
      row.repMin = row.repMax = row.struct.reps;
      row.policy = base.policy;
      delete row.clusterStartWeek;
    }
    row.modeSource = origin;
    delete row.hrCue;
    applyLoad(s, row, day.context);
  }
  function startSession(s, plan, di) {
    const day = plan.days[di];
    if (plan.engineVersion !== VERSION || !day || day.started || ["locked", "completed"].includes(day.status) || day.locked) return false;
    for (const r of day.rows) {
      if (r.modeSource === "preview" && mutable(day, r)) setRowMode(s, day, r, "default", "default");
    }
    day.started = true;
    return true;
  }
  function chooseMode(s, plan, di, ri, preset) {
    const day = plan.days[di], row = day?.rows[ri];
    if (plan.engineVersion !== VERSION || !row?.olySwitch || !DUAL.includes(row.liftId) || !mutable(day, row)
      || !["cluster15", "trad3", "trad5"].includes(preset) || (s.exerciseHolds || []).includes(row.liftId)) return 0;
    const oldAnchor = row.clusterStartWeek;
    startSession(s, plan, di);
    const anchor = oldAnchor ?? day.weekInPhase;
    setRowMode(s, day, row, preset, "coach", anchor);
    let changed = 1;
    for (const future of plan.days) {
      if (future.dateStr <= day.dateStr || future.started) continue;
      for (const r of future.rows) {
        if (r.liftId !== row.liftId || !r.olySwitch || !mutable(future, r)) continue;
        if (preset !== "cluster15" && r.modeSource !== "preview") continue;
        if (preset === "cluster15") setRowMode(s, future, r, preset, "preview", future.phaseKey === day.phaseKey ? anchor : 1);
        else setRowMode(s, future, r, "default", "default");
        changed++;
      }
    }
    return changed;
  }
  function editTraditional(s, day, row, sets, reps) {
    if (!row.policy || row.olySwitch || !mutable(day, row) || !Number.isInteger(sets) || !Number.isInteger(reps) || sets < 1 || sets > 8 || reps < 1 || reps > 20) return false;
    if (sets === row.struct.sets && reps === row.struct.reps) return false;
    row.struct = struct(sets, reps);
    row.repMin = reps;
    row.repMax = reps;
    row.policy = rir("coach-" + sets + "x" + reps);
    row.baseNote = ex(row.liftId).cues + "；教练手动改组次，按RIR重新定重";
    row.traditional = { struct: { ...row.struct }, policy: row.policy };
    applyLoad(s, row, day.context);
    return true;
  }
  function feedback(s, plan, di, ri, actual) {
    if (plan.engineVersion !== VERSION) return legacyFeedback(s, plan, di, ri, actual);
    const day = plan.days[di], row = day?.rows[ri];
    if (!row?.liftId || !mutable(day, row) || row.modeSource === "preview" || (s.exerciseHolds || []).includes(row.liftId)) throw Error("请选择已经确认组次、未完成且未暂停的负重动作");
    const weight = n(actual.weight), sets = n(actual.sets), reps = n(actual.reps), rpe = n(actual.rpe), firstRir = n(actual.firstRir);
    if (weight == null || weight < 0 || !Number.isInteger(sets) || sets < 1 || sets > 30 || !Number.isInteger(reps) || reps < 1 || reps > 30 || rpe == null || rpe < 1 || rpe > 10 || (firstRir != null && (firstRir < 0 || firstRir > 10))) throw Error("请填写有效的实际重量、组数、次数、RPE与首组RIR（选填）");
    const isCluster = row.struct.type === "cluster", power = row.kind === "power", q = row.policy;
    if (isCluster && (reps !== 1 || sets > 15)) throw Error("群聚组按已完成的1–15个单次记录，每次为1次");
    const feedbackDate = actual.date || day.dateStr;
    if (feedbackDate < day.dateStr) throw Error("完成日期不能早于关联训练日");
    const best = n(actual.bestPower), output = n(actual.outputPower);
    if ((best != null || output != null) && (!power || best == null || output == null || best <= 0 || output <= 0 || output > best)) throw Error("请同时填写同动作可比的最高功率及本课最低有效功率，后者不能超过前者");
    const powerLoss = best != null ? 100 * (best - output) / best : null;
    const id = plan.id + "|" + day.dateStr + "|" + row.id;
    if ((s.trainingHistory || []).some((h) => h.id === id)) throw Error("该动作已反馈，请保留原完成记录");
    const full = sets >= (isCluster ? 15 : row.struct.sets) && reps >= row.repMin;
    const impaired = !full || actual.quality === false || rpe >= row.targetRpe + 1 || firstRir === 0 || actual.sessionRpe >= 9 || actual.intensity === "high" || (q.gate && powerLoss != null && powerLoss > 5 + 1e-9);
    const step = row.unit === "kg/手" ? 1 : 2.5, rm = measured(s, row.liftId);
    const actualPct = q.start != null && rm ? (row.workingPct != null && weight === row.weight ? row.workingPct : weight / rm * 100) : null;
    let nextWeight = weight, nextReps = reps, nextPct = actualPct, action = "维持重量，继续验证动作与余量";
    if (actual.pain) {
      s.exerciseHolds = [...new Set([...(s.exerciseHolds || []), row.liftId])];
      nextWeight = 0;
      nextPct = null;
      action = "疼痛：暂停该动作，待教练确认恢复";
    } else if (row.deload) {
      action = "减量课不推进，也不以减量重量重置正常课进阶";
    } else if (impaired) {
      nextWeight = row.unit === "kg减载" ? weight + step : Math.max(0, Math.min(weight - step, round(weight * .95, step)));
      if (actualPct != null) nextPct = Math.max(0, nextWeight / rm * 100);
      nextReps = row.repMin;
      action = "未达质量、功率或完成标准：降负荷，复核技术与恢复";
    } else if (power && (actual.quality !== true || (q.gate && powerLoss == null))) {
      action = q.gate ? "待确认输出质量与功率损失≤5%，维持重量" : "功率与技术未确认，维持重量";
    } else if (rpe <= row.targetRpe && full) {
      if (reps < row.repMax && !isCluster) {
        nextReps = Math.min(row.repMax, reps + 1);
        action = "保持重量，每组多做1次，达上限再加重";
      } else if (q.start != null && actualPct != null && weight > 0) {
        nextPct = Math.min(q.cap, actualPct + 2.5);
        nextWeight = round(rm * nextPct / 100, step);
        nextReps = row.repMin;
        action = nextPct > actualPct ? "合格：下次目标加2.5个1RM百分点（不超过计划上限）" : "已达到本组次负荷上限，保持或切换下一处方";
      } else if (q.start != null) {
        action = "缺本动作有效1RM，先维持；由教练重新校准百分比";
      } else if (weight > 0 && (!q.fixedRir || firstRir == null || firstRir >= 2)) {
        nextWeight = row.unit === "kg减载" ? Math.max(0, weight - step) : Math.max(weight + step, round(weight * 1.025, step));
        nextReps = row.repMin;
        action = row.unit === "kg减载" ? "完成且保留余量，下次减小辅助" : "完成次数且保留余量，按器械最小增量递进";
      }
    }
    startSession(s, plan, di);
    const h = { id, exerciseId: row.liftId, mode: prescriptionMode(row), unit: row.unit, date: feedbackDate,
      time: new Date().toISOString(), phase: day.phaseKey, policyKey: q.key, deload: row.deload, weight, sets, reps, rpe,
      firstRir, powerLoss, nextWeight, nextPct, nextReps, action, quality: actual.quality === true, pain: !!actual.pain };
    (s.trainingHistory ||= []).push(h);
    row.actual = { ...actual, weight, sets, reps, rpe, firstRir, bestPower: best, outputPower: output, powerLoss };
    row.status = "completed";
    let updated = 0;
    for (const d of plan.days) if (d.dateStr > feedbackDate) for (const r of d.rows) {
      if (r.liftId !== row.liftId || !mutable(d, r)) continue;
      if (actual.pain) {
        r.status = "locked";
        r.note += "；疼痛反馈，暂停并待教练确认";
        updated++;
      } else if (!row.deload && d.phaseKey === h.phase && r.policy.key === h.policyKey && prescriptionMode(r) === h.mode && r.unit === h.unit) {
        applyLoad(s, r, d.context);
        (r.revisions ||= []).push({ feedbackId: id, time: h.time });
        updated++;
      }
    }
    return { ...h, updated };
  }
  return { VERSION, DUAL, CURATED, INTRODUCED, POWER, TESTS, PHASE, FOCUS, RULES, profile, allowed, measured,
    generate, feedback, chooseMode, startSession, editTraditional, repDose, prescriptionMode, mutable, mode, unit, plus, diff };
})();
