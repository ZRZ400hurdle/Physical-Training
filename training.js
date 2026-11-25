/* Pure training policy. Evidence identifiers refer to docs/research/. No DOM or storage. */
"use strict";
const TrainingEngine = (function () {
  const VERSION = 3;
  const DUAL = [
    "mid_thigh_pull",
    "power_clean",
    "push_press_behind_neck",
    "power_snatch",
  ];
  const CURATED =
    "back_squat deadlift bench_press incline_bench db_bench db_deadbug_press weighted_pushup ohp push_press_behind_neck split_jerk landmine_press front_squat rdl single_leg_rdl bulgarian_split_squat reverse_lunge walking_lunge quarter_squat split_quarter_squat box_squat power_clean power_snatch mid_thigh_pull mid_thigh_jump barbell_squat_jump kb_swing db_snatch depth_jump drop_jump drop_landing bounds single_leg_hop pogo_jump straight_knee_jump box_jump squat_jump broad_jump cm_jump pullup lat_pulldown db_row barbell_row nordic_curl leg_curl standing_calf_raise seated_calf_raise copenhagen face_pull hip_thrust goblet_squat split_squat kb_deadlift pushup sprint_10m sprint_30m decel_drill change_of_direction reactive_agility lateral_bound sled_push mb_chest_pass mb_rotational_throw dead_bug plank side_plank pallof_press bear_crawl rowing air_bike interval_run".split(
      " ",
    );
  const POWER = [
    "power_clean",
    "power_snatch",
    "mid_thigh_pull",
    "mid_thigh_jump",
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
  };
  const PHASE = {
    gpp: { sets: 3, reps: 6, pct: 72.5, aux: [6, 10], power: 3, jumps: 3 },
    power: { sets: 4, reps: 4, pct: 80, aux: [5, 8], power: 4, jumps: 4 },
    speed: { sets: 3, reps: 3, pct: 82.5, aux: [5, 8], power: 3, jumps: 3 },
    conversion: { sets: 3, reps: 3, pct: 80, aux: [6, 8], power: 3, jumps: 3 },
  };
  const RULES =
    "篮球、足球、排球按项目/位置/技术水平/比赛与疲劳定量。所有周期保留速度、功率、力量和适量跳跃，仅改变侧重。通常速度→功率→力量→辅助→Met/核心；PAPE或法式对比替代第一个功率/力量主块并抵扣跳量。只有中腿拉、高翻、颈后急推、高抓可选群聚1×15或传统组。每周最多1次独立专项体能课，其后仅无器械核心；Met保留在抗阻日。重量从同动作完成记录推进，禁止按未来课次自动加重、跨动作推算或改写实测1RM。";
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
    const restrictions =
      String(s.restrictions || "") + " " + String(s.notes || "");
    const shoulder = /肩痛|肩伤|肩.*不适|避免过顶|禁.*过顶/.test(restrictions);
    const knee = /膝痛|膝伤|避免跳|禁.*跳/.test(restrictions);
    const back = /腰痛|腰伤|避免轴向|禁.*轴向/.test(restrictions);
    const lowerBias =
      sport === "football"
        ? role === "keeper"
          ? 0.58
          : 0.72
        : sport === "volleyball"
          ? role === "libero"
            ? 0.6
            : 0.68
          : role === "inside"
            ? 0.64
            : 0.6;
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
    if (!s.skills)
      warnings.push("奥举/落地熟练度未确认：先用无需接杠的功率动作与基础跳");
    if (shoulder || knee || back)
      warnings.push("按已填限制降阶；疼痛动作不安排，当前不能替代康复评估");
    if (!s.testDate)
      warnings.push("体测日期缺失：已有1RM只作起始参考，用热身和当日RIR校准");
    return {
      sport,
      role,
      level,
      lowerBias,
      priority,
      focus,
      goals,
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
        "quarter_squat",
        "split_quarter_squat",
        "power_clean",
        "power_snatch",
        "split_jerk",
        "push_press_behind_neck",
      ].includes(id)
    )
      return false;
    return true;
  }
  function pick(ids, s, c, seed = 0, used = []) {
    const pool = ids.filter((k) => !used.includes(k) && allowed(k, s, c));
    return pool.length
      ? pool[((seed % pool.length) + pool.length) % pool.length]
      : null;
  }
  function measured(s, id) {
    const reset=(s.exerciseResets||{})[id];
    if(reset&&(!s.testDate||s.testDate<reset.slice(0,10)))return null;
    return n(s[TESTS[id]]) > 0 ? n(s[TESTS[id]]) : null;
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
      "standing_calf_raise",
      "db_snatch",
    ].includes(id)
      ? "kg/手"
      : id === "weighted_pushup"
        ? "kg外加"
        : ["pullup", "nordic_curl", "copenhagen", "pushup"].includes(id)
          ? "自重/外加kg"
          : "kg总重";
  }
  function prescriptionMode(row) {
    return row.kind === "aux"
      ? "aux|" + row.struct.sets + "|" + row.repMin + "-" + row.repMax
      : mode(row.struct);
  }
  function history(s, id, st, kind, range) {
    return (
      (s.trainingHistory || [])
        .filter(
          (h) =>
            h.exerciseId === id && !h.pain && (!(s.exerciseResets||{})[id]||h.time>(s.exerciseResets||{})[id]) &&
            h.mode ===
              (kind === "aux"
                ? "aux|" + st.sets + "|" + range[0] + "-" + range[1]
                : mode(st)) &&
            h.unit === unit(id),
        )
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) || b.time.localeCompare(a.time),
        )[0] || null
    );
  }
  function prescribe(s, id, st, phase, deload, kind) {
    const p = profile(s),
      ph = PHASE[phase],
      power = kind === "power";
    const target = power ? 6 : deload || p.ready !== "normal" ? 6 : 8;
    let pct = power
      ? st.type === "cluster"
        ? 70
        : st.reps >= 5
          ? 65
          : 75
      : ph.pct;
    if (deload || p.ready !== "normal") pct -= 7.5;
    if (p.level === 0) pct -= 5;
    const range =
      kind === "aux"
        ? id === "nordic_curl"
          ? [4, 6]
          : ph.aux
        : [st.reps, st.reps];
    const test = measured(s, id),
      h = history(s, id, st, kind, range);
    let weight = null,
      source = "当日热身逐级试重";
    if (h) {
      weight = h.nextWeight;
      source = "同动作/幅度/单位/组次完成记录 " + h.date;
      if (deload) weight = round(weight * 0.9, unit(id) === "kg/手" ? 1 : 2.5);
    } else if (test) {
      weight = round((test * pct) / 100);
      source =
        "本动作实测1RM参考" + (s.testDate ? " " + s.testDate : "（日期待补）");
    }
    if (kind === "aux") st.reps = range[0];
    if (h && kind === "aux" && !deload)
      st.reps = Math.min(range[1], h.nextReps || range[0]);
    const rir = power
      ? "保留速度储备，RPE约5–7"
      : "RIR " + (10 - target) + "（RPE " + target + "）";
    return {
      weight,
      pct: test && !h ? pct : null,
      targetRpe: target,
      repMin: range[0],
      repMax: range[1],
      unit: unit(id),
      source,
      intensity:
        (weight != null
          ? weight +
            " " +
            unit(id) +
            (test && !h ? " · " + pct + "%" : "") +
            " · "
          : "") + rir,
      note:
        "以最后工作组校准；" +
        (power
          ? "爆发速度/技术下降即停，不能靠低心率加重"
          : "达到次数上限且各组保留目标RIR，下次小幅加重；未完成则减重或维持") +
        "。" +
        source,
    };
  }
  function repDose(row) {
    const st = row.struct;
    return st.type === "cluster"
      ? "1×15 单次（质量下降可提前结束）"
      : st.sets +
          "×" +
          (row.kind === "aux"
            ? row.repMin + "–" + row.repMax + "（本次" + st.reps + "）"
            : st.reps) +
          (ex(row.liftId).tags.includes("单侧") ? " / 侧" : "");
  }
  function makeRow(s, id, kind, phase, dl, sets, reps) {
    const e = ex(id);
    if (!e) return null;
    let st = struct(sets, reps);
    if (kind === "power" && DUAL.includes(id) && !dl) {
      const pref = (s.olyPref || {})[id];
      if (pref === "cluster15")
        st = {
          ...struct(1, 1),
          type: "cluster",
          segments: 15,
          intraRest: 20,
          preset: pref,
        };
      else if (pref === "trad5") st = struct(3, 5);
      else st = struct(3, 3);
    }
    const load = prescribe(s, id, st, phase, dl, kind);
    const dose = repDose({
      struct: st,
      kind,
      repMin: load.repMin,
      repMax: load.repMax,
      liftId: id,
    });
    const g = kind === "power" ? "功率" : kind === "aux" ? "辅助力量" : "力量";
    return {
      exerciseId: id,
      liftId: id,
      name: e.name,
      kind,
      g,
      group: g,
      struct: st,
      dose,
      ...load,
      deload: dl,
      olySwitch: DUAL.includes(id) && kind === "power",
      rest:
        st.type === "cluster"
          ? "单次间15–30s起，按输出和个人心率延长"
          : kind === "power"
            ? "2–4 min"
            : "2–3 min",
      note: e.cues + "；" + load.note,
      alt: {
        down: e.down.filter((k) => CURATED.includes(k)).map((k) => ex(k).name),
        up: e.up.filter((k) => CURATED.includes(k)).map((k) => ex(k).name),
      },
    };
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
  function weeklySlots(s, c, monday) {
    const count = Math.min(5, Math.max(3, c.sessionDays));
    const candidates = [1, 2, 3, 4, 5, 6, 7].filter((day) => {
      const d = plus(monday, day - 1);
      return (
        d >= c.startDate &&
        matchDistance(s, d, c) !== 0 &&
        !(s.schedule || []).some(
          (x) =>
            x.day ===
              ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][
                day % 7
              ] && /休息|不可训练/.test(x.content || ""),
        )
      );
    });
    let best = [],
      score = -Infinity;
    function choose(cur, start) {
      if (
        cur.length === Math.min(count, Math.ceil((candidates.length * 2) / 3))
      ) {
        const gaps = cur.slice(1).map((d, i) => d - cur[i]);
        if (cur.some((d, i) => i >= 2 && d - cur[i - 2] === 2)) return;
        const sc =
          gaps.reduce((a, g) => a + (g === 1 ? -4 : g === 2 ? 3 : 1), 0) +
          cur.reduce(
            (a, k) =>
              a +
              Math.min(3, matchDistance(s, plus(monday, k - 1), c)) -
              ((s.schedule || []).some(
                (x) =>
                  x.day ===
                    ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][
                      k % 7
                    ] && /高|大/.test(x.level || ""),
              )
                ? 2
                : 0),
            0,
          ) -
          (cur.includes(7) ? 1 : 0);
        if (sc > score) {
          score = sc;
          best = cur.slice();
        }
        return;
      }
      for (let i = start; i < candidates.length; i++)
        choose(cur.concat(candidates[i]), i + 1);
    }
    choose([], 0);
    return best;
  }
  function day(s, c, phase, w, phaseLength, week, d, gymIndex, dl, field, met) {
    const p = profile(s),
      ph = PHASE[phase],
      rows = [];
    const match = matchDistance(s, d, c);
    const matchBuffer =
      p.sport === "football" && (n(s.matchMinutes) || 0) >= 60 ? 3 : 2;
    const wd = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][
      new Date(d + "T12:00:00Z").getUTCDay()
    ];
    const specialist = (s.schedule || []).filter((x) => x.day === wd);
    const specialHigh = specialist.some(
      (x) => /高|大/.test(x.level || "") && (n(x.minutes) || 0) >= 60,
    );
    const sportHours =
      (s.schedule || []).reduce((a, x) => a + (n(x.minutes) || 0), 0) / 60 ||
      n(c.specHours) ||
      0;
    const dense =
      String(s.matchDates || "")
        .split(/[\s,，;；]+/)
        .filter(
          (x) => /^\d{4}-\d{2}-\d{2}$/.test(x) && Math.abs(diff(d, x)) <= 4,
        ).length >= 2;
    const jumpHigh =
      (n(s.jumpContacts) || 0) >= (p.sport === "volleyball" ? 120 : 80);
    const reduced =
      dl ||
      p.ready !== "normal" ||
      match <= matchBuffer ||
      specialHigh ||
      dense;
    const volumeScale = dl
      ? Math.max(0.3, 1 - ((c.deload && n(c.deload.drop)) || 40) / 100)
      : 1;
    const used = [];
    const seed =
      Math.floor((w - 1) / 2) +
      ["gpp", "power", "speed", "conversion"].indexOf(phase);
    const add = (id, kind, sets, reps) => {
      if (!id) return;
      if (id === "copenhagen") {
        simple(
          id,
          "core",
          "内收肌支撑",
          "2×15–25s / 侧",
          "短杠杆起步，RPE7–8",
          "60–90s",
        );
        return;
      }
      used.push(id);
      if (dl)
        sets = Math.max(
          1,
          Math.round((kind === "strength" ? ph.sets : 3) * volumeScale),
        );
      const r = makeRow(s, id, kind, phase, reduced, sets, reps);
      if (reduced && r.olySwitch) {
        r.struct = struct(sets, 3);
        r.dose = sets + "×3";
      }
      rows.push(r);
    };
    const simple = (id, kind, g, dose, intensity, rest, note) => {
      if (!id) return;
      used.push(id);
      const e = ex(id);
      rows.push({
        exerciseId: id,
        name: e.name,
        kind,
        g,
        group: g,
        dose,
        intensity,
        rest,
        note: note || e.cues,
        alt: { down: [], up: [] },
      });
    };
    if (field) {
      const vol = reduced || p.level === 0 ? 1 : 2;
      const aerobic =
        c.cond.focus === "aerobic" ||
        (c.cond.focus === "auto" && phase === "gpp");
      const indoor = c.cond.venue === "indoor";
      const fieldId = pick(
        indoor
          ? ["air_bike", "rowing"]
          : c.cond.venue === "track"
            ? ["interval_run"]
            : ["interval_run", "air_bike", "rowing"],
        s,
        c,
      );
      if (fieldId) {
        let dose = aerobic
          ? vol === 1
            ? "6×60s / 60s轻松"
            : "2×6×60s / 60s轻松，组间3min"
          : p.sport === "volleyball"
            ? "2×5×6s / 30s，组间3min"
            : p.sport === "football"
              ? "2×5×20m / 25s，组间3min"
              : "2×5×10+10m折返 / 25s，组间3min";
        if (vol === 1 && !aerobic)
          dose = "1×5×" + (p.sport === "football" ? "20m" : "6s") + " / 30s";
        if (fieldId && fieldId !== "interval_run" && !aerobic)
          dose = (vol === 1 ? "1" : "2") + "×5×6s输出 / 30s轻松，组间3min";
        if (c.cond.focus === "speed")
          dose =
            fieldId === "interval_run"
              ? "4×20m加速，充分休息2–3min"
              : "4×6s高质量，充分休息2–3min";
        if (c.cond.focus === "lactate")
          dose =
            fieldId === "interval_run"
              ? "4×15s场地折返 / 90s恢复"
              : "4×15s工作 / 90s轻松";
        if (p.knee || p.back)
          dose = "10–15min轻松恢复；疼痛时停止，由教练确认可行方式";
        simple(
          fieldId,
          "conditioning",
          "独立专项体能",
          dose,
          aerobic ? "RPE 5–6，可交谈" : "RPE 7–8；跑速下降约5%或技术变差即结束",
          "见组次",
          "热身8–12min后进行；" +
            p.focus +
            "；已有同类专项体能负荷时减量或取消，不额外叠加",
        );
      }
      ["dead_bug", "side_plank"]
        .slice(0, reduced ? 1 : 2)
        .filter((id) => allowed(id, s, c))
        .forEach((id) =>
          simple(id, "core", "无器械核心", "2×20–30s / 侧", "RPE 6", "45s"),
        );
    } else {
      const lower = gymIndex % 2 === 0;
      const speedIds =
        p.sport === "football" && p.role !== "keeper"
          ? ["sprint_30m", "sprint_10m"]
          : p.sport === "volleyball"
            ? ["decel_drill", "reactive_agility"]
            : ["sprint_10m", "decel_drill", "change_of_direction"];
      if (!p.knee)
        simple(
          pick(speedIds, s, c, seed),
          "speed",
          "速度",
          reduced
            ? "2×5–10m"
            : p.sport === "football"
              ? "4×20–30m"
              : p.priority === "speed"
                ? "4×5–15m"
                : "3×5–10m",
          "高质量，非疲劳冲刺",
          "90–180s",
        );
      const jumpIds =
        p.skills === "advanced"
          ? p.sport === "volleyball"
            ? p.role === "libero"
              ? ["lateral_bound", "pogo_jump", "drop_landing"]
              : [
                  "cm_jump",
                  "drop_jump",
                  "box_jump",
                  "depth_jump",
                  "straight_knee_jump",
                ]
            : p.sport === "football"
              ? ["bounds", "single_leg_hop", "pogo_jump", "straight_knee_jump"]
              : [
                  "lateral_bound",
                  "box_jump",
                  "drop_jump",
                  "depth_jump",
                  "bounds",
                  "single_leg_hop",
                  "straight_knee_jump",
                ]
          : ["squat_jump", "pogo_jump", "drop_landing"];
      let powerIds = lower
        ? [
            "mid_thigh_pull",
            "power_clean",
            "mid_thigh_jump",
            "kb_swing",
            "power_snatch",
            "barbell_squat_jump",
          ]
        : p.sport === "football" && p.role !== "keeper"
          ? ["kb_swing", "mid_thigh_pull", "mb_rotational_throw"]
          : [
              "mb_chest_pass",
              "push_press_behind_neck",
              "db_snatch",
              "split_jerk",
            ];
      const focusId = {
        clean: "power_clean",
        push: "push_press_behind_neck",
        jerk: "split_jerk",
        snatch: "power_snatch",
        pull: "mid_thigh_pull",
      }[s.olyFocus];
      const power =
        focusId && gymIndex % 2 === 0 && allowed(focusId, s, c)
          ? focusId
          : pick(powerIds, s, c, seed + gymIndex);
      const strengthIds = lower
        ? p.skills === "advanced" && /短幅|1\/4/.test(p.goals)
          ? ["back_squat", "quarter_squat", "box_squat"]
          : ["back_squat", "deadlift", "front_squat", "box_squat"]
        : ["bench_press", "incline_bench", "ohp", "db_bench"];
      const main = pick(strengthIds, s, c, seed);
      const contrast =
        !reduced &&
        p.level >= 1 &&
        p.skills === "advanced" &&
        s.contrastMode &&
        s.contrastMode !== "none" &&
        gymIndex % 2 === 0 &&
        !c.contrastTaken &&
        pick(jumpIds, s, c, seed) &&
        main &&
        measured(s, main) &&
        !p.knee &&
        !p.shoulder &&
        !p.back;
      if (contrast) {
        const jump = pick(jumpIds, s, c, seed);
        const a = makeRow(s, main, "strength", phase, false, 2, 2);
        a.kind = "contrast";
        a.g = a.group =
          "首主块：" + (s.contrastMode === "french" ? "法式对比" : "PAPE配对");
        a.olySwitch = false;
        a.block = {
          type: s.contrastMode,
          replaces: ["power", "strength", "plyo"],
          rounds: 2,
          activities: [
            { id: main, reps: 2 },
            { id: jump, reps: 3 },
          ].filter((x) => x.id),
          rest: "配对间先试3–6min，按实测表现调整",
        };
        if (s.contrastMode === "french") {
          const light = pick(["barbell_squat_jump", "mb_chest_pass"], s, c, 0, [
            main,
            jump,
          ]);
          if (light) a.block.activities.push({ id: light, reps: 3 });
          const fast = pick(["squat_jump", "cm_jump", "pogo_jump"], s, c, 0, [
            jump,
            light,
          ]);
          if (fast) a.block.activities.push({ id: fast, reps: 3 });
        }
        a.dose =
          "2轮：" +
          a.block.activities
            .map((x) => ex(x.id).name + "×" + x.reps)
            .join(" → ");
        a.rest = a.block.rest + "；轮间4–6min";
        a.weight = round(measured(s, main) * 0.8);
        a.pct = 80;
        a.intensity = a.weight + " kg总重 · 80%参考，激活组RPE7–8";
        a.block.activities.forEach((x, i) => {
          x.load =
            i === 0
              ? a.weight + " kg总重"
              : x.id === "barbell_squat_jump"
                ? "轻杠逐级试重，先确认输出/落地；过重则用自重"
                : "自重高质量；药球则选可快速抛出的轻球";
        });
        a.note =
          "替代本日功率、力量和跳跃首块，未额外叠加；" +
          a.block.activities
            .map((x) => ex(x.id).name + "：" + x.load)
            .join("；") +
          "；先比较激活前后跳跃，表现下降则改普通组。PAPE反应因人而异，不保证即时增强。[E04–E06,E15]";
        if (a.block.activities.length < (s.contrastMode === "french" ? 4 : 2))
          a.block.type = "pape";
        a.g = a.group =
          a.block.type === "french" ? "首主块：法式对比" : "首主块：PAPE配对";
        a.block.activities.forEach((x) => used.push(x.id));
        rows.push(a);
      } else {
        const jump = pick(jumpIds, s, c, seed + gymIndex);
        simple(
          jump,
          "plyo",
          "低量跳跃",
          reduced || jumpHigh ? "2×3" : ph.jumps + "×3",
          "落地/触地质量优先，技术课跳次高时减半",
          "90–120s",
        );
        add(
          power,
          "power",
          reduced ? 2 : ph.power + (p.priority === "power" ? 1 : 0),
          3,
        );
        add(main, "strength", reduced ? 2 : ph.sets, ph.reps);
      }
      // Full-body coverage survives weeks with only two gym sessions.
      const secondary = pick(
        lower
          ? ["db_bench", "bench_press", "weighted_pushup", "landmine_press"]
          : ["rdl", "bulgarian_split_squat", "single_leg_rdl"],
        s,
        c,
        seed,
        used,
      );
      add(secondary, "aux", reduced ? 2 : 3, ph.aux[0]);
      add(
        pick(
          ["db_row", "pullup", "lat_pulldown", "barbell_row"],
          s,
          c,
          seed,
          used,
        ),
        "aux",
        reduced ? 2 : 3,
        ph.aux[0],
      );
      const roleAux =
        p.sport === "football"
          ? ["nordic_curl", "copenhagen", "seated_calf_raise", "single_leg_rdl"]
          : p.sport === "volleyball"
            ? [
                "standing_calf_raise",
                "face_pull",
                "bulgarian_split_squat",
                "seated_calf_raise",
              ]
            : p.role === "inside"
              ? [
                  "bulgarian_split_squat",
                  "hip_thrust",
                  "walking_lunge",
                  "split_quarter_squat",
                  "face_pull",
                ]
              : [
                  "bulgarian_split_squat",
                  "single_leg_rdl",
                  "reverse_lunge",
                  "walking_lunge",
                  "standing_calf_raise",
                ];
      const structureId = pick(roleAux, s, c, seed + gymIndex, used);
      if (structureId === "copenhagen")
        simple(
          structureId,
          "core",
          "内收肌支撑",
          "2×15–25s / 侧",
          "短杠杆起步，RPE7–8",
          "60–90s",
        );
      else add(structureId, "aux", reduced ? 2 : 3, ph.aux[0]);
      if (
        !reduced &&
        sportHours < 14 &&
        (p.priority === "upper" || p.lowerBias >= 0.68)
      )
        add(
          pick(
            p.priority === "upper"
              ? ["db_deadbug_press", "weighted_pushup", "face_pull"]
              : ["copenhagen", "standing_calf_raise", "reverse_lunge"],
            s,
            c,
            seed,
            used,
          ),
          "aux",
          2,
          ph.aux[0],
        );
      if (met) {
        const ids = [
          pick(["air_bike", "rowing", "sled_push"], s, c),
          pick(["goblet_squat", "pushup", "split_squat"], s, c, seed, used),
          "bear_crawl",
        ].filter((id) => id && allowed(id, s, c));
        if (ids.length >= 2) {
          rows.push({
            name: "Met 循环 · " + ids.map((id) => ex(id).name).join(" / "),
            exerciseIds: ids,
            kind: "metcon",
            g: "Met 循环",
            group: "Met 循环",
            dose:
              (reduced ? "2" : "3") +
              "轮 × 每站20s，转换" +
              (c.cond.discrete ? "60" : "40") +
              "s",
            intensity: reduced ? "RPE 5–6" : "RPE 6–7，留动作余量",
            rest: "轮间90–120s",
            note: "抗阻课后低技术负担循环；重量按20s可保持技术和RIR≥3选择，不用奥举冲次数；比赛前后减量。",
            alt: { down: [], up: [] },
          });
        }
      }
      simple(
        pick(["dead_bug", "side_plank", "pallof_press"], s, c, seed, used),
        "core",
        "核心",
        "2×8 / 侧或20–30s",
        "RPE 6",
        "45–60s",
      );
    }
    rows.forEach((r, i) => {
      r.id = d + "-" + i;
      r.status = "planned";
    });
    return {
      dateStr: d,
      weekday: ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][
        new Date(d + "T12:00:00Z").getUTCDay()
      ],
      phaseKey: phase,
      phaseName: PHASES[phase].name,
      week,
      weekInPhase: w,
      level: ["初级", "中级", "精英"][p.level],
      emphasis: field
        ? "conditioning"
        : gymIndex % 2 === 0
          ? "strength"
          : "power",
      title: field
        ? "独立专项体能日"
        : gymIndex % 2 === 0
          ? "全身抗阻 · 下肢侧重"
          : "全身抗阻 · 上肢/功率侧重",
      deload: reduced,
      condOnly: field,
      cond: field ? { venue: c.cond.venue, goal: p.focus } : null,
      specialty: (s.schedule || [])
        .filter(
          (x) =>
            x.day ===
            ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][
              new Date(d + "T12:00:00Z").getUTCDay()
            ],
        )
        .map((x) => x.content + " " + x.minutes + "min")
        .join("；"),
      rationale:
        p.focus +
        "；" +
        (reduced ? "疲劳/减载/比赛或高强度专项叠加，降量保质；" : "") +
        "下肢参考占比 " +
        Math.round(p.lowerBias * 100) +
        "%；训练目标 " +
        (p.goals || "全面发展"),
      status: "planned",
      rows,
    };
  }
  function generate(s, c) {
    c = JSON.parse(JSON.stringify(c));
    c.cond = { perWeek: 1, metcon: "once", ...c.cond };
    c.cond.perWeek = Math.min(1, Math.max(0, c.cond.perWeek));
    const p = profile(s),
      days = [],
      warnings = p.warnings.slice();
    let week = 0,
      lastField = null,
      gymIndex = 0;
    const weekday = new Date(c.startDate + "T12:00:00Z").getUTCDay();
    const monday = plus(c.startDate, -((weekday + 6) % 7));
    ["gpp", "power", "speed", "conversion"].forEach((phase) => {
      const n = c.phaseWeeks[phase] || 0;
      for (let w = 1; w <= n; w++) {
        const base = plus(monday, week * 7),
          slots = weeklySlots(s, c, base);
        const requestedField = c.cond.perWeek > 0;
        let fieldDay = null;
        if (requestedField) {
          const pool = slots.filter(
            (k) =>
              matchDistance(s, plus(base, k - 1), c) >= 3 &&
              (!lastField || diff(plus(base, k - 1), lastField) > 1),
          );
          fieldDay =
            pool.sort(
              (a, b) =>
                Math.min(4, matchDistance(s, plus(base, b - 1), c)) -
                  Math.min(4, matchDistance(s, plus(base, a - 1), c)) ||
                Math.abs(a - 4) - Math.abs(b - 4),
            )[0] || null;
          if (!fieldDay)
            warnings.push(
              "第" + (week + 1) + "周比赛/可用日冲突：未额外安排专项体能",
            );
        }
        c.contrastTaken = false;
        const gymSlots = slots.filter((k) => k !== fieldDay),
          metSlot = gymSlots[gymSlots.length - 1];
        const deload =
          c.deload && c.deload.mode === "none"
            ? false
            : c.deload && c.deload.mode === "auto"
              ? (week + 1) % 4 === 0
              : n >= 3 && w === n;
        slots.forEach((k) => {
          const field = k === fieldDay,
            d = plus(base, k - 1);
          const dl =
            deload ||
            (days.length &&
              diff(d, days[days.length - 1].dateStr) === 1 &&
              !field);
          const built = day(
            s,
            c,
            phase,
            w,
            n,
            week + 1,
            d,
            gymIndex,
            dl,
            field,
            !field &&
              c.cond.metcon !== "none" &&
              (c.cond.metcon === "each" || k === metSlot),
          );
          if (built.rows.some((r) => r.kind === "contrast"))
            c.contrastTaken = true;
          if (field) lastField = d;
          else gymIndex++;
          if (slots.length < c.sessionDays)
            warnings.push(
              "第" +
                (week + 1) +
                "周仅排" +
                slots.length +
                "课：起始日、比赛或恢复间隔约束",
            );
          if (
            !built.rows.some((r) =>
              field ? r.kind === "conditioning" : r.liftId,
            )
          )
            warnings.push(d + " 可用动作不足，需教练补充器械或动作");
          if (
            !field &&
            c.cond.metcon !== "none" &&
            (c.cond.metcon === "each" || k === metSlot) &&
            !built.rows.some((r) => r.kind === "metcon")
          )
            warnings.push(d + " 器械/限制不足以组成Met，未静默补入不合适动作");
          days.push(built);
        });
        week++;
      }
    });
    return {
      engineVersion: VERSION,
      profile: p,
      warnings: Array.from(new Set(warnings)),
      days,
    };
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
  function feedback(s, plan, di, ri, actual) {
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
  return {
    VERSION,
    repDose,
    prescriptionMode,
    DUAL,
    CURATED,
    POWER,
    TESTS,
    PHASE,
    RULES,
    profile,
    allowed,
    measured,
    generate,
    feedback,
    makeRow,
    mutable,
    mode,
    unit,
    plus,
    diff,
  };
})();
