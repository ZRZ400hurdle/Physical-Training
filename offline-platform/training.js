/* Pure training policy. Evidence identifiers refer to docs/research/. No DOM or storage. */
"use strict";
const TrainingEngine = (function () {
  const VERSION = 9;
  const currentPolicy = (plan) => [4, 5, 6, 7, 8, VERSION].includes(plan?.engineVersion);
  const modernLoad = (m) => [6, 7, 8, VERSION].includes(m);
  const NEW_DEFAULTS = ["weighted_pullup", "rocket_push", "explosive_landmine_press", "tuck_jump"];
  const DUAL = [
    "mid_thigh_pull",
    "power_clean",
    "hang_power_clean",
    "push_press_behind_neck",
  ];
  /* 球类多向减速制动、防伤强化、额状面横移对抗、单腿哑铃降阶、三维核心与个体化抗阻变式扩展（旧计划兼容） */
  const DECEL_IDS = ["snap_down", "sl_drop_landing", "lateral_bound_stick", "cut_45_stick", "sprint_to_stop", "lateral_decel_cut"];
  const PREHAB_IDS = ["spanish_squat_iso", "reverse_nordic", "tib_raise", "soleus_iso", "sl_balance_reach", "band_external_rotation", "prone_ytw", "eccentric_split_squat", "iso_soleus_hold", "hip_airplane"];
  const LATERAL_IDS = ["cossack_squat", "barbell_lateral_lunge", "lateral_lunge", "lateral_step_up", "db_cossack_squat", "band_lateral_shuffle", "lateral_sled_drag", "landmine_lateral_press", "mb_lateral_bound_throw", "skater_jump", "lateral_hop", "agility_505"];
  const UNILATERAL_DB_IDS = ["db_step_up", "db_bulgarian_split_squat", "db_split_squat", "db_reverse_lunge"];
  const CORE_EXPANDED_IDS = ["hollow_hold", "ab_wheel", "hanging_leg_raise", "body_saw", "farmers_carry", "suitcase_carry", "landmine_rotation", "half_kneeling_chop", "bird_dog_row", "partner_band_iso"];
  const INDIV_LIBRARY_IDS = ["pause_squat", "zercher_squat", "good_morning", "pause_deadlift", "rack_pull", "hang_snatch", "snatch_pull", "kb_clean", "pause_bench", "db_shoulder_press", "cable_row", "straight_arm_pulldown", "band_pull_apart", "yoyo", "tempo_run", "sled_sprint", "sled_drag", "acceleration_band"];
  const ADDED_LIBRARY = [...DECEL_IDS, ...PREHAB_IDS, ...LATERAL_IDS, ...UNILATERAL_DB_IDS, ...CORE_EXPANDED_IDS, ...INDIV_LIBRARY_IDS];
  const LIBRARY_VERSION = 10;
  const INTRODUCED = "weighted_step_up rack_quarter_squat high_pull jump_rope step_up clean_pull hang_power_clean push_press assisted_pullup".split(" ");
  const CURATED = Array.from(new Set(
    "back_squat deadlift bench_press incline_bench db_bench db_deadbug_press weighted_pushup ohp push_press_behind_neck split_jerk landmine_press front_squat rdl single_leg_rdl bulgarian_split_squat reverse_lunge walking_lunge quarter_squat split_quarter_squat box_squat power_clean power_snatch mid_thigh_pull mid_thigh_jump barbell_squat_jump kb_swing db_snatch depth_jump drop_jump drop_landing bounds single_leg_hop pogo_jump straight_knee_jump box_jump squat_jump broad_jump pullup lat_pulldown db_row barbell_row nordic_curl leg_curl standing_calf_raise seated_calf_raise copenhagen face_pull hip_thrust goblet_squat split_squat kb_deadlift pushup sprint_10m sprint_30m decel_drill change_of_direction reactive_agility lateral_bound sled_push mb_chest_pass mb_rotational_throw dead_bug plank side_plank pallof_press bear_crawl rowing air_bike interval_run".split(
      " ",
    ).concat(INTRODUCED, NEW_DEFAULTS, ADDED_LIBRARY),
  ));
  const POWER = [
    "power_clean",
    "power_snatch",
    "hang_snatch",
    "snatch_pull",
    "mid_thigh_pull",
    "mid_thigh_jump",
    "high_pull",
    "clean_pull",
    "hang_power_clean",
    "push_press",
    "barbell_squat_jump",
    "kb_swing",
    "kb_clean",
    "db_snatch",
    "push_press_behind_neck",
    "split_jerk",
    "mb_chest_pass",
    "mb_rotational_throw",
    "mb_lateral_bound_throw",
  ];
  const OVERHEAD = [
    "ohp", "db_shoulder_press", "rocket_push", "explosive_landmine_press",
    "push_press",
    "power_snatch",
    "hang_snatch",
    "db_snatch",
    "split_jerk",
    "push_press_behind_neck",
  ];
  const TESTS = {
    back_squat: "squat",
    deadlift: "deadlift",
    bench_press: "bench",
    power_clean: "clean",
    hang_power_clean: "hangClean",
    push_press_behind_neck: "pushpress",
    split_jerk: "jerk",
    power_snatch: "snatch",
    mid_thigh_pull: "midThighPull",
    box_squat: "boxSquat",
    ohp: "ohp",
  };
  const PHASE = {
    gpp: { summary: "按五维分型与专项定制肌力底座：力量赤字走暂停蹲5×6筑基、重甲慢速走箱蹲6×3+蹲跳对比、长杠杆走箱蹲/泽奇蹲4×8、反应滞后走4×6精炼组次。" },
    power: { summary: "3种增强式；按个体力-速曲线定制主项（5×5→3×3 / 5×3→4×2 / 波浪4×3–4）及单腿杠铃登阶/保加利亚蹲/分腿蹲与方向特异性后链。" },
    speed: { summary: "举重衍生项前置+高翻/高抓；按个体特征分化高速1/4蹲、全幅力量保持或弹道蹲跳，衔接球类多向制动。" },
    conversion: { summary: "削减疲劳容量、保留高神经募集刺激，结合专项位置（篮/排/足）强化变向对抗、护肩/护腱与赛程减载。" },
  };
  const RULES = "个体化周期与抗阻引擎（v9）：依据运动员五维24型定量画像、专项位置（篮球/排球/足球）、前后链与推拉结构比率及训练年限，动态定制周课表结构（均衡2推1拉2下肢 / 推力过载1推2拉 / 足球与下肢赤字3下肢1推1拉）、力-速曲线主辅项变式与组次强度（力量赤字暂停蹲筑基、重甲慢速箱蹲+弹道对比、长杠杆箱蹲/泽奇蹲护腰、高阶波浪转化）。单侧下肢默认杠铃总重（哑铃为降阶），原地分腿蹲与保加利亚蹲严格同课互斥；杠铃高拉同高翻基准或+2.5 kg；中腿拉3×3=150%悬垂高翻1RM；高抓缺测默认=60%高翻1RM；任意动作调整组次均按普列平表实时换算负荷。";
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
          "pause_bench",
          "incline_bench",
          "db_bench",
          "weighted_pushup",
          "pushup",
          "db_deadbug_press",
          "mb_chest_pass",
          "mb_rotational_throw",
          "mb_lateral_bound_throw",
          "landmine_press",
          "landmine_lateral_press",
          "band_external_rotation",
          "band_pull_apart",
          "straight_arm_pulldown",
          "prone_ytw",
          "ab_wheel",
          "hanging_leg_raise",
          "bird_dog_row",
        ].includes(id))
    )
      return false;
    if (
      p.knee &&
      (e.tags.includes("弹跳") ||
        ["jump_rope", "bounds", "weighted_step_up", "db_step_up", "lateral_step_up", "step_up", "rack_quarter_squat", "nordic_curl", "copenhagen", "band_lateral_shuffle", "lateral_sled_drag", "sled_sprint", "sled_drag", "acceleration_band", "yoyo", "tempo_run", ...POWER.filter((k) => !["mb_chest_pass", "mb_rotational_throw", "mb_lateral_bound_throw"].includes(k))].includes(id) ||
        [...DECEL_IDS, "spanish_squat_iso", "reverse_nordic", "eccentric_split_squat", "drop_landing", "decel_drill"].includes(id) ||
        [
          "back_squat",
          "pause_squat",
          "zercher_squat",
          "front_squat",
          "quarter_squat",
          "split_quarter_squat",
          "box_squat",
          "bulgarian_split_squat",
          "db_bulgarian_split_squat",
          "reverse_lunge",
          "db_reverse_lunge",
          "walking_lunge",
          "split_squat",
          "db_split_squat",
          "cossack_squat",
          "db_cossack_squat",
          "barbell_lateral_lunge",
          "lateral_lunge",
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
        "pause_squat",
        "zercher_squat",
        "front_squat",
        "box_squat",
        "rack_quarter_squat",
        "deadlift",
        "pause_deadlift",
        "rack_pull",
        "good_morning",
        "rdl",
        "barbell_row",
        "quarter_squat",
        "split_quarter_squat",
        "weighted_step_up",
        "bulgarian_split_squat",
        "split_squat",
        "reverse_lunge",
        "cossack_squat",
        "barbell_lateral_lunge",
        "lateral_step_up",
        "landmine_rotation",
        "ab_wheel",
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
        "good_morning",
        "pause_deadlift",
        "rack_pull",
        "hang_snatch",
        "snatch_pull",
        "sl_drop_landing",
        "sprint_to_stop",
        "lateral_decel_cut",
        "cut_45_stick",
        "reverse_nordic",
        "ab_wheel",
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
        "hang_snatch",
        "hang_power_clean",
        "split_jerk",
        "push_press",
        "push_press_behind_neck",
        "sl_drop_landing",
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
      "db_shoulder_press",
      "db_deadbug_press",
      "single_leg_rdl",
      "db_step_up",
      "db_bulgarian_split_squat",
      "db_split_squat",
      "db_reverse_lunge",
      "db_cossack_squat",
      "lateral_lunge",
      "walking_lunge",
      "db_row",
      "seated_calf_raise",
      "standing_calf_raise",
      "db_snatch",
      "kb_clean",
      "eccentric_split_squat",
      "iso_soleus_hold",
      "farmers_carry",
      "suitcase_carry",
      "bird_dog_row",
    ].includes(id)
      ? "kg/手"
      : ["weighted_pushup", "weighted_pullup"].includes(id)
        ? "kg外加"
        : ["landmine_press", "explosive_landmine_press", "landmine_lateral_press", "landmine_rotation"].includes(id) ? "kg杠端加片"
        : id === "assisted_pullup" ? "kg减载" : ["pullup", "nordic_curl", "copenhagen", "pushup", "inverted_row", "step_up", "hip_airplane", "hollow_hold", "body_saw", "ab_wheel", "hanging_leg_raise", "partner_band_iso", "band_pull_apart"].includes(id)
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
  const FAST_JUMPS = ["tuck_jump", "skater_jump", "broad_jump", "box_jump", "lateral_bound", "single_leg_hop", "depth_jump"];
  const JUMP_DOSE = { jump_rope: "20s", pogo_jump: "12", bounds: "6步", drop_jump: "4", lateral_bound: "4/侧", skater_jump: "4/侧", lateral_hop: "6/侧", single_leg_hop: "4/侧" };
  const DECEL_STAGE = {
    gpp: ["snap_down", "drop_landing"],
    power: ["sl_drop_landing", "lateral_bound_stick", "snap_down"],
    speed: ["decel_drill", "cut_45_stick", "sprint_to_stop"],
    conversion: ["lateral_decel_cut", "sprint_to_stop", "cut_45_stick", "decel_drill"],
  };
  const DECEL_DOSE = { snap_down: "4", drop_landing: "4", sl_drop_landing: "3/侧", lateral_bound_stick: "3/侧", decel_drill: "2（10–15 m加速→3步内制动）",
    cut_45_stick: "2/侧", sprint_to_stop: "3（5–10 m加速→急停定住2s）", lateral_decel_cut: "2/侧（侧滑/斜向急停变向）" };
  const PREHAB_POOL = {
    lower: ["nordic_curl", "spanish_squat_iso", "tib_raise", "copenhagen", "reverse_nordic", "soleus_iso", "sl_balance_reach"],
    lowerUnilateral: ["copenhagen", "nordic_curl", "hip_airplane", "soleus_iso", "sl_balance_reach", "spanish_squat_iso"],
    elastic: ["spanish_squat_iso", "soleus_iso", "tib_raise", "sl_balance_reach", "copenhagen", "hip_airplane"],
    pushPower: ["band_external_rotation", "prone_ytw", "band_pull_apart"],
    pushStrength: ["prone_ytw", "band_external_rotation", "band_pull_apart"],
    pull: ["prone_ytw", "band_external_rotation"],
    pullHorizontal: ["band_external_rotation", "prone_ytw", "band_pull_apart"],
  };
  const PREHAB_DOSE = { nordic_curl: "4–6（慢放离心）", spanish_squat_iso: "30–45s", tib_raise: "15", copenhagen: "20–30s/侧", reverse_nordic: "6",
    soleus_iso: "30s/侧", sl_balance_reach: "4/方向/侧", hip_airplane: "5/侧", band_external_rotation: "12–15/侧", prone_ytw: "8（每个字母）", band_pull_apart: "15" };
  /* 分腿蹲模式同源动作集：保加利亚分腿蹲与原地分腿蹲（无论杠铃或哑铃）绝不在同一节课同时出现 */
  const SPLIT_SQUAT_FAMILY = new Set([
    "bulgarian_split_squat", "db_bulgarian_split_squat",
    "split_squat", "db_split_squat", "split_quarter_squat", "eccentric_split_squat",
  ]);
  const CORE_FAMILIES = [
    ["ab_wheel", "body_saw", "hanging_leg_raise", "hollow_hold", "dead_bug", "plank"],
    ["suitcase_carry", "farmers_carry", "side_plank", "partner_band_iso"],
    ["pallof_press", "half_kneeling_chop", "landmine_rotation", "bird_dog_row", "bear_crawl"],
  ];
  const CORE_DOSE = { dead_bug: "8/侧", plank: "35–45s", side_plank: "25–30s/侧", hollow_hold: "25–35s", body_saw: "8–10", ab_wheel: "8–10",
    hanging_leg_raise: "8–10", bear_crawl: "10步/侧", partner_band_iso: "20–25s/侧" };
  const FOCUS = {
    squat: ["蹲力/下肢力量", /深蹲|下肢力量|股四|蹲力|膝主导/, ["reverse_lunge", "cossack_squat", "goblet_squat"], ["db_reverse_lunge", "db_cossack_squat"]],
    posterior: ["后链/腘绳", /后链|腘绳|髋伸|臀弱/, ["nordic_curl", "leg_curl", "single_leg_rdl", "hip_thrust"], ["kb_deadlift"]],
    unilateral: ["单腿/左右差", /单腿|单侧|左右差|不对称/, ["weighted_step_up", "single_leg_rdl", "reverse_lunge", "split_squat"], ["db_step_up", "db_split_squat", "db_reverse_lunge", "step_up"]],
    lateral: ["横向移动/身体对抗", /横向|横移|侧向|滑步|变向|对抗|卡位|护球|拦网|防守|哥萨克/, ["cossack_squat", "barbell_lateral_lunge", "lateral_step_up", "band_lateral_shuffle", "lateral_sled_drag"], ["db_cossack_squat", "lateral_lunge"]],
    ankle: ["踝弹性/落地制动", /脚踝|踝|小腿|落地|缓冲/, ["standing_calf_raise", "seated_calf_raise", "iso_soleus_hold"], []],
    decel: ["减速制动/防伤", /减速|制动|急停|防伤|ACL|离心/, ["eccentric_split_squat", "nordic_curl", "copenhagen", "iso_soleus_hold", "hip_airplane"], []],
    adductor: ["内收肌", /内收|腹股沟/, ["copenhagen", "cossack_squat"], ["db_cossack_squat"]],
    push: ["上肢推力/对抗", /上肢推|推力|卧推|推弱|上肢对抗/, ["landmine_lateral_press", "weighted_pushup", "incline_bench", "landmine_press"], ["pushup"]],
    pull: ["上肢拉力/肩胛", /上肢拉|拉力|拉弱|引体|肩胛|上背/, ["db_row", "cable_row", "lat_pulldown", "face_pull"], ["inverted_row"]],
    core: ["躯干抗旋/核心刚性", /核心|抗旋|躯干|抗侧屈|抗伸展/, ["pallof_press", "suitcase_carry", "half_kneeling_chop", "landmine_rotation", "ab_wheel", "body_saw", "hanging_leg_raise", "partner_band_iso", "side_plank", "dead_bug"], []],
  };
  const DRILLS = {
    elastic: ["下肢爆发", 1],
    pushPower: ["上肢爆发推", 2],
    lowerUnilateral: ["下肢单侧与后链力量", 3],
    pushStrength: ["上肢绝对力量推", 3],
    pull: ["上肢拉", 4],
    pullHorizontal: ["上肢水平拉与肩胛平衡", 5],
    lower: ["下肢绝对力量", 6],
  };
  const weekday = (d) => WEEKDAYS[new Date(d + "T12:00:00Z").getUTCDay()];
  const rotation = (ids, seed) => ids.map((_, i) => ids[(i + seed) % ids.length]);
  const UNILATERAL = new Set([
    "weighted_step_up", "db_step_up", "lateral_step_up", "step_up",
    "reverse_lunge", "db_reverse_lunge",
    "split_squat", "db_split_squat", "split_quarter_squat",
    "bulgarian_split_squat", "db_bulgarian_split_squat",
    "cossack_squat", "db_cossack_squat",
    "barbell_lateral_lunge", "lateral_lunge",
    "single_leg_rdl", "db_row", "kb_clean", "db_snatch", "eccentric_split_squat", "hip_airplane",
    "landmine_lateral_press", "suitcase_carry", "bird_dog_row", "half_kneeling_chop", "pallof_press", "landmine_rotation",
  ]);
  const pctLabel = (v) => Number(v.toFixed(1)) + "%";
  const FV_LABELS = {
    force_deficit: "力量赤字肌力筑基（暂停背蹲/全蹲高张力 5×6→5×5→4×4）",
    velocity_deficit: "破重甲提发力率 RFD（坐箱启动 6×3→5×3→4×2 + 蹲跳对比组）",
    heavy_power_gap: "重负荷三伸展桥接（前蹲刚性 + 中腿拉/高翻拉超载驱动）",
    reactive_stiffness: "短触地刚度与反应转化（4×6精炼蹲 + 1/4蹲膝角刚度 + 踝刚度）",
    structural_foundation: "解剖适应与力线控制（箱蹲/泽奇蹲 4×8 + 双足分腿蹲筑基）",
    peak_undulating: "高阶波浪峰值转化（4×5 / 4×3–4 波浪起伏 + 低疲劳单侧）",
    balanced: "综合力量-功率标准推进（5×10→5×5→3×3 阶梯转化）",
  };
  const SPLIT_LABELS = {
    pull_rebalance: "1推2拉2下肢 · 肩胛后链重塑周（增设上肢水平拉与肩胛平衡课）",
    lower_priority: "3下肢1推1拉 · 下肢与后链强化周（增设下肢单侧与后链防伤力量课）",
    foundation: "动作控制与结构筑基周（爆发课降冲击、推课转动作控制）",
    upper_transfer: "2推1拉2下肢 · 上肢对抗推力与全身传导强化周",
    balanced: "2推1拉2下肢 · 上下肢解耦均衡周",
  };
  /* 多维个体化处方合成器：综合五维24型、部分体测生物力学比率、专项位置（篮/排/足）、训练年限与伤病限制生成差异化抗阻蓝图 */
  function buildBlueprint(s, p, typing, c = {}) {
    const m = typeof AthleteTyping !== "undefined" ? AthleteTyping.metrics(s) : {};
    const T = typing?.adjust || s.typingAdjust || null;
    const referenceMode = !!c.reference;
    const hasSpeedTest = n(s.vj) > 0 || n(s.sprint30) > 0;
    const isFemale = s.gender === "female";
    const sqVeryLow = isFemale ? 1.12 : 1.40, sqLow = isFemale ? 1.30 : 1.60, sqMid = isFemale ? 1.40 : 1.72, sqGood = isFemale ? 1.48 : 1.85, sqHigh = isFemale ? 1.60 : 2.0;
    const topDim1 = typing?.dims?.[0];
    const nearPeak = topDim1?.code === "06" && topDim1.margin >= -.85;
    const fvMode = referenceMode ? "balanced"
      : T?.fvMode ? T.fvMode
      : nearPeak ? "peak_undulating"
      : p.level === 0 ? "structural_foundation"
      : s.contrastMode === "french" || s.contrastMode === "pape" ? "velocity_deficit"
      : m.SQrel != null && m.SQrel < sqVeryLow ? "structural_foundation"
      : m.SQrel != null && m.SQrel < sqLow && (m.CSR >= .66 || hasSpeedTest) ? "force_deficit"
      : m.SQrel != null && m.SQrel >= sqHigh && m.CSR != null && m.CSR <= .55 ? "velocity_deficit"
      : m.SQrel != null && m.SQrel >= sqMid && m.CSR != null && m.CSR <= .55 ? "heavy_power_gap"
      : m.SQrel != null && m.SQrel >= sqGood && m.CSR >= .65 && hasSpeedTest ? "reactive_stiffness"
      : m.SQrel != null && m.SQrel >= sqGood && m.CSR >= .60 && m.CSR <= .70 && p.level === 2 && hasSpeedTest ? "peak_undulating"
      : /最大力量|蹲力|增肌/.test(p.goals) && n(s.weight) > 0 ? "force_deficit"
      : /发力率|RFD|提速/.test(p.goals) && n(s.weight) > 0 ? "velocity_deficit"
      : "balanced";
    const chainBias = referenceMode ? "balanced"
      : T?.chainBias || (m.HK != null && m.HK <= 1.12 || s.weakness === "posterior" ? "quad_dominant"
      : m.HK != null && m.HK >= 1.32 ? (m.v30 != null && m.v30 < 7.10 ? "hip_slow" : "hip_fast") : "balanced");
    const vectorBias = referenceMode ? "balanced"
      : T?.vectorBias || (p.sport === "football" && p.role !== "keeper" ? "horizontal"
      : p.sport === "volleyball" && p.role !== "libero" ? "vertical" : "balanced");
    const leverProfile = referenceMode ? "standard"
      : T?.leverProfile || (m.RPI >= 43.5 || n(s.height) >= 196 ? "tall_lever"
      : (m.RPI != null && m.RPI <= 40.5 && n(s.weight) >= 92) || n(s.weight) >= 102 ? "heavy_momentum"
      : m.RPI != null && m.RPI <= 41.0 && n(s.weight) > 0 ? "compact_cannon"
      : n(s.weight) > 0 && (s.gender === "female" ? n(s.weight) <= 60 : n(s.weight) <= 75) && (m.Prel >= 65 || m.SQrel >= 1.85) ? "light_agile"
      : "standard");
    const upperBalance = referenceMode ? "balanced"
      : T?.upperBalance || (m.PPR != null && m.PPR >= 1.08 || s.weakness === "pull" ? "push_overloaded"
      : m.UL != null && m.UL >= .82 ? "upper_heavy"
      : m.UL != null && m.UL <= .56 && m.PUrel != null && m.PUrel < 1.18 ? "lower_strong_upper_weak"
      : m.PPR != null && m.PPR <= .85 || s.weakness === "push" ? "pull_dominant" : "balanced");
    const splitMode = referenceMode ? "balanced"
      : upperBalance === "push_overloaded" || (p.sport === "volleyball" && m.PPR != null && m.PPR >= .98) ? "pull_rebalance"
      : upperBalance === "upper_heavy" || (p.sport === "football" && p.role !== "keeper" && p.priority !== "upper" && s.weakness !== "push")
        || (fvMode === "force_deficit" && (p.priority === "lower" || s.weakness === "squat" || s.weakness === "unilateral")) ? "lower_priority"
      : fvMode === "structural_foundation" ? "foundation"
      : upperBalance === "pull_dominant" || upperBalance === "lower_strong_upper_weak" || leverProfile === "light_agile" ? "upper_transfer"
      : "balanced";
    const doubleCore = !referenceMode && ((T?.coreCount || 1) >= 2 || leverProfile === "tall_lever" || leverProfile === "light_agile" || upperBalance === "lower_strong_upper_weak" || p.deficits.includes("core"));
    const customActive = !referenceMode && (fvMode !== "balanced" || chainBias !== "balanced" || vectorBias !== "balanced" || leverProfile !== "standard" || upperBalance !== "balanced" || splitMode !== "balanced" || p.sport !== "basketball" || p.role !== "guard" || p.level < 2);
    const sportLabel = p.sport === "football"
      ? (p.role === "keeper" ? "足球门将 · 侧向扑救爆发与过顶缓冲" : "足球场地位置 · 高速后链离心、内收肌防伤与护球抗旋")
      : p.sport === "volleyball"
      ? (p.role === "libero" ? "排球自由人 · 低重心额状面制动与防守横移" : p.role === "middle" ? "排球副攻 · 网前侧滑并步单腿起跳与过顶护肩" : "排球主攻/接应 · 助跑制动起跳、挥臂动力链与高跳量护腱")
      : (p.role === "inside" ? "篮球内线 · 篮下卡位顶防、二次起跳RFD与下肢减压" : p.role === "wing" ? "篮球锋线 · 攻防转换多维变向、单侧支撑与躯干抗冲撞" : "篮球后卫 · 低姿急停切入、分腿刚度与对抗终结");
    const pillars = [
      "周课表架构：" + SPLIT_LABELS[splitMode],
      "力-速抗阻曲线：" + FV_LABELS[fvMode],
      "前后链与力矢量：" + (chainBias === "quad_dominant" ? "前链过强 → 次主项改硬拉/重RDL并前置臀推+北欧挺"
        : chainBias === "hip_fast" ? "后链高速占优 → 次主项锁前蹲补伸膝，后链改单腿RDL减腰部疲劳"
        : chainBias === "hip_slow" ? "静态后链低转化 → 后链改臀推爆发顶髋+单腿RDL打通高速扒地"
        : vectorBias === "vertical" ? "垂直爆发占优 → 抗阻注入臀推水平矢量与侧向登阶/哥萨克蹲"
        : vectorBias === "horizontal" ? "水平加速占优 → 强化轴向蹲与杠铃负重登阶垂直冲量"
        : "双侧蹲类与髋铰链均衡配比"),
      "体型杠杆与专项适配：" + sportLabel + (leverProfile === "tall_lever" ? "；长杠杆偏好箱蹲/泽奇蹲并强制双核心锁骨盆"
        : leverProfile === "heavy_momentum" ? "；大体重主蹲偏好箱蹲护膝、有氧改零冲击器械"
        : leverProfile === "light_agile" ? "；轻量化体型加密上斜推/地雷杠对抗推与重农夫走" : ""),
    ];
    return {
      active: customActive, referenceMode, fvMode, fvLabel: FV_LABELS[fvMode], splitMode, splitLabel: SPLIT_LABELS[splitMode],
      chainBias, vectorBias, leverProfile, upperBalance, sportLabel, doubleCore, pillars,
    };
  }
  function weakness(s, sport, role) {
    const keys = Object.keys(FOCUS).filter((key) => FOCUS[key][1].test(s.goals || ""));
    if (Object.hasOwn(FOCUS, s.weakness)) {
      const i = keys.indexOf(s.weakness);
      if (i >= 0) keys.splice(i, 1);
      keys.unshift(s.weakness);
    }
    if (n(s.pullup) !== null && n(s.pullup) < 5 && !keys.includes("pull")) keys.push("pull");
    (s.typingAdjust?.deficits || []).forEach((k) => { if (Object.hasOwn(FOCUS, k) && !keys.includes(k)) keys.push(k); });
    const inferred = sport === "football" ? ["posterior", "lateral", "adductor"] : sport === "volleyball" ? ["ankle", "lateral", "pull"] : role === "inside" ? ["squat", "push", "lateral"] : ["unilateral", "lateral", "ankle"];
    return [...new Set([...keys, ...inferred])];
  }
  function scheduleFor(s, c) {
    if ((s.schedule || []).length) return s.schedule;
    return c.reference && profile(s).sport === "basketball"
      ? ["周一", "周三", "周五"].map((day) => ({ day, content: "篮球专项（参考排布，待教练确认）" }))
      : [];
  }
  function scheduleWeek(s, c, base, week, bp) {
    const split = bp?.splitMode || "balanced";
    const push = week % 2 ? "pushStrength" : "pushPower";
    let types, preferences = {};
    if (split === "pull_rebalance") {
      types = c.sessionDays === 5 ? ["elastic", "pull", "pushPower", "pullHorizontal", "lower"]
        : c.sessionDays === 4 ? ["elastic", "pull", week % 2 ? "pushPower" : "pullHorizontal", "lower"]
        : [week % 2 ? "pushPower" : "pullHorizontal", "pull", week % 2 ? "lower" : "elastic"];
      preferences = c.sessionDays === 5 ? { elastic: 1, pull: 2, pushPower: 3, pullHorizontal: 5, lower: 6 } : {};
    } else if (split === "lower_priority") {
      types = c.sessionDays === 5 ? ["elastic", "pushPower", "lowerUnilateral", "pull", "lower"]
        : c.sessionDays === 4 ? ["elastic", week % 2 ? "pushPower" : "pull", "lowerUnilateral", "lower"]
        : [week % 2 ? "pushPower" : "pull", "lowerUnilateral", "lower"];
      preferences = c.sessionDays === 5 ? { elastic: 1, pushPower: 2, lowerUnilateral: 3, pull: 5, lower: 6 } : {};
    } else {
      types = c.sessionDays === 5 ? ["elastic", "pushPower", "pull", "pushStrength", "lower"]
        : c.sessionDays === 4 ? ["elastic", push, "pull", "lower"] : [push, "pull", week % 2 ? "lower" : "elastic"];
      preferences = c.sessionDays === 5 ? { pushStrength: 5 } : {};
    }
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
      const type = types[i], preferred = (preferences[type] || DRILLS[type][1]) - 1;
      search(i + 1, start, chosen, score);
      for (let j = start; j < days.length; j++) {
        const d = days[j];
        if (d.off || d.match === 0) continue;
        const isLower = type === "lower" || type === "lowerUnilateral", paired = type === "elastic";
        const lastElastic = chosen.find((x) => x.type === "elastic");
        const lastUni = chosen.find((x) => x.type === "lowerUnilateral");
        if (type === "lower" && lastElastic && diff(d.date, lastElastic.date) < 2) continue;
        const lastPush = chosen.find((x) => x.type === "pushPower");
        if (type === "pushStrength" && lastPush && diff(d.date, lastPush.date) < 2) continue;
        const lastPull = chosen.find((x) => x.type === "pull");
        if (type === "pullHorizontal" && lastPull && diff(d.date, lastPull.date) < 2) continue;
        const lowerGapPenalty = (type === "lowerUnilateral" && lastElastic && diff(d.date, lastElastic.date) < 2 ? 18 : 0)
          + (type === "lower" && lastUni && diff(d.date, lastUni.date) < 2 ? 18 : 0);
        const special = d.special.length > 0, high = d.special.some((x) => /高|大/.test(x.level || ""));
        const slotScore = 100 + (paired ? 0 : 10) - 4 * Math.abs(j - preferred) - lowerGapPenalty
          + (special ? (paired ? 7 : -7) : 0) - (high && type !== "core" ? 4 : 0)
          - (d.match < 3 && type !== "core" ? (isLower ? 8 : 5) : 0);
        search(i + 1, j + 1, [...chosen, { ...d, type }], score + slotScore);
      }
    }
    search(0, 0, [], 0);
    return best;
  }
  function period(phase, w, len, c, week, bp) {
    const mode = c.deload.mode, fv = bp?.fvMode || "balanced";
    if (phase === "gpp" && len === 12) {
      const label = w <= 2 ? "引导期" : w <= 6 ? "累积期" : w <= 9 ? "强度期" : w <= 11 ? "转化/维持" : "调整";
      return { label, drop: mode === "none" ? 0 : mode === "auto" ? (week % 4 === 0 ? c.deload.drop / 100 : 0) : w === 6 ? .20 : w === 12 ? .50 : 0, longReserve: true };
    }
    const drop = mode === "none" ? 0 : (mode === "auto" ? week % 4 === 0 : len >= 3 && w === len) ? c.deload.drop / 100 : 0;
    if (drop) return { label: "减量", drop };
    if (phase === "power") {
      const firstHalf = w <= Math.ceil(len / 2);
      const label = fv === "force_deficit" ? (firstHalf ? "5×5 肌力筑基" : "4×4 最大肌力")
        : fv === "velocity_deficit" ? (firstHalf ? "5×3 快速向心" : "4×2 峰值发力率")
        : fv === "heavy_power_gap" ? (firstHalf ? "5×4 重负荷功率" : "4×3 三伸展冲刺")
        : fv === "structural_foundation" ? "4×6 动作控制推进"
        : fv === "peak_undulating" ? (w % 2 ? "4×3 高强波浪" : "4×4 功率波浪")
        : (firstHalf ? "5×5 力量速度" : "3×3 力量速度");
      return { label, drop };
    }
    return { label: w === 1 ? "开把" : "推进", drop };
  }
  const progress = (key, start, cap, extra = {}) => ({ key, start, index: 0, cap, ...extra });
  const rir = (key, fixedRir = true) => ({ key, fixedRir });
  function squatPolicy(phase, w, len, block, base = false, bp = null) {
    const fv = bp?.fvMode || "balanced";
    if (block.longReserve && phase === "gpp") {
      if (w >= 7 && w <= 9) return [5, 3, progress("reserve-intensity", 80, 87.5, { byExposure: true })];
      if (w >= 10) return [3, 3, progress("reserve-maintain", 85, 85)];
      return [5, 10, progress("reserve-volume", 62.5, 75, { byExposure: true })];
    }
    if (fv === "force_deficit") {
      if (phase === "gpp") return [5, 6, progress("fv-force-gpp", 70, 80, { byExposure: true })];
      if (phase === "power") return w <= Math.ceil(len / 2)
        ? [5, 5, progress("fv-force-pow1", 80, 85, { byExposure: true })]
        : [4, 4, progress("fv-force-pow2", 85, 90, { byExposure: true })];
      return base ? [4, 4, progress("fv-force-speed", 82.5, 87.5, { byExposure: true })]
        : [3, 3, progress("fv-force-conv", 85, 90, { byExposure: true })];
    }
    if (fv === "velocity_deficit") {
      if (phase === "gpp") return [6, 3, progress("fv-vel-gpp", 70, 77.5, { byExposure: true })];
      if (phase === "power") return w <= Math.ceil(len / 2)
        ? [5, 3, progress("fv-vel-pow1", 80, 85, { byExposure: true })]
        : [4, 2, progress("fv-vel-pow2", 87.5, 92.5, { byExposure: true })];
      return base ? [5, 2, progress("fv-vel-speed", 77.5, 82.5, { byExposure: true })]
        : [3, 2, progress("fv-vel-conv", 85, 87.5, { byExposure: true })];
    }
    if (fv === "heavy_power_gap") {
      if (phase === "gpp") return [5, 5, progress("fv-gap-gpp", 72.5, 80, { byExposure: true })];
      if (phase === "power") return w <= Math.ceil(len / 2)
        ? [5, 4, progress("fv-gap-pow1", 80, 85, { byExposure: true })]
        : [4, 3, progress("fv-gap-pow2", 85, 90, { byExposure: true })];
      return base ? [4, 3, progress("fv-gap-speed", 80, 85, { byExposure: true })]
        : [3, 3, progress("fv-gap-conv", 85, 90, { byExposure: true })];
    }
    if (fv === "reactive_stiffness") {
      if (phase === "gpp") return [4, 6, progress("fv-ssc-gpp", 70, 77.5, { byExposure: true })];
      if (phase === "power") return w <= Math.ceil(len / 2)
        ? [5, 5, progress("force-speed-volume", 77.5, 85, { byExposure: true })]
        : [3, 3, progress("force-speed-heavy", 85, 92.5, { byExposure: true })];
      return base ? [4, 4, progress("fv-ssc-speed", 80, 85, { byExposure: true })]
        : [3, 3, progress("conversion-squat", 85, 90, { byExposure: true })];
    }
    if (fv === "structural_foundation") {
      if (phase === "gpp") return [4, 8, progress("fv-found-gpp", 65, 72.5, { byExposure: true })];
      if (phase === "power") return [4, 6, progress("fv-found-pow", 75, 82.5, { byExposure: true })];
      return base ? [4, 5, progress("fv-found-speed", 77.5, 82.5, { byExposure: true })]
        : [3, 4, progress("fv-found-conv", 80, 85, { byExposure: true })];
    }
    if (fv === "peak_undulating") {
      if (phase === "gpp") return [4, 5, progress("fv-peak-gpp", 75, 82.5, { byExposure: true })];
      if (phase === "power") return w % 2 === 1
        ? [4, 3, progress("fv-peak-heavy", 85, 90, { byExposure: true })]
        : [4, 4, progress("fv-peak-power", 80, 85, { byExposure: true })];
      return base ? [4, 3, progress("fv-peak-speed", 80, 85, { byExposure: true })]
        : [3, 2, progress("fv-peak-conv", 85, 90, { byExposure: true })];
    }
    if (phase === "gpp") return [5, 10, progress("reserve-volume", 62.5, 75, { byExposure: true })];
    if (phase === "power") {
      const pivot = Math.ceil(len / 2);
      if (w > pivot) return [3, 3, progress("force-speed-heavy", 85, 92.5, { byExposure: true })];
      return [5, 5, progress("force-speed-volume", 77.5, 85, { byExposure: true })];
    }
    return base ? [5, 5, progress("speed-box", 77.5, 85, { byExposure: true })] : [3, 3, progress("conversion-squat", 85, 90, { byExposure: true })];
  }
  function compareHistory(s, row, context) {
    return (s.trainingHistory || []).filter((h) => h.exerciseId === row.liftId && h.mode === prescriptionMode(row) && h.unit === row.unit
      && (h.phase === context.phase || row.liftId === "weighted_pullup") && h.policyKey === row.policy.key && h.date < context.date
      && !h.deload && !h.pain && (!(s.exerciseResets || {})[row.liftId] || h.time > s.exerciseResets[row.liftId]))
      .sort((a, b) => b.date.localeCompare(a.date) || String(b.time).localeCompare(String(a.time)))[0];
  }
  function calibration(s, row, context) {
    const reset = (s.exerciseResets || {})[row.liftId];
    const recorded = (s.trainingHistory || []).filter((h) => h.exerciseId === row.liftId && h.unit === row.unit
      && h.date < context.date && !h.pain && !h.deload && h.mode !== "cluster15" && h.quality !== false
      && !h.impaired && h.rpe <= 8 && n(h.weight) != null && h.weight >= 0 && h.reps > 0 && (!reset || h.time > reset))
      .sort((a, b) => b.date.localeCompare(a.date) || String(b.time).localeCompare(String(a.time)))[0];
    const input = (s.liftCalibrations || {})[row.liftId];
    if (input && (!reset || input.time > reset) && (!recorded || String(input.time) > String(recorded.time))) {
      return { ...input, source: "档案同动作工作组" };
    }
    return recorded ? { ...recorded, rir: recorded.firstRir ?? 10 - recorded.rpe, source: "同动作完成记录 " + recorded.date } : null;
  }
  // Coach priors for a first working set, not population norms or measured maxes.
  // Each ratio is direct, one hop only, on the destination's displayed equipment unit.
  const LOAD_PRIORS = {
    back_squat: [["front_squat", 1.05], ["box_squat", .90], ["deadlift", .68]],
    deadlift: [["back_squat", .95], ["rdl", 1.08]],
    bench_press: [["incline_bench", 1.05], ["ohp", 1.40]],
    ohp: [["bench_press", .53], ["push_press_behind_neck", .62]],
    box_squat: [["back_squat", .85]], front_squat: [["back_squat", .75], ["box_squat", .72]],
    pause_squat: [["back_squat", .86], ["front_squat", 1.05]],
    zercher_squat: [["back_squat", .68], ["front_squat", .88]],
    rack_quarter_squat: [["back_squat", .88], ["box_squat", .85]], quarter_squat: [["back_squat", .80], ["box_squat", .78]],
    split_quarter_squat: [["back_squat", .68]], goblet_squat: [["back_squat", .25], ["deadlift", .18]],
    /* 单侧下肢默认采用杠铃总重（kg总重）：结合文献（Andersen 2014 / Ebben 2008 / Appleby 2019）与教练基准（背蹲155时4×4登阶100、保加利亚蹲80，对应普列平84%） */
    weighted_step_up: [["back_squat", .77], ["front_squat", .96]],
    bulgarian_split_squat: [["back_squat", .615], ["front_squat", .78]],
    split_squat: [["back_squat", .65], ["front_squat", .82]],
    reverse_lunge: [["back_squat", .58], ["front_squat", .74]],
    lateral_step_up: [["back_squat", .56], ["front_squat", .70]],
    barbell_lateral_lunge: [["back_squat", .48], ["front_squat", .62]],
    cossack_squat: [["back_squat", .40], ["front_squat", .52]],
    /* 哑铃单侧降阶动作（按每手 kg/手 记录） */
    db_step_up: [["back_squat", .16], ["weighted_step_up", .21], ["front_squat", .20]],
    db_bulgarian_split_squat: [["back_squat", .155], ["bulgarian_split_squat", .25], ["front_squat", .185]],
    db_split_squat: [["back_squat", .16], ["split_squat", .25]],
    db_reverse_lunge: [["back_squat", .14], ["reverse_lunge", .24]],
    db_cossack_squat: [["back_squat", .14], ["cossack_squat", .35]],
    lateral_lunge: [["back_squat", .14], ["barbell_lateral_lunge", .30]],
    walking_lunge: [["back_squat", .13]],
    rdl: [["deadlift", .72], ["back_squat", .635]], single_leg_rdl: [["rdl", .22], ["deadlift", .15], ["back_squat", .15]],
    pause_deadlift: [["deadlift", .86], ["back_squat", .95]],
    rack_pull: [["deadlift", 1.08], ["back_squat", 1.15]],
    good_morning: [["deadlift", .42], ["rdl", .58], ["back_squat", .48]],
    hip_thrust: [["deadlift", .80], ["back_squat", .72]], kb_deadlift: [["deadlift", .26], ["back_squat", .25]],
    leg_curl: [["deadlift", .22], ["back_squat", .22]], standing_calf_raise: [["back_squat", .15]], seated_calf_raise: [["back_squat", .13]],
    incline_bench: [["bench_press", .77], ["ohp", 1.15]], db_bench: [["bench_press", .38], ["ohp", .52]],
    pause_bench: [["bench_press", .90], ["ohp", 1.35]],
    db_shoulder_press: [["ohp", .38], ["bench_press", .24]],
    db_deadbug_press: [["bench_press", .16], ["ohp", .22]], weighted_pushup: [["bench_press", .15]],
    landmine_press: [["ohp", .42], ["bench_press", .22]], landmine_lateral_press: [["ohp", .38], ["bench_press", .20]],
    explosive_landmine_press: [["ohp", .36], ["bench_press", .18]],
    power_clean: [["hang_power_clean", .93], ["power_snatch", 1.06], ["back_squat", .42], ["deadlift", .36]],
    power_snatch: [["power_clean", .60], ["hang_power_clean", .60], ["back_squat", .30]], hang_power_clean: [["power_clean", .82], ["back_squat", .36]],
    hang_snatch: [["power_snatch", .92], ["power_clean", .55], ["hang_power_clean", .58], ["back_squat", .28]],
    snatch_pull: [["power_snatch", 1.08], ["power_clean", .72], ["deadlift", .48]],
    eccentric_split_squat: [["back_squat", .12], ["db_split_squat", .80]], iso_soleus_hold: [["back_squat", .12], ["seated_calf_raise", .90]],
    mid_thigh_pull: [["power_clean", 1.0], ["deadlift", .62], ["back_squat", .60]], clean_pull: [["power_clean", 1.05], ["deadlift", .58]],
    /* 杠铃高拉：与高翻同一1RM基准（1:1），3×5与高翻同负荷、3×3等低次数处方在高翻基础上+2.5 kg */
    high_pull: [["power_clean", 1.0], ["hang_power_clean", 1.0], ["back_squat", .42], ["deadlift", .36]],
    mid_thigh_jump: [["power_clean", .35], ["back_squat", .20]],
    barbell_squat_jump: [["back_squat", .27]], kb_swing: [["deadlift", .16], ["back_squat", .15], ["power_clean", .20]],
    kb_clean: [["power_clean", .22], ["hang_power_clean", .24], ["deadlift", .14], ["back_squat", .15]],
    db_snatch: [["power_snatch", .35], ["power_clean", .19], ["deadlift", .10]],
    push_press_behind_neck: [["push_press", .86], ["ohp", .96], ["bench_press", .47]],
    push_press: [["push_press_behind_neck", .88], ["ohp", .96], ["bench_press", .49]],
    rocket_push: [["push_press_behind_neck", .75], ["ohp", .70], ["bench_press", .38]],
    split_jerk: [["push_press_behind_neck", .89], ["ohp", 1.0], ["power_clean", .66], ["bench_press", .50]],
    lat_pulldown: [["pull-system", .72], ["barbell_row", .73]], barbell_row: [["pull-system", .68], ["db_row", 1.75]],
    cable_row: [["pull-system", .68], ["barbell_row", .92], ["db_row", 1.85]],
    straight_arm_pulldown: [["pull-system", .28], ["lat_pulldown", .38]],
    db_row: [["barbell_row", .37], ["pull-system", .30]], face_pull: [["pull-system", .15], ["lat_pulldown", .24]],
    pallof_press: [["lat_pulldown", .16], ["bench_press", .11]],
    half_kneeling_chop: [["lat_pulldown", .22], ["bench_press", .15]],
    landmine_rotation: [["ohp", .32], ["bench_press", .17]],
    farmers_carry: [["deadlift", .28], ["back_squat", .30]],
    suitcase_carry: [["deadlift", .22], ["back_squat", .24]],
    bird_dog_row: [["db_row", .65], ["pull-system", .18]],
  };
  const BODY_LOAD = new Set(["pullup", "pushup", "nordic_curl", "copenhagen", "step_up", "inverted_row", "dead_bug", "side_plank", "plank", "bear_crawl", "hip_airplane", "hollow_hold", "body_saw", "ab_wheel", "hanging_leg_raise", "partner_band_iso", "band_pull_apart"]);
  const LIGHT_BARS = new Set(["power_clean", "hang_power_clean", "power_snatch", "hang_snatch", "split_jerk", "push_press", "push_press_behind_neck", "rocket_push", "barbell_squat_jump", "mid_thigh_jump", "cossack_squat"]);
  const BALLISTIC_LIGHT = new Set(["barbell_squat_jump", "mid_thigh_jump", "kb_swing", "kb_clean", "db_snatch", "rocket_push", "explosive_landmine_press"]);
  const increment = (id, u) => ex(id)?.equip.includes("mb") || u === "kg/手" ? 1 : 2.5;
  function cleanBenchmark(s) {
    const floor = !(s.exerciseHolds || []).includes("power_clean") ? measured(s, "power_clean") : null;
    const hang = !(s.exerciseHolds || []).includes("hang_power_clean") ? measured(s, "hang_power_clean") : null;
    const preferHang = s.cleanVariant === "hang" || (!s.cleanVariant && s.olyFocus === "hang_clean");
    const pick = preferHang ? (hang || floor) : (floor || hang);
    const useHang = preferHang ? !!hang : !floor && !!hang;
    return pick ? { value: pick, useHang, anchorId: useHang ? "hang_power_clean" : "power_clean" } : null;
  }
  function directEstimate(s, id, context) {
    const test = measured(s, id);
    if (test) return { value: test, method: "measured", basis: "本动作实测1RM" };
    const ref = calibration(s, { liftId: id, unit: unit(id) }, context);
    if (!ref || !(ref.weight > 0) || ref.reps > 10 || ref.rir > 4 || unit(id) === "kg减载" || BODY_LOAD.has(id) || ex(id)?.equip.includes("mb")) return null;
    return { value: ref.weight * (1 + (ref.reps + (ref.rir ?? 2)) / 30), method: "same", basis: ref.source + "估算e1RM" };
  }
  function pullSystem(s) {
    const bw = n(s.weight), reps = n(s.pullupLoadReps), load = n(s.pullupLoad), bodyReps = n(s.pullup);
    if (!(bw > 0)) return null;
    if (load > 0 && reps >= 1 && reps <= 10 && (!s.exerciseResets?.weighted_pullup || measuredPullIsCurrent(s)) && !(s.exerciseHolds || []).includes("weighted_pullup"))
      return { value: (bw + load) * (1 + reps / 30), label: "负重引体总负荷" };
    if (bodyReps >= 3 && !(s.exerciseHolds || []).includes("pullup")) return { value: bw * (1 + Math.min(10, bodyReps) / 30), label: "自重引体总负荷" };
    return null;
  }
  function estimate(s, id, context) {
    const own = directEstimate(s, id, context);
    if (own) return own;
    if (id === "power_snatch") {
      // 教练默认：高抓1RM缺测时 = 高翻1RM × 60%（按主选变式优先，否则地面高翻优先、其次悬垂高翻）。
      const cb = cleanBenchmark(s);
      if (cb) return { value: cb.value * SNATCH_FROM_CLEAN, method: "derived", basis: "默认高抓1RM＝" + (cb.useHang ? "悬垂" : "地面") + "高翻1RM×60%", anchorId: cb.anchorId };
    }
    if (id === "high_pull") {
      // 杠铃高拉负荷基准与高翻完全一致（3×5取同负荷，3×3等低次数处方在高翻基础上+2.5 kg）。
      const cb = cleanBenchmark(s);
      if (cb) return { value: cb.value, method: "derived", basis: "杠铃高拉基准＝" + (cb.useHang ? "悬垂" : "地面") + "高翻1RM（同负荷或+2.5 kg）", anchorId: cb.anchorId };
    }
    for (const [source, ratio] of LOAD_PRIORS[id] || []) {
      if ((s.exerciseHolds || []).includes(source)) continue;
      const anchor = source === "pull-system" ? pullSystem(s) : directEstimate(s, source, context);
      if (anchor) return { value: anchor.value * ratio, method: "related", basis: "由" + (anchor.label || ex(source).name) + "推算e1RM", anchorId: source };
    }
    return null;
  }
  function lightStart(s, id, target) {
    const equip = ex(id)?.equip || [], bw = n(s.weight), level = profile(s).level;
    if (BODY_LOAD.has(id) || id === "weighted_pushup" || id === "weighted_pullup") return [0, "自重起步"];
    if (id === "assisted_pullup") return [bw > 0 ? Math.max(5, round(bw * ((n(s.pullup) || 0) < 2 ? .55 : .35), 2.5)) : 25, "保守减载起点；做不够就增加减载"];
    if (id === "lat_pulldown" && bw > 0) return [Math.max(5, round(bw * .22)), "无拉力测试，按体重轻量起步；器械刻度只用于同机比较"];
    if (equip.includes("mb")) return [2, "轻药球起步"];
    if (["landmine_press", "explosive_landmine_press", "landmine_lateral_press", "landmine_rotation"].includes(id)) return [0, "空地雷杠（0 kg杠端加片）"];
    if (equip.includes("db")) return [level > 0 && target >= 7 ? 5 : 3, "轻哑铃起步"];
    if (equip.includes("kb")) return [level > 0 ? 8 : 4, "轻壶铃起步"];
    if (equip.includes("barbell")) return [LIGHT_BARS.has(id) || level === 0 ? 10 : 20, "训练杠起步；用相同或更轻的训练杠验证"];
    return [["face_pull", "pallof_press", "half_kneeling_chop"].includes(id) ? 5 : 10, "器械轻量起步；同机使用最接近的低一档"];
  }
  function formatLoad(id, kg, u) {
    if (kg === 0 && ["landmine_press", "explosive_landmine_press", "landmine_lateral_press", "landmine_rotation"].includes(id)) return "空地雷杠（0 kg杠端加片）";
    if (kg === 0 && (BODY_LOAD.has(id) || u === "kg外加")) return "自重（0 kg外加）";
    return kg + " " + u;
  }
  function accessoryHistory(s, row, context) {
    if (!["aux", "core"].includes(row.kind) || row.policy.openingWeight != null) return null;
    const reset = s.exerciseResets?.[row.liftId];
    return (s.trainingHistory || []).filter((h) => h.exerciseId === row.liftId && h.unit === row.unit && h.date < context.date
      && !h.pain && !h.deload && n(h.nextWeight) != null && (!reset || h.time > reset))
      .sort((a, b) => b.date.localeCompare(a.date) || String(b.time).localeCompare(String(a.time)))[0];
  }
  /* 普列平表（Prilepin）：强度带 → 每组次数、最佳总次数与总次数范围。
     用途：1）中腿拉以 3×3 = 150% 悬垂高翻1RM 为基线反推极限再取目标组次负荷；
           2）单侧下肢（杠铃负重登阶、保加利亚蹲等）与全部负重动作在设定或调整组次时统一按普列平强度带平滑换算负荷。 */
  const PRILEPIN = [
    { lo: 90, hi: 95, reps: [1, 2], opt: 7, range: [4, 10], label: "≥90%（1–2次/组，总4–10，最佳7）" },
    { lo: 80, hi: 90, reps: [2, 4], opt: 15, range: [10, 20], label: "80–90%（2–4次/组，总10–20，最佳15）" },
    { lo: 70, hi: 80, reps: [3, 6], opt: 18, range: [12, 24], label: "70–80%（3–6次/组，总12–24，最佳18）" },
    { lo: 55, hi: 70, reps: [5, 12], opt: 24, range: [18, 36], label: "55–70%（容量强度带，总18–36，最佳24）" },
  ];
  function prilepin(sets, reps) {
    const total = sets * reps, fits = (z) => reps >= z.reps[0] && reps <= z.reps[1];
    // 先找每组次数与总次数都符合的最高强度带；群聚单次（reps=1）等少次数方案允许落在更低强度带；高次数或总次数>24进入平滑容量强度带。
    const zone = PRILEPIN.find((z) => fits(z) && total <= z.range[1])
      || PRILEPIN.find((z) => reps <= z.reps[1] && total <= z.range[1])
      || PRILEPIN.filter((z) => reps <= z.reps[1]).pop() || PRILEPIN[PRILEPIN.length - 1];
    let pct;
    if (zone === PRILEPIN[3]) {
      pct = Math.max(52.5, Math.min(70, 70 - Math.max(0, total - 22) * .5 - Math.max(0, reps - 8) * 1.5));
    } else {
      const mid = (zone.lo + zone.hi) / 2;
      const raw = total <= zone.opt
        ? mid + (zone.hi - mid) * Math.min(1, (zone.opt - total) / (zone.opt - zone.range[0]))
        : mid - (mid - zone.lo) * Math.min(1, (total - zone.opt) / (zone.range[1] - zone.opt));
      pct = reps > 6 ? Math.max(52.5, raw - (reps - 6) * 2) : raw;
    }
    return { pct: Math.round(pct * 10) / 10, total, zone };
  }
  const MTP_BASE_PCT = 150; // 中腿拉 3×3 = 150% 悬垂高翻1RM（教练默认）
  const HANG_FROM_FLOOR = .82; // 缺悬垂高翻实测时由地面高翻推算（与 LOAD_PRIORS 同一保守系数）
  const SNATCH_FROM_CLEAN = .60; // 高抓1RM缺测时默认 = 高翻1RM × 60%
  function hangAnchor(s) {
    const hang = measured(s, "hang_power_clean");
    if (hang) return { value: hang, basis: "悬垂高翻实测1RM", estimated: false };
    const floor = measured(s, "power_clean");
    if (floor) return { value: round(floor * HANG_FROM_FLOOR, .5), basis: "悬垂高翻缺测：地面高翻1RM×82%推算", estimated: true };
    return null;
  }
  function anchorMax(s, lift) {
    return lift === "hang_power_clean" ? hangAnchor(s)?.value || null : measured(s, lift);
  }
  const MTP_POLICY = /^(mid-thigh-traditional|cluster|coach-\d+x\d+)$/;
  function midThighOpening(s, id, sets, reps, policy, context, resetIndex = false) {
    if (!context?.midThighCleanOpening || id !== "mid_thigh_pull" || !policy || !MTP_POLICY.test(policy.key)) return policy;
    const cluster = policy.key === "cluster";
    const base = prilepin(3, 3), scheme = cluster ? prilepin(15, 1) : prilepin(sets, reps);
    const ratio = scheme.pct / base.pct, span = policy.start != null && policy.cap != null ? policy.cap - policy.start : 10;
    const mode = cluster ? "cluster15" : sets + "x" + reps, index = resetIndex ? 0 : policy.index || 0;
    const info = { basePct: MTP_BASE_PCT, baseZonePct: base.pct, schemePct: scheme.pct, zone: scheme.zone.label, total: scheme.total, mode };
    const anchor = hangAnchor(s);
    if (anchor) {
      const r1 = (x) => Math.round(x * 10) / 10;
      // 3×3 起点 150%；其他组次 = 150% × 普列平(本组次)/普列平(3×3)，推进步长同比例缩放。
      return { ...policy, key: "mid-thigh-" + mode + "-hang", referenceLift: "hang_power_clean", referenceLabel: "悬垂高翻1RM", index,
        start: r1(MTP_BASE_PCT * ratio), cap: r1((MTP_BASE_PCT + span) * ratio), step: Math.round(2.5 * ratio * 100) / 100, prilepin: info };
    }
    if (measured(s, "mid_thigh_pull")) {
      // 无高翻测试但有中腿拉实测：直接把实测值当作基线极限，按普列平取本组次负荷。
      return { ...policy, key: "mid-thigh-" + mode + "-own", index, start: scheme.pct, cap: Math.min(100, scheme.pct + span), step: 2.5, prilepin: { ...info, own: true } };
    }
    return policy;
  }
  function prilepinCue(q, e) {
    const pr = q.prilepin;
    if (!pr || !e) return "";
    if (pr.general) {
      return "；普列平定重：" + pr.mode.replace("x", "×") + "（总" + pr.total + "次）取基准" + pr.schemePct + "%（" + pr.zone + "）";
    }
    const baseline = pr.own ? e.value : e.value * pr.basePct / pr.baseZonePct;
    return "；普列平反推：" + (pr.own ? "中腿拉实测1RM " + Math.round(baseline * 10) / 10 + " kg作基线极限"
      : "3×3=" + pr.basePct + "%悬垂高翻（" + Math.round(e.value * pr.basePct / 10) / 10 + " kg）≈普列平" + pr.baseZonePct + "%强度 → 中腿拉基线极限≈" + Math.round(baseline * 10) / 10 + " kg")
      + "；本处方" + (pr.mode === "cluster15" ? "群聚1×15" : pr.mode.replace("x", "×")) + "（总" + pr.total + "次）取" + pr.schemePct + "%基线（" + pr.zone + "）";
  }
  function plannedLoad(s, row, context, keepForecast) {
    const id = row.liftId, q = row.policy, power = row.kind === "power", step = increment(id, row.unit);
    const ref = calibration(s, row, context), referenceMax = q.referenceLift && anchorMax(s, q.referenceLift);
    // If the coach has since cleared the clean test, keep the saved denominator rather than relabeling a pull max as a clean max.
    const cleanMax = referenceMax || (q.referenceLift && row.loadEstimate?.method === "anchor" && row.rm);
    const anchorBasis = q.referenceLift === "hang_power_clean" ? (hangAnchor(s)?.basis || "悬垂高翻1RM") + "（中腿拉3×3=150%基线）" : "高翻实测1RM（中腿拉开把基准）";
    const e = q.referenceLift ? cleanMax ? { value: cleanMax, method: "anchor", basis: anchorBasis, anchorId: q.referenceLift } : null
      : estimate(s, id, context);
    const h = compareHistory(s, row, context);
    const carry = accessoryHistory(s, row, context);
    const level = profile(s).level;
    const provisional = !e || e.method === "related";
    const targetRpe = context.drop ? 6 : power ? (row.struct.type === "cluster" ? 8 : 7) : q.openingWeight == null && provisional && (!e || level === 0) ? 7 : 8;
    const nominal = q.start == null ? null : Math.min(q.cap, q.start + (q.index || 0) * (q.step ?? 2.5));
    const bonus = q.bonusKg || 0;
    const asKg = (pct) => Math.max(step, round(e.value * pct / 100 + bonus, step));
    const baseline = lightStart(s, id, targetRpe);
    let kg, basis;
    if (q.openingWeight != null) { kg = q.openingWeight; basis = q.openingSource; }
    else if (e && nominal != null) { kg = asKg(nominal); basis = e.basis; }
    else if (e?.method === "measured" || e?.method === "derived" && !ref || e?.method === "related" && !ref) {
      const prPct = prilepin(row.struct.sets, row.repMin).pct;
      const fraction = BALLISTIC_LIGHT.has(id) ? .60 * Math.min(1, prPct / prilepin(3, 3).pct) : power ? Math.min(.80, prPct / 100) : prPct / 100;
      kg = asKg(fraction * 100);
      basis = e.basis;
    } else if (ref) {
      const ratio = Math.min(1, (30 + ref.reps + (ref.rir ?? 2)) / (30 + row.repMin + 10 - targetRpe));
      kg = row.unit === "kg减载" ? ref.weight + (ratio < 1 ? step : 0)
        : ratio === 1 ? ref.weight : Math.min(ref.weight, Math.max(ref.weight > 0 ? Math.min(step, ref.weight) : 0, round(ref.weight * ratio, step)));
      basis = ref.source;
    } else [kg, basis] = baseline;
    const scale = (v) => !context.drop ? v : row.unit === "kg减载" ? v + step : Math.max(v > 0 ? Math.min(step, v) : 0, round(v * .9, step));
    const use = carry && (!h || carry.date > h.date || carry.date === h.date && carry.time > h.time) ? carry : h;
    let pct = null, current = kg;
    if (use) {
      if (use === h && nominal != null && e && h.nextPct != null && !h.impaired && (e.method === "measured" || Math.abs((h.rmAtFeedback ?? e.value) - e.value) < .001)) {
        pct = Math.min(q.gate ? q.cap : nominal, h.nextPct);
        current = asKg(pct);
      } else {
        current = use.nextWeight;
        if (use !== h && row.repMin > (use.nextReps || use.reps)) current = row.unit === "kg减载" ? current + step : Math.max(0, Math.min(current, round(current * (30 + (use.nextReps || use.reps)) / (30 + row.repMin), step)));
      }
    } else if (e && nominal != null && basis === e.basis) {
      pct = q.gate ? q.start : nominal;
      if (power && e.method !== "measured" && e.method !== "anchor" && e.method !== "derived") {
        const cap = e.method === "same" ? ref.weight / e.value * 100 : q.gate ? 65 : 75;
        pct = Math.min(pct, cap);
      }
      current = asKg(pct);
    }
    const plannedWeight = keepForecast && row.plannedWeight != null ? row.plannedWeight : scale(kg), weight = scale(current);
    const loadEstimate = keepForecast ? row.loadEstimate : e && q.openingWeight == null ? { ...e, value: Math.round(e.value * 10) / 10 } : null;
    const forecastSource = keepForecast && row.plannedSource ? row.plannedSource : basis;
    const bonusText = bonus > 0 ? "（+" + bonus + " kg）" : "";
    const target = nominal != null && loadEstimate ? "目标 " + pctLabel(nominal) + (loadEstimate.method === "anchor" ? " " + (q.referenceLabel || "高翻实测1RM") + " · " : loadEstimate.method === "measured" ? " 实测1RM · " : loadEstimate.method === "derived" ? (id === "high_pull" ? " 高翻1RM基准" + bonusText + " · " : " 默认1RM（高翻×60%） · ") : " e1RM" + bonusText + " · ") : "";
    const cue = (e?.method === "anchor" && !use ? "；先用热身组验证，技术或速度下降就减重" : provisional && !use ? "；估算或轻量起点，首组按目标RPE和动作质量校准" : "") + (q.gate ? "；加重前须确认技术和功率损失≤5%" : power ? "；输出或技术变差即停" : "") + prilepinCue(q, e);
    return { weight, plannedWeight, rm: e && q.openingWeight == null ? e.value : null, loadEstimate, plannedPct: nominal, workingPct: pct,
      source: use ? "同动作反馈 " + use.date : basis, plannedSource: forecastSource,
      intensity: target + "计划首组 " + formatLoad(id, plannedWeight, row.unit) + (weight !== plannedWeight ? " · 当前首组 " + formatLoad(id, weight, row.unit) : "")
        + " · 目标RPE " + targetRpe + (power && weight !== plannedWeight ? "（未获许可不追目标）" : "") + (q.fixedRir && targetRpe === 8 ? "；首组留1–2次，后组不力竭" : "") + cue,
      targetRpe, loadCue: context.drop ? "；减量课不推进" : "" };
  }
  function loadFor(s, row, context, keepForecast) {
    if (modernLoad(context.loadModel)) return plannedLoad(s, row, context, keepForecast);
    const q = row.policy, test = measured(s, row.liftId), h = compareHistory(s, row, context);
    const step = row.unit === "kg/手" ? 1 : 2.5;
    const reference = calibration(s, row, context);
    // Submaximal data can estimate a max for a slow strength lift, not for an Olympic lift or power output.
    const rm = test || (row.kind === "strength" && q.start != null && reference?.reps <= 6 && (reference.rir ?? 2) <= 3
      ? reference.weight * (1 + (reference.reps + (reference.rir ?? 2)) / 30) : null);
    const kg = (p) => rm && p != null ? round(rm * p / 100, step) || null : null;
    const nominal = q.start == null ? null : Math.min(q.cap, q.start + (q.index || 0) * 2.5);
    const workingPct = q.start == null ? null : h && h.nextPct != null
      ? Math.min(q.gate ? q.cap : nominal, h.nextPct) : q.gate ? q.start : nominal;
    const rirGoal = q.fixedRir ? "首组留1–2次（RIR 1–2），后组不力竭" : row.kind === "power" ? "轻起步，按本动作速度定重" : "逐级试重，保留约2次余量";
    let base = q.openingWeight ?? kg(nominal), baseSource = q.openingSource || (test ? "本动作实测1RM " + test + " kg" : rm ? reference.source + "估算1RM" : "");
    if (base == null && q.start == null && test && row.unit !== "kg减载") base = kg(row.repMin <= 3 ? 85 : row.repMin <= 5 ? 77.5 : row.repMin <= 8 ? 70 : 62.5);
    if (base == null && reference) {
      const reserve = Math.max(0, reference.rir ?? 2);
      const ratio = Math.min(1, (30 + reference.reps + reserve) / (30 + row.repMin + 2));
      base = row.unit === "kg减载" ? (ratio < 1 ? reference.weight + step : reference.weight)
        : row.kind === "power" && reference.weight < step ? reference.weight
          : round(reference.weight * (row.kind === "power" ? Math.min(ratio, .9) : ratio), step);
      baseSource = reference.source;
    }
    if (base == null && ["pullup", "pushup", "nordic_curl", "copenhagen", "step_up"].includes(row.liftId)) { base = 0; baseSource = "自重起步"; }
    let weight = h ? (h.nextPct == null || rm == null || h.impaired ? h.nextWeight : kg(workingPct)) : q.gate && q.start != null ? kg(workingPct) ?? base : base;
    const reduce = (v) => !context.drop || v == null ? v : row.unit === "kg减载" ? v + step : round(v * .9, step);
    const plannedWeight = reduce(base);
    weight = reduce(weight);
    const show = (v) => v === 0 && (row.unit === "kg外加" || baseSource === "自重起步") ? "自重（0 kg外加）" : v + " " + row.unit;
    const quality = q.gate ? "；加重前须确认功率损失≤5%" : row.kind === "power" ? "；输出或技术变差即停" : "";
    const target = nominal == null ? "" : "目标 " + pctLabel(nominal) + " 本动作1RM · ";
    const output = plannedWeight == null && weight == null ? "待校准：缺本动作负荷记录；" + rirGoal :
      (plannedWeight != null ? "计划首组 " + show(plannedWeight) : "") + (weight !== plannedWeight && weight != null ? " · 当前首组 " + show(weight) : "") +
      (q.gate && weight !== plannedWeight ? "（未获许可不追目标）" : "") + (q.fixedRir ? "；" + rirGoal : "");
    return { weight, plannedWeight, source: h ? "同动作同处方反馈 " + h.date : baseSource || "待录入同动作数据",
      plannedPct: nominal, workingPct, rm, intensity: target + output + quality,
      targetRpe: context.drop ? 6 : row.kind === "power" ? (row.struct.type === "cluster" ? 8 : 7) : 8,
      loadCue: (context.drop ? "；减量课 RPE≤6–7，不推进" : "") };
  }
  function repDose(row) {
    const st = row.struct;
    if (st.type === "cluster") return "1×15（15个单次）";
    const reps = row.repMax > row.repMin ? row.repMin + "–" + row.repMax : st.reps;
    return st.sets + "×" + reps + (row.perSide ? "/侧" : "");
  }
  function applyLoad(s, row, context, keepForecast = false) {
    Object.assign(row, loadFor(s, row, context, keepForecast));
    if (row.repMax > row.repMin && row.weight != null && !context.drop) {
      const h = compareHistory(s, row, context) || (modernLoad(context.loadModel) ? accessoryHistory(s, row, context) : null);
      if (h && h.nextReps != null) row.intensity += " · 目标每组" + Math.max(row.repMin, Math.min(row.repMax, h.nextReps)) + "次";
    }
    row.dose = repDose(row);
    row.note = row.baseNote + row.loadCue;
    row.rest = row.struct.type === "cluster" ? clusterRest(row.struct.intraRest) : row.kind === "aux" ? "≥2 min" : "≥5 min";
    return row;
  }
  const clusterRest = (sec) => "单次间歇默认" + (sec || 15) + " s；实时心率高于个人上限时每次+5 s（≤45 s）至回落，输出或技术下降即停";
  function lift(s, id, group, kind, sets, reps, policy, context, opts = {}) {
    const e = ex(id), perSide = !!opts.perSide;
    const st = struct(Math.max(1, Math.round(sets * (1 - context.drop))), reps);
    const baseNote = e.cues + (opts.note ? "；" + opts.note : "");
    const row = { id: context.date + "-" + id + (opts.segment ? "-" + opts.segment : ""), segment: opts.segment, exerciseId: id, liftId: id, name: e.name, kind, g: group, group,
      struct: st, repMin: reps, repMax: opts.max || reps, unit: unit(id), perSide, baseNote,
      policy: midThighOpening(s, id, sets, reps, policy, context),
      traditional: { struct: { ...st }, policy }, deload: !!context.drop,
      olySwitch: kind === "power" && DUAL.includes(id) && !context.drop && profile(s).skills === "advanced",
      modeSource: "default", status: "planned", alt: opts.alt || { down: [], up: [] } };
    return applyLoad(s, row, context);
  }
  function simple(id, kind, group, dose, intensity, rest, note) {
    const device = id === "rowing" ? "低阻力档" : id === "air_bike" ? "风阻随踩踏速度变化" : id === "jump_rope" ? "轻绳" : "自重";
    return { exerciseId: id, name: ex(id).name, kind, group, g: group, dose, plannedWeight: 0, weight: 0, unit: "kg外加",
      intensity: device + " · 0 kg外加 · " + intensity, rest, note: note || ex(id).cues, status: "planned", plannedSource: "无额外负重" };
  }
  function auditPullVolume(rows, bodyMass, totalRM) {
    if (!(bodyMass > 0) || !(totalRM > 0)) return;
    // Prilepin is a historical competition-lift reference, not a validated pull-up dose.
    // Use the bands as soft fatigue flags and do not rewrite the coach's personal template.
    const bands = [{ floor: 90, max: 10 }, { floor: 80, max: 20 }, { floor: 70, max: 24 }, { floor: 55, max: 30 }];
    const blocks = new Map();
    for (const r of rows.filter((row) => row.liftId === "weighted_pullup" && row.plannedWeight != null)) {
      const pct = 100 * (bodyMass + r.plannedWeight) / totalRM;
      const band = bands.find((b) => pct >= b.floor);
      if (band) blocks.set(band, [...(blocks.get(band) || []), r]);
      r.estimatedTotalPct = pct;
      const cue = "；含体重的估算计划强度约" + Math.round(pct) + "%（不是实测1RM百分比）";
      r.note += cue;
      r.baseNote += cue;
    }
    for (const [band, parts] of blocks) if (parts.reduce((sum, r) => sum + r.struct.sets * r.struct.reps, 0) > band.max) {
      for (const r of parts) {
        r.policy = { ...r.policy, holdIncrease: true };
        const cue = "；该强度带容量偏高（普列平举重表仅作警示），先减组或减重，不自动加重";
        r.note += cue;
        r.baseNote += cue;
      }
    }
  }
  function measuredPullIsCurrent(s) { return s.testDate && s.testDate >= s.exerciseResets.weighted_pullup.slice(0, 10); }
  function buildDay(s, c, p, slot, phase, w, len, week, block, stableSquat, exposures, bp) {
    const { type, date, match, special } = slot;
    const heavySpecial = special.some((x) => /高|大/.test(x.level || ""));
    const jumpLoad = n(s.jumpContacts) || 0;
    const matchMins = n(s.matchMinutes) || 0;
    const drop = Math.max(block.drop, match <= 2 ? (match === 1 ? .50 : .30) : 0,
      p.ready !== "normal" || (heavySpecial && type !== "core") ? .30 : 0,
      type === "elastic" && (jumpLoad >= 160 || matchMins >= 75 || c.specHours >= 14) ? .30 : 0,
      p.level === 0 && ["lower", "lowerUnilateral", "elastic"].includes(type) ? .25 : 0);
    const context = { phase, week: w, date, drop, loadModel: VERSION, midThighCleanOpening: true, clusterRest: c.clusterGen?.rest || 15 };
    const T = s.typingAdjust || null;
    const fv = bp?.fvMode || "balanced";
    const chain = bp?.chainBias || "balanced";
    const vec = bp?.vectorBias || "balanced";
    const lever = bp?.leverProfile || "standard";
    const upperBal = bp?.upperBalance || "balanced";
    const custom = !!bp?.active;
    const wantClusterClean = (c.clusterGen?.lifts || []).some((k) => ["clean", "power_clean", "hang_power_clean"].includes(k));
    const wantClusterJerk = (c.clusterGen?.lifts || []).includes("push_press_behind_neck");
    const rows = [], warnings = [];
    const available = (ids) => {
      const hasSplitFamily = rows.some((r) => SPLIT_SQUAT_FAMILY.has(r.exerciseId));
      return ids.filter((id) => !rows.some((r) => r.exerciseId === id) && !(hasSplitFamily && SPLIT_SQUAT_FAMILY.has(id)) && allowed(id, s, c));
    };
    const add = (ids, group, kind, sets, reps, policy, opts) => {
      const choices = available(ids);
      if (!choices.length) return null;
      const id = choices[0];
      let policyForLift = id !== ids[0] && policy.start != null && !Object.hasOwn(TESTS, id)
        ? rir(policy.key + "-alternative", false) : policy;
      if (id === "mid_thigh_pull" && kind === "power") policyForLift = progress("mid-thigh-traditional", phase === "gpp" ? 80 : 75, 90, { byExposure: true });
      if (id === "high_pull" && kind === "power") policyForLift = progress("high-pull-clean", phase === "gpp" ? 80 : 75, phase === "gpp" ? 87.5 : 92.5, { byExposure: true, bonusKg: sets * reps <= 10 ? 2.5 : 0 });
      if (kind === "power" && phase !== "gpp" && !["mb_chest_pass", "mb_rotational_throw", "mb_lateral_bound_throw"].includes(id)) policyForLift = { ...policyForLift, gate: true };
      if (policyForLift.byExposure) {
        const key = [phase, id, midThighOpening(s, id, sets, reps, policyForLift, context).key].join("|");
        const previous = exposures.get(key);
        const index = !previous ? 0 : previous.index + (!drop && previous.week !== week ? 1 : 0);
        policyForLift = { ...policyForLift, index };
        if (!drop) exposures.set(key, { index, week });
      }
      const ownDown = (ex(id).down || []).filter((k) => allowed(k, s, c) && !(SPLIT_SQUAT_FAMILY.has(id) && SPLIT_SQUAT_FAMILY.has(k) && !k.startsWith("db_")));
      const poolDown = choices.slice(1).filter((k) => !(SPLIT_SQUAT_FAMILY.has(id) && SPLIT_SQUAT_FAMILY.has(k) && !k.startsWith("db_")));
      const r = lift(s, id, group, kind, sets, reps, policyForLift, context, { perSide: UNILATERAL.has(id), ...opts, alt: { down: [...new Set([...ownDown, ...poolDown])].slice(0, 3).map((k) => ex(k).name), up: [] } });
      rows.push(r);
      return r;
    };
    const core = (ids, group, dose) => {
      const id = available(ids)[0];
      if (!id) return;
      const setsCount = Math.max(1, Number(String(dose).split("×")[0]) || 2);
      if (id === "pallof_press" || id === "half_kneeling_chop") add([id], group, "core", setsCount, 8, rir("anti-rotation", false), { perSide: true, max: 10 });
      else if (id === "landmine_rotation") add([id], group, "core", setsCount, 6, rir("core-landmine", false), { perSide: true, max: 8 });
      else if (id === "bird_dog_row") add([id], group, "core", setsCount, 8, rir("core-birddog", false), { perSide: true, max: 10 });
      else if (id === "suitcase_carry") add([id], group, "core", setsCount, 10, rir("core-suitcase", false), { perSide: true, max: 12, note: "每侧稳步走10步（约15–20 m），躯干抗侧屈零倾斜" });
      else if (id === "farmers_carry") add([id], group, "core", setsCount, 12, rir("core-farmers", false), { max: 15, note: "双手稳步走12步（约20 m），肩胛下沉锁紧" });
      else rows.push(simple(id, "core", group, setsCount + "×" + (CORE_DOSE[id] || String(dose).split("×")[1] || "8/侧"), "保持躯干刚性，不力竭", "60–90 s"));
    };
    const dip = Math.max(1, Math.round(3 * (1 - drop)));
    const supplement = (keys, fallback, sets = 3) => {
      for (const k of keys) {
        const pool = FOCUS[k][2], regressions = FOCUS[k][3] || [];
        const choices = [...rotation(pool, (week - 1) % pool.length), ...regressions];
        const chosen = available(choices)[0];
        if (!chosen) continue;
        const group = "弱项补强 · " + FOCUS[k][0];
        if (chosen === "copenhagen") core([chosen], group, dip + "×20–30s/侧");
        else if (chosen === "hip_airplane") core([chosen], group, dip + "×5/侧");
        else if (chosen === "band_lateral_shuffle") rows.push(simple(chosen, "aux", group, sets + "×10步/侧", "低重心横移对抗，膝踝对齐脚尖", "60–90 s"));
        else if (chosen === "lateral_sled_drag") rows.push(simple(chosen, "aux", group, sets + "×12m/侧", "低重心额状面推进，步幅紧凑稳定", "90 s"));
        else if (CORE_DOSE[chosen] || ["pallof_press", "half_kneeling_chop", "landmine_rotation", "suitcase_carry", "farmers_carry", "bird_dog_row"].includes(chosen)) core([chosen], group, sets + "×" + (CORE_DOSE[chosen] || "8/侧"));
        else add(choices.filter((x) => !["band_lateral_shuffle", "lateral_sled_drag", "copenhagen", "hip_airplane"].includes(x)), group, "aux", sets, 8, rir("weak-" + k, false), { max: 10 });
        return;
      }
      if (fallback) add(rotation(fallback, (week - 1) % fallback.length), "辅助", "aux", sets, 8, rir("accessory", false), { max: 10 });
    };
    const plyo = () => {
      const pairs = [["jump_rope", "pogo_jump"], ["drop_jump", "bounds"], ["pogo_jump", "bounds"], ["drop_jump", "jump_rope"]];
      const preferred = pairs[(week - 1 + (type === "elastic" ? 0 : 2)) % pairs.length];
      const base = phase === "gpp" ? [...preferred, ...RESERVE_JUMPS.filter((id) => !preferred.includes(id))] : [...FAST_JUMPS, ...RESERVE_JUMPS];
      let jumpIds = base;
      if (drop >= .30 || jumpLoad >= 160 || match <= 2 || fv === "structural_foundation") jumpIds = base.filter((id) => ["pogo_jump", "jump_rope", "skater_jump", "box_jump", "broad_jump"].includes(id));
      const requested = phase === "gpp" ? 2 : 3;
      if (type === "lower" && phase === "gpp" && jumpIds.includes("pogo_jump")) {
        const tails = ["bounds", "drop_jump", "jump_rope"];
        jumpIds = ["pogo_jump", ...rotation(tails, (week - 1) % tails.length).filter((id) => jumpIds.includes(id))];
      }
      let ordered = phase === "gpp" || !jumpIds.length ? jumpIds : rotation(jumpIds, (week - 1 + (type === "elastic" ? 0 : 2)) % jumpIds.length);
      const sportJumps = p.sport === "football" ? ["bounds", "single_leg_hop", "skater_jump"]
        : p.sport === "volleyball" ? ["box_jump", "skater_jump", "pogo_jump"]
        : p.role === "inside" ? ["box_jump", "tuck_jump", "pogo_jump"] : [];
      const lead = type === "lower" ? (phase !== "gpp" && !drop && week % 2 === 0 ? ["tuck_jump", "pogo_jump"] : ["pogo_jump", "jump_rope"])
        : !drop && phase !== "gpp" && p.level > 0 ? (sportJumps.length && custom ? sportJumps : week % 2 ? ["single_leg_hop", "bounds"] : ["bounds", "single_leg_hop"]) : [];
      ordered = [...new Set([...lead.filter((id) => jumpIds.includes(id) && allowed(id, s, c)).slice(0, 1), ...ordered])];
      const typed = phase !== "gpp" && T ? T.jumps.filter((id) => jumpIds.includes(id) && allowed(id, s, c)) : [];
      if (typed.length) {
        const pick = typed[(week - 1) % typed.length];
        ordered = [...new Set([...ordered.slice(0, 1), pick, ...ordered])];
      }
      const ids = available(ordered).slice(0, requested);
      const volume = T && T.jumpVolume < 1 ? T.jumpVolume : lever === "heavy_momentum" ? .75 : fv === "structural_foundation" ? .75 : 1;
      const count = Math.max(1, Math.round(4 * (1 - Math.max(drop, block.longReserve && w === 1 && type === "elastic" ? .25 : 0)) * volume));
      if (ids.length < requested) warnings.push("增强式动作不足，未越过周期动作池或禁忌补齐");
      ids.forEach((id) => rows.push(simple(id, "plyometric", "增强式跳跃", count + "×" + (JUMP_DOSE[id] || "4"), "快起跳、稳落地", "2–3 min", ex(id).cues + "；输出或落地变差即停")));
    };
    const decel = () => {
      if (drop >= .5) return;
      const easy = drop >= .3 || match <= 2 || fv === "structural_foundation";
      const unlocked = easy ? DECEL_STAGE.gpp : PHASE_ORDER.slice(0, PHASE_ORDER.indexOf(phase) + 1).flatMap((k) => DECEL_STAGE[k]);
      const stage = easy ? DECEL_STAGE.gpp : DECEL_STAGE[phase];
      const sportDecel = p.sport === "football" ? ["sprint_to_stop", "cut_45_stick", "sl_drop_landing"]
        : p.sport === "volleyball" ? ["lateral_bound_stick", "sl_drop_landing", "snap_down"]
        : p.role === "guard" ? ["lateral_decel_cut", "cut_45_stick", "sl_drop_landing"] : [];
      const typed = [...(T?.decel || []), ...(custom ? sportDecel : [])].filter((id) => unlocked.includes(id));
      const base = rotation(stage, (week - 1 + (type === "elastic" ? 1 : 0)) % stage.length);
      const id = available([...(week % 2 === 0 || type === "lowerUnilateral" ? typed : []), ...base, ...unlocked, ...DECEL_STAGE.gpp])[0];
      if (!id) {
        if (p.knee) warnings.push("膝部限制：减速制动落地练习暂停，待教练/康复评估后恢复");
        return;
      }
      rows.push(simple(id, "decel", "减速制动 · 落地/变向防伤", (easy ? 2 : 3) + "×" + DECEL_DOSE[id], "质量优先：定住2秒、膝对脚尖、无声落地", "60–90 s",
        ex(id).cues + "；膝内扣、落地不稳或疼痛立即降级，不计入增强式跳次"));
    };
    const prehab = () => {
      const pool = PREHAB_POOL[type];
      if (drop >= .5 || !rows.length || !pool) return;
      const sportPrehab = p.sport === "football" ? ["copenhagen", "nordic_curl", "soleus_iso"]
        : p.sport === "volleyball" ? ["spanish_squat_iso", "soleus_iso", "band_external_rotation"]
        : lever === "heavy_momentum" ? ["spanish_squat_iso", "soleus_iso", "nordic_curl"] : [];
      const typed = [...(T?.prehab || []), ...(custom ? sportPrehab : [])].filter((id) => pool.includes(id));
      const id = available([...(week % 2 === 0 || typed.length ? typed : []), ...rotation(pool, (week - 1) % pool.length)])[0];
      if (id) rows.push(simple(id, "prehab", "防伤强化", (drop ? 1 : 2) + "×" + PREHAB_DOSE[id], "低疲劳、动作标准、不力竭", "60 s", ex(id).cues));
    };
    const typedExtra = () => {
      const x = T?.extra?.[type];
      if (!x || drop || p.level === 0) return;
      if (rows.some((r) => r.group && r.group.startsWith("分型配套 · " + x.code))) return;
      if (type === "lower" && x.code === "03" && rows.some((r) => ["clean_pull", "rack_pull", "high_pull"].includes(r.exerciseId))) return;
      const group = "分型配套 · " + x.code + (typeof AthleteTyping !== "undefined" ? " " + AthleteTyping.TYPES[x.code][0] : "");
      const id = available(x.ids)[0];
      if (!id) return;
      if (["barbell_squat_jump", "mid_thigh_jump", "clean_pull", "high_pull"].includes(id)) add([id], group, "power", 3, 3, rir("type-" + x.code, false), { note: "五维分型配套项，轻快完成，输出下降即停" });
      else rows.push(simple(id, "typed", group, "3×" + (JUMP_DOSE[id] || "3"), "快起跳、稳落地", "2 min", ex(id).cues + "；五维分型配套项，输出或落地变差即停"));
    };
    const lowerKeys = p.deficits.filter((k) => ["posterior", "unilateral", "lateral", "ankle", "decel", "adductor", "squat"].includes(k));
    const upperPush = p.deficits.filter((k) => k === "push");
    const upperPull = p.deficits.filter((k) => k === "pull");
    let title = DRILLS[type][0];
    const hasHang = !!measured(s, "hang_power_clean"), hasFloor = !!measured(s, "power_clean");
    const useHangClean = s.cleanVariant === "hang" || (!s.cleanVariant && s.olyFocus === "hang_clean") || (s.cleanVariant === "alternate" && week % 2 === 0)
      || ((!s.cleanVariant || s.cleanVariant === "auto") && custom && (fv === "velocity_deficit" || fv === "structural_foundation") && (hasHang || !hasFloor));
    const cleanIds = useHangClean ? ["hang_power_clean", "power_clean"] : ["power_clean", "hang_power_clean"];
    if (type === "lower") {
      if (custom) {
        const sub = { force_deficit: "肌力筑基", velocity_deficit: "向心提速对比", heavy_power_gap: "重负荷三伸展", reactive_stiffness: "关节刚度转化", structural_foundation: "动作模式筑基", peak_undulating: "波浪峰值转化" }[fv];
        if (sub) title += " · " + sub;
      }
      decel();
      plyo();
      const cleanSets = fv === "velocity_deficit" && !wantClusterClean ? 4 : fv === "heavy_power_gap" && !wantClusterClean ? 4 : fv === "structural_foundation" && !wantClusterClean ? 4 : 3;
      const cleanReps = fv === "velocity_deficit" && !wantClusterClean ? 2 : fv === "structural_foundation" && !wantClusterClean ? 4 : 3;
      const cleanPool = wantClusterClean ? [...cleanIds, "mid_thigh_pull", "kb_swing"]
        : fv === "velocity_deficit" ? ["hang_power_clean", "power_snatch", "power_clean", "mid_thigh_pull", "kb_swing"]
        : fv === "structural_foundation" ? ["hang_power_clean", "kb_clean", "mid_thigh_pull", "kb_swing", "power_clean"]
        : fv === "heavy_power_gap" ? [...cleanIds, "mid_thigh_pull", "clean_pull", "kb_swing"]
        : [...cleanIds, "mid_thigh_pull", "kb_swing"];
      const clean = () => add(cleanPool, "高翻（地面/悬垂） / 功率主项", "power", cleanSets, cleanReps,
        progress("clean-traditional", phase === "gpp" ? 80 : 75, phase === "gpp" ? 85 : 90, { gate: phase !== "gpp", byExposure: true }), { note: "爆发动作前置，后接力量主项" });
      const addSquat = (ids, base) => {
        const [sets, reps, load] = squatPolicy(phase, w, len, block, base, bp);
        return add(ids, "下肢力量主项", "strength", sets, reps, load);
      };
      const hingePool = chain === "quad_dominant" ? ["hip_thrust", "single_leg_rdl", "leg_curl", "rdl"]
        : chain === "hip_fast" ? ["single_leg_rdl", "hip_thrust", "kb_deadlift", "rdl"]
        : chain === "hip_slow" ? (w % 2 ? ["hip_thrust", "single_leg_rdl", "rdl"] : ["single_leg_rdl", "hip_thrust", "kb_deadlift"])
        : vec === "vertical" ? (w % 2 ? ["hip_thrust", "rdl", "single_leg_rdl"] : ["rdl", "hip_thrust", "single_leg_rdl"])
        : fv === "peak_undulating" ? ["single_leg_rdl", "rdl", "hip_thrust"]
        : ["rdl", "single_leg_rdl", "hip_thrust", "kb_deadlift"];
      const hingeSets = phase === "conversion" ? 2 : fv === "velocity_deficit" || fv === "peak_undulating" || chain === "hip_fast" || chain === "hip_slow" ? 3 : 4;
      const hingeReps = chain === "quad_dominant" || vec === "vertical" || fv === "velocity_deficit" || fv === "peak_undulating" ? 6 : 8;
      const hinge = (setsOverride) => add(hingePool, chain === "quad_dominant" || vec === "vertical" ? "后链 / 水平髋伸展" : "后链辅助", "aux", setsOverride ?? hingeSets, hingeReps, rir("hinge"));
      const unilateral = (ids, sets = 4, reps = 8, max = reps) => add(ids, "单腿辅助", "aux", sets, reps, rir("single-leg"), { max, perSide: true });
      if (phase === "speed" || phase === "conversion") {
        const pullIds = fv === "velocity_deficit" ? ["hang_snatch", "power_snatch", "mid_thigh_jump", "high_pull", "snatch_pull", "mid_thigh_pull"]
          : fv === "heavy_power_gap" ? ["clean_pull", "mid_thigh_pull", "high_pull", "power_snatch", cleanIds[1]]
          : fv === "structural_foundation" ? ["high_pull", "mid_thigh_pull", "kb_clean", "kb_swing"]
          : ["power_snatch", "high_pull", "mid_thigh_pull", "clean_pull", cleanIds[1], "split_jerk", "mid_thigh_jump"];
        const choice = { snatch: "power_snatch", pull: "mid_thigh_pull", jerk: "split_jerk" }[s.olyFocus];
        const pool = choice && w % 2 === 1 ? [choice, ...pullIds.filter((k) => k !== choice)] : rotation(pullIds, (w - 1) % pullIds.length);
        const dSets = fv === "velocity_deficit" ? 4 : fv === "heavy_power_gap" ? 4 : 3;
        const dReps = fv === "velocity_deficit" ? 2 : fv === "heavy_power_gap" ? 3 : fv === "structural_foundation" ? 4 : 5;
        add(pool, "举重衍生主项", "power", dSets, dReps, rir("derivative", false), { note: "按本动作速度和技术选负荷，推算重量只作起点，按技术与输出校准" });
      }
      clean();
      const mainSquatIds = s.squatVariant === "box" ? ["box_squat", "back_squat", "goblet_squat"]
        : fv === "force_deficit" ? (phase === "gpp" ? ["pause_squat", "back_squat", "front_squat", "goblet_squat"] : ["back_squat", "pause_squat", "box_squat", "goblet_squat"])
        : fv === "velocity_deficit" || lever === "heavy_momentum" ? ["box_squat", "back_squat", "goblet_squat"]
        : fv === "heavy_power_gap" ? (phase === "gpp" ? ["front_squat", "back_squat", "goblet_squat"] : ["back_squat", "front_squat", "goblet_squat"])
        : fv === "structural_foundation" || lever === "tall_lever" ? (w % 2 === 1 ? ["box_squat", "back_squat", "goblet_squat"] : ["back_squat", "box_squat", "goblet_squat"])
        : fv === "peak_undulating" ? (w % 2 === 1 ? ["back_squat", "box_squat", "goblet_squat"] : ["box_squat", "back_squat", "goblet_squat"])
        : ["back_squat", "box_squat", "goblet_squat"];
      const gppUniIds = !custom ? ["bulgarian_split_squat", "reverse_lunge", "db_bulgarian_split_squat", "db_reverse_lunge"]
        : p.sport === "volleyball" ? (w % 2 ? ["lateral_step_up", "bulgarian_split_squat", "weighted_step_up", "db_step_up"] : ["bulgarian_split_squat", "lateral_step_up", "db_bulgarian_split_squat"])
        : p.sport === "football" || fv === "force_deficit" ? (w % 2 ? ["split_squat", "weighted_step_up", "db_split_squat"] : ["cossack_squat", "barbell_lateral_lunge", "reverse_lunge", "db_cossack_squat"])
        : fv === "velocity_deficit" || lever === "heavy_momentum" ? ["weighted_step_up", "reverse_lunge", "db_step_up", "db_reverse_lunge"]
        : fv === "structural_foundation" ? (w % 2 ? ["split_squat", "db_split_squat", "step_up"] : ["reverse_lunge", "db_reverse_lunge", "step_up"])
        : fv === "reactive_stiffness" ? (p.sport === "basketball" && p.role !== "inside" ? ["reverse_lunge", "barbell_lateral_lunge", "weighted_step_up", "db_reverse_lunge"] : ["bulgarian_split_squat", "weighted_step_up", "db_bulgarian_split_squat"])
        : fv === "peak_undulating" ? ["weighted_step_up", "lateral_step_up", "bulgarian_split_squat", "db_step_up"]
        : ["bulgarian_split_squat", "reverse_lunge", "db_bulgarian_split_squat", "db_reverse_lunge"];
      const gppUniSets = fv === "velocity_deficit" || fv === "structural_foundation" || fv === "peak_undulating" || (custom && p.sport === "volleyball" && w % 2 === 1) ? 3 : 4;
      const gppUniReps = fv === "velocity_deficit" || fv === "peak_undulating" ? 5 : fv === "force_deficit" || fv === "reactive_stiffness" || (custom && p.sport === "volleyball") ? 6 : 8;
      const contrastGroup = T?.codes?.includes("02") ? "分型配套 · 02 重甲慢速力量型（复合对比提速）" : "复合对比 · 弹道提速项";
      if (phase === "gpp") {
        addSquat(mainSquatIds, true);
        if (!(drop >= .50)) {
          if (fv === "velocity_deficit") {
            add(["barbell_squat_jump", "mid_thigh_jump"], contrastGroup, "power", 4, 3, rir("contrast-jump", false), { note: "坐箱主蹲后衔接轻负重极速起跳，激发后激活增强效应（PAP）" });
            if (chain === "quad_dominant") add(["deadlift", "pause_deadlift", "rdl"], "后链力量并列主项", "strength", 4, 4, rir("posterior-comain"));
          } else if (chain === "quad_dominant" && custom) {
            add(["deadlift", "pause_deadlift", "rdl", "good_morning"], "后链力量并列主项", "strength", 4, 5, rir("posterior-comain"));
          } else if (fv === "structural_foundation") {
            add(["zercher_squat", "goblet_squat", "front_squat"], "次主项 · 躯干刚性与力线", "strength", 3, 8, rir("zercher-foundation"));
          } else if (fv === "heavy_power_gap") {
            add(["back_squat", "pause_squat", "goblet_squat"], "次主项 · 全幅力量底座", "strength", 4, 6, rir("gap-back-squat"));
          } else if (fv === "force_deficit") {
            add(["front_squat", "zercher_squat", "goblet_squat"], "次主项 · 伸膝肌力强化", "strength", 4, 6, rir("force-front-squat"));
          } else if (fv === "reactive_stiffness") {
            const sscCo = p.sport === "basketball" && p.role !== "inside" ? ["split_quarter_squat", "front_squat", "goblet_squat"] : ["front_squat", "pause_squat", "goblet_squat"];
            add(sscCo, "次主项 · 专项角度刚度", "strength", 4, 4, rir("ssc-comain"));
          } else if (fv === "peak_undulating") {
            add(["front_squat", "goblet_squat"], "次主项", "strength", 3, 5, rir("peak-front"));
          } else if (lever === "tall_lever" && custom) {
            add(["zercher_squat", "front_squat", "goblet_squat"], "次主项 · 长杠杆护腰", "strength", 4, 6, rir("tall-comain"));
          } else {
            add(["front_squat", "goblet_squat"], "次主项", "strength", block.longReserve && w >= 7 ? 3 : 5,
              block.longReserve && w >= 7 ? 3 : 5, rir("front-squat"));
          }
        }
        unilateral(gppUniIds, gppUniSets, gppUniReps);
        hinge();
      } else if (phase === "power") {
        addSquat(s.squatVariant === "box" ? [stableSquat, "back_squat", "goblet_squat"] : mainSquatIds, true);
        if (fv === "velocity_deficit") {
          add(["barbell_squat_jump", "mid_thigh_jump"], contrastGroup, "power", 4, 3, rir("contrast-jump", false));
          if (chain === "quad_dominant") add(["deadlift", "rack_pull", "rdl"], "后链力量并列主项", "strength", 4, 4, rir("posterior-comain"));
          else add(["rack_quarter_squat", "quarter_squat", "front_squat"], "次主项 · 向心快速启动", "strength", 4, 3, rir("rack-quarter"));
        } else if (chain === "quad_dominant" && custom) {
          add(["deadlift", "pause_deadlift", "rack_pull", "rdl"], "后链力量并列主项", "strength", 4, 4, rir("posterior-comain"));
        } else if (fv === "structural_foundation") {
          add(["pause_squat", "front_squat", "goblet_squat"], "次主项 · 底部控制（免超载浅蹲）", "strength", 4, 5, rir("foundation-pause"));
        } else if (fv === "force_deficit") {
          add(["pause_squat", "front_squat", "deadlift"], "次主项 · 全幅肌力巩固", "strength", 4, 5, rir("force-pause"));
        } else if (fv === "heavy_power_gap") {
          add(["clean_pull", "rack_pull", "front_squat"], "次主项 · 超载三伸展拉", "strength", 4, 3, rir("gap-pull"));
        } else if (fv === "reactive_stiffness") {
          const sscPow = p.sport === "basketball" && p.role !== "inside" && w % 2 === 1 ? ["split_quarter_squat", "rack_quarter_squat", "front_squat"] : ["rack_quarter_squat", "quarter_squat", "front_squat"];
          add(sscPow, "次主项 · 起跳/变向膝角刚度", "strength", 4, 4, rir("rack-quarter"));
        } else if (fv === "peak_undulating") {
          add(["rack_quarter_squat", "pause_squat", "front_squat"], "次主项", "strength", 3, 4, rir("rack-quarter"));
        } else {
          add(["rack_quarter_squat", "quarter_squat", "front_squat"], "次主项", "strength", 5, 5, rir("rack-quarter"));
        }
        const powEvenIds = !custom ? ["bulgarian_split_squat", "weighted_step_up", "db_bulgarian_split_squat", "db_step_up", "step_up"]
          : p.sport === "football" || fv === "force_deficit" ? ["split_squat", "barbell_lateral_lunge", "weighted_step_up", "db_split_squat", "step_up"]
          : fv === "velocity_deficit" || lever === "heavy_momentum" ? ["reverse_lunge", "weighted_step_up", "db_reverse_lunge", "db_step_up"]
          : fv === "structural_foundation" ? ["reverse_lunge", "split_squat", "db_reverse_lunge", "db_split_squat", "step_up"]
          : p.sport === "volleyball" && p.role !== "middle" ? ["lateral_step_up", "bulgarian_split_squat", "weighted_step_up", "db_step_up"]
          : ["bulgarian_split_squat", "weighted_step_up", "db_bulgarian_split_squat", "db_step_up", "step_up"];
        const powEvenSets = (fv === "velocity_deficit" || lever === "heavy_momentum" || fv === "structural_foundation" || (custom && p.sport === "volleyball" && p.role !== "middle")) ? 3 : 4;
        const powEvenReps = fv === "structural_foundation" ? 6 : (p.sport === "football" || fv === "force_deficit" || fv === "velocity_deficit" || lever === "heavy_momentum" || (custom && p.sport === "volleyball" && p.role !== "middle")) ? 5 : 4;
        if (w % 2 === 1) unilateral(["weighted_step_up", "bulgarian_split_squat", "db_step_up", "db_bulgarian_split_squat", "step_up"], 4, 4);
        else unilateral(powEvenIds, powEvenSets, powEvenReps);
        hinge();
      } else if (phase === "speed") {
        if (fv === "force_deficit") {
          addSquat(["back_squat", "pause_squat", "box_squat"], true);
          add(["split_quarter_squat", "rack_quarter_squat", "front_squat"], "次主项 · 专项角度转化", "strength", 3, 5, rir("speed-force-quarter"));
        } else if (fv === "velocity_deficit") {
          add(["quarter_squat", "rack_quarter_squat", "box_squat"], "下肢速度力量主项", "strength", 5, 2, rir("speed-quarter-rfd"));
          add(["barbell_squat_jump", "mid_thigh_jump"], "复合对比 · 极速蹲跳", "power", 4, 3, rir("speed-contrast-jump", false));
        } else if (fv === "structural_foundation") {
          addSquat(["box_squat", "back_squat", "goblet_squat"], true);
          add(["front_squat", "goblet_squat"], "次主项 · 躯干稳定", "strength", 3, 5, rir("speed-found-front"));
        } else if (fv === "peak_undulating") {
          addSquat(["box_squat", "back_squat", "goblet_squat"], true);
          add(["barbell_squat_jump", "quarter_squat"], "弹道转化辅助", "power", 3, 3, rir("speed-peak-jump", false));
        } else if (fv === "reactive_stiffness") {
          add(["quarter_squat", "rack_quarter_squat", "goblet_squat"], "下肢刚度力量主项", "strength", 4, 5, rir("speed-quarter"));
          addSquat(["box_squat", "back_squat", "goblet_squat"], true);
        } else {
          add(["quarter_squat", "rack_quarter_squat", "goblet_squat"], "下肢力量主项", "strength", 4, 8, rir("speed-quarter"));
          addSquat(["box_squat", "back_squat", "goblet_squat"], true);
        }
        unilateral(gppUniIds, gppUniSets, gppUniReps);
        hinge();
      } else {
        addSquat(["box_squat", "back_squat", "goblet_squat"]);
        if (drop < .5) unilateral(["weighted_step_up", "lateral_step_up", "bulgarian_split_squat", "db_step_up", "db_bulgarian_split_squat", "step_up"], 3, 4, 6);
        hinge(2);
      }
      const addedAnkleStiff = !drop && fv === "reactive_stiffness" && custom && add(["standing_calf_raise", "seated_calf_raise", "iso_soleus_hold"], "跟腱-踝关节刚度强化", "aux", 4, 8, rir("ankle-stiffness", false));
      if (!drop && p.level > 0) supplement(addedAnkleStiff ? lowerKeys.filter((k) => k !== "ankle") : lowerKeys);
    } else if (type === "lowerUnilateral") {
      /* 专为足球场地运动员 / 上重下轻失衡型 / 下肢力量赤字型增设的第3节下肢课：聚焦单腿杠铃产力、水平髋伸展与额状面防伤，低脊柱轴向压迫 */
      title += p.sport === "football" ? " · 加速推进与腘绳/内收防伤" : " · 单腿产力与骨盆稳定";
      decel();
      const uniMain = w % 2 === 1
        ? ["bulgarian_split_squat", "weighted_step_up", "db_bulgarian_split_squat", "db_step_up"]
        : ["weighted_step_up", "split_squat", "db_step_up", "db_split_squat"];
      add(uniMain, "单侧下肢力量主项", "strength", phase === "conversion" ? 3 : 4, phase === "power" ? 5 : 6, rir("uni-day-main"), { perSide: true });
      add(["hip_thrust", "rdl", "pause_deadlift"], "水平髋伸展主项", "strength", phase === "conversion" ? 3 : 4, 6, rir("uni-day-hip"));
      add(["cossack_squat", "barbell_lateral_lunge", "lateral_step_up", "db_cossack_squat", "lateral_lunge"], "额状面变向对抗抗阻", "aux", 3, 6, rir("uni-day-lateral", false), { max: 8, perSide: true });
      add(["single_leg_rdl", "leg_curl", "kb_deadlift"], "单侧后链离心控制", "aux", 3, 8, rir("uni-day-slrdl", false));
      if (!drop) supplement(lowerKeys, ["standing_calf_raise", "copenhagen"]);
    } else if (type === "elastic") {
      title += jumpLoad >= 160 ? " · 低冲击反应与护腱" : fv === "velocity_deficit" ? " · 快速发力率转化" : fv === "structural_foundation" ? " · 落地控制与协调" : week % 2 ? " · 快起跳" : " · 反应/落地";
      decel();
      plyo();
      const pool = fv === "velocity_deficit" ? ["power_snatch", "hang_snatch", "mid_thigh_jump", "high_pull", ...cleanIds]
        : fv === "structural_foundation" ? ["kb_swing", "kb_clean", "mid_thigh_pull", ...cleanIds]
        : phase === "gpp" && week % 2 ? ["kb_swing", "mid_thigh_pull", "mid_thigh_jump", ...cleanIds]
        : rotation(["mid_thigh_pull", "high_pull", "clean_pull", "mid_thigh_jump", "kb_swing", cleanIds[0]], (w - 1) % 6).concat(cleanIds[1]);
      const ePowerSets = fv === "velocity_deficit" ? 4 : 3;
      const ePowerReps = phase === "gpp" ? 3 : fv === "velocity_deficit" ? 2 : fv === "structural_foundation" ? 4 : 5;
      add(pool, "下肢功率主项", "power", ePowerSets, ePowerReps, rir("elastic-derivative", false));
      if (phase !== "gpp" && drop < .3) {
        const useFiveMin = fv === "balanced" || fv === "reactive_stiffness";
        const useDeadlift = (measured(s, "deadlift") || p.deficits[0] === "posterior" && estimate(s, "deadlift", context)) && (p.deficits[0] === "posterior" ? w % 2 === 0 : !p.deficits.includes("squat") && w % 4 === 3);
        const squat = phase === "speed" && measured(s, "box_squat") ? "box_squat" : fv === "velocity_deficit" || lever === "heavy_momentum" ? "box_squat" : stableSquat;
        add(useDeadlift ? ["deadlift", squat, "back_squat"] : [squat, "back_squat", "deadlift"], "下肢低容量力量", "strength", 3, fv === "velocity_deficit" ? 2 : 3,
          progress("elastic-strength", 85, 90, { byExposure: true, respectFive: useFiveMin }), { note: useFiveMin ? "低容量；按同动作上一次合格5×5定重量下限。" : "低容量高神经驱动维持最大力量天花板。" });
        if (!drop && p.level > 0) add(["barbell_squat_jump", "mid_thigh_jump"], "轻负重爆发辅助", "power", 3, 3, rir("weighted-jump", false));
      } else if (phase === "gpp" && fv === "force_deficit" && drop < .3 && custom) {
        add(["pause_squat", "back_squat", "front_squat"], "力量赤字 · 低量神经肌力巩固", "strength", 3, 4, rir("elastic-force-primer"), { note: "针对弹性强但肌力赤字个体，在爆发日保留3×4高张力蹲刺激。" });
      }
      if (drop < .5) {
        const latSlot = p.sport === "volleyball" ? ["lateral_step_up", "cossack_squat", "weighted_step_up", "db_cossack_squat", "db_step_up"]
          : p.sport === "football" ? ["cossack_squat", "barbell_lateral_lunge", "weighted_step_up", "db_cossack_squat", "lateral_lunge"]
          : w % 2 === 0
          ? ["cossack_squat", "barbell_lateral_lunge", "lateral_step_up", "weighted_step_up", "db_cossack_squat", "lateral_lunge", "db_step_up", "step_up"]
          : ["weighted_step_up", "lateral_step_up", "cossack_squat", "db_step_up", "step_up", "reverse_lunge", "db_reverse_lunge"];
        add(latSlot, "单腿 / 横移对抗辅助", "aux", 3, 6, rir("step-up", false));
      }
      if (!drop) supplement(lowerKeys, ["cossack_squat", "barbell_lateral_lunge", "reverse_lunge", "single_leg_rdl", "standing_calf_raise"]);
    } else if (type === "pushPower" || type === "pushStrength") {
      const explosive = type === "pushPower";
      if (custom) {
        if (explosive && fv === "structural_foundation") title = "上肢推 · 动作控制与核心传导";
        else if (explosive && p.sport === "football" && p.role !== "keeper") title = "上肢对抗推 · 护球架肘与抗旋爆发";
        else if (p.sport === "volleyball") title += " · 过顶护肩与挥臂支撑";
        else if (upperBal === "push_overloaded") title += " · 护肩受控推";
      }
      if (explosive || (!drop && week % 8 === 5 && c.sessionDays < 5 && p.skills === "advanced")) {
        if (custom && p.sport === "football" && p.role !== "keeper" && !wantClusterJerk) {
          add(["explosive_landmine_press", "mb_lateral_bound_throw", "push_press"], "对侧链爆发推主项", "power", 4, 4, rir("football-landmine-power", false));
        } else if (custom && fv === "structural_foundation" && !wantClusterJerk) {
          add(["push_press", "explosive_landmine_press", "mb_chest_pass"], "上肢协调推举引导", "power", 4, 4, rir("foundation-push-power", false));
        } else {
          add(explosive ? ["push_press_behind_neck", "push_press", "mb_chest_pass"] : ["push_press_behind_neck"], "上肢速度主项", "power", upperBal === "push_overloaded" ? 4 : 3, upperBal === "push_overloaded" ? 2 : 3,
            progress("push-power", phase === "gpp" ? 80 : 75, 87.5, { byExposure: true }));
        }
      }
      if (custom && upperBal === "push_overloaded") {
        add(["pause_bench", "landmine_press", "db_bench", "pushup"], "护肩控制推主项（低容量防前侧紧张）", "strength", 4, 4, rir("guarded-press"));
      } else if (custom && p.sport === "volleyball") {
        const vbMain = explosive ? ["incline_bench", "db_bench", "bench_press", "landmine_press"] : ["db_shoulder_press", "landmine_press", "ohp", "incline_bench"];
        add(vbMain, explosive ? "上斜/自由轨迹推主项" : "肩胛平面推举主项", "strength", 4, 6, rir("vb-press-main"));
        if (!explosive && !drop) add(["bench_press", "db_bench", "weighted_pushup"], "水平对抗推次主项", "strength", 4, 5, progress("main-press", 77.5, 87.5, { byExposure: true }));
      } else if (custom && p.sport === "football" && p.role !== "keeper") {
        add(["pause_bench", "bench_press", "db_bench", "pushup"], "身体对抗起始推主项", "strength", 4, 5, rir("football-bench"));
      } else if (custom && fv === "structural_foundation") {
        const foundMain = explosive ? ["db_bench", "bench_press", "pushup"] : ["landmine_press", "db_shoulder_press", "ohp", "pushup"];
        add(foundMain, "上肢基础动作控制主项", "strength", 4, 8, rir("foundation-press"));
      } else if (custom && fv === "peak_undulating") {
        const peakMain = explosive ? ["bench_press", "incline_bench"] : ["db_shoulder_press", "ohp", "landmine_press"];
        add(peakMain, "上肢波浪推主项", "strength", 4, 5, rir("peak-press"));
      } else {
        const pick = c.sessionDays === 5 ? (explosive === (week % 2 === 0) ? "ohp" : "bench_press") : Math.floor((week - 1) / 2) % 2 ? "ohp" : "bench_press";
        add([pick, pick === "ohp" ? "bench_press" : "ohp", "db_bench", "landmine_press", "pushup"], "上肢推基础主项", "strength", 5, 5,
          progress("main-press", 77.5, 87.5, { byExposure: true }));
      }
      if (!drop && explosive) {
        const dynPool = p.sport === "football" ? ["mb_lateral_bound_throw", "mb_chest_pass", "explosive_landmine_press"]
          : p.sport === "volleyball" ? ["mb_lateral_bound_throw", "explosive_landmine_press", "mb_chest_pass"]
          : rotation(["rocket_push", "explosive_landmine_press", "mb_lateral_bound_throw", "mb_chest_pass"], (week - 1) % 4);
        add(dynPool, "爆发推举 / 横移对抗辅助", "power", 3, 4, rir("dynamic-push", false));
      }
      if (!drop) {
        const pushAux = upperBal === "push_overloaded" ? ["db_deadbug_press", "landmine_press", "pushup"]
          : upperBal === "pull_dominant" || lever === "light_agile" ? ["incline_bench", "db_bench", "landmine_lateral_press", "weighted_pushup"]
          : p.sport === "football" ? ["landmine_lateral_press", "weighted_pushup", "db_bench"]
          : ["db_bench", "incline_bench", "landmine_lateral_press", "weighted_pushup", "landmine_press"];
        add(pushAux, "基础推力 / 单侧抗旋稳定", "aux", upperBal === "pull_dominant" && !explosive ? 4 : 3, 8, rir("push-volume", false));
        supplement(upperPush, ["landmine_lateral_press", "landmine_press", "weighted_pushup"]);
      }
    } else if (type === "pullHorizontal") {
      /* 专为 20 前侧推力过载型 / 过顶挥臂高负荷运动员定制的第2节拉课：强化水平划船、后束与肩胛上回旋/后缩，纠偏前后侧肌力失衡 */
      title = "上肢水平拉与肩胛后链平衡";
      add(["barbell_row", "cable_row", "db_row", "inverted_row"], "水平拉绝对力量主项", "strength", phase === "conversion" ? 3 : 4, 6, rir("horiz-pull-main"));
      add(["cable_row", "lat_pulldown", "db_row", "inverted_row"], "中背部肌肥大次主项", "aux", 4, 8, rir("horiz-pull-cable", false), { max: 10 });
      add(["db_row", "bird_dog_row", "inverted_row"], "单侧抗旋水平拉", "aux", 3, 8, rir("horiz-pull-uni", false), { max: 10, perSide: true });
      add(["face_pull", "straight_arm_pulldown", "band_pull_apart"], "三角肌后束与肩胛外旋稳定", "aux", 4, 12, rir("horiz-pull-rear", false));
    } else if (type === "pull") {
      if (custom && p.sport === "volleyball") title += " · 挥臂背阔传导与肩袖稳定";
      else if (custom && p.role === "inside") title += " · 篮下厚背抗顶与垂直拉";
      const count = n(s.pullup), anchor = n(s.pullupLoad), anchorReps = n(s.pullupLoadReps);
      const hasAnchor = anchor > 0 && Number.isInteger(anchorReps) && anchorReps >= 1 && anchorReps <= 10;
      const hasWeighted = hasAnchor && allowed("weighted_pullup", s, c) && (!s.exerciseResets?.weighted_pullup || measuredPullIsCurrent(s));
      const template = hasWeighted && anchor >= 35 && anchorReps >= 2 && p.level > 0;
      const rotationSlot = (week - 1) % 4;
      const withClean = hasWeighted && !drop && s.pullClean !== "never" && (rotationSlot === 0 || s.pullClean === "prefer" && rotationSlot !== 2);
      const clean = withClean && add(cleanIds, "拉日前置功率", "power", 3, 3,
        progress("clean-traditional", phase === "gpp" ? 80 : 75, phase === "gpp" ? 85 : 90, { byExposure: true }),
        { note: "高翻必须在引体之前；如临时取消，不自动改为重三段。" });
      const part = (segment, label, sets, reps, weight, holdIncrease = false) => {
        const id = weight === 0 && !hasWeighted ? "pullup" : "weighted_pullup";
        const openingSource = weight === 0 ? "自重容量方案" : "档案严格引体 +" + anchor + "kg × " + anchorReps;
        rows.push(lift(s, id, label, "strength", sets, reps,
          { ...rir("pull-" + segment), openingWeight: weight, openingSource, holdIncrease }, context,
          { segment, note: holdIncrease ? "顶段单独记录；首组余量不足、摆动或未过杠则立即减重。" : "每个分段独立记录，余量不足则减重。" }));
      };
      if (hasWeighted) {
        const bw = n(s.weight), totalRM = bw > 0 ? (bw + anchor) * (1 + anchorReps / 30) : null;
        const based = (pct, conservative) => Math.max(0, Math.min(round(anchor * conservative, 2.5), totalRM != null ? round(totalRM * pct - bw, 2.5) : Infinity));
        const sample = (kg, pct, fraction) => anchor === 35 && anchorReps === 2 ? kg : based(pct, fraction);
        if (clean) part("clean-five", "高翻后 · 负重引体主项", 5, 5, template ? sample(20, .82, .6) : based(.81, .55));
        else if (!drop && rotationSlot === 2 && ((count ?? 0) >= 8 || (template && count == null))) {
          const volumeWeight = count >= 15 ? (template ? sample(10, .72, .3) : based(.72, .3)) : 0;
          part(volumeWeight ? "volume-loaded" : "volume-body", "引体容量主项", 5, count >= 12 ? 10 : count == null ? 8 : 6, volumeWeight, true);
        } else if (template && !drop) {
          part("heavy-top", "负重引体 · ① 重段", 3, 3, sample(30, .90, .86), true);
          part("heavy-backoff-a", "负重引体 · ② 回落", 4, 4, sample(25, .85, .72), true);
          part("heavy-backoff-b", "负重引体 · ③ 容量", 4, 4, sample(20, .82, .58), true);
        } else if (fv === "velocity_deficit" && !drop && custom) {
          part("explosive-pull", "负重引体主项 · 向心快速拉升", 4, 3, based(.83, .60));
        } else part("standard", "负重引体主项", drop ? 4 : 5, 5, based(.80, .55));
        auditPullVolume(rows, bw, totalRM);
      } else if ((count ?? 0) >= 5) {
        const large = !drop && rotationSlot === 2 && count >= 18;
        add(["pullup", "assisted_pullup", "lat_pulldown"], "自重引体主项", "strength", large ? 10 : 4, large ? 10 : Math.min(5, count - 2), rir("pull-body"));
      } else add(["assisted_pullup", "lat_pulldown", "inverted_row"], "垂直拉主项 · 降阶", "strength", 4, 6, rir("pull-assisted"));
      const rowIds = custom && (p.role === "inside" || lever === "heavy_momentum") ? ["barbell_row", "cable_row", "db_row", "inverted_row"]
        : custom && p.sport === "football" ? ["db_row", "cable_row", "inverted_row", "barbell_row"]
        : ["db_row", "barbell_row", "cable_row", "inverted_row", "lat_pulldown"];
      const scapIds = custom && p.sport === "volleyball" ? ["straight_arm_pulldown", "face_pull", "lat_pulldown", "inverted_row"]
        : custom && p.sport === "football" ? ["face_pull", "straight_arm_pulldown", "lat_pulldown", "inverted_row"]
        : ["face_pull", "lat_pulldown", "cable_row", "barbell_row", "inverted_row"];
      add(rowIds, "背部辅助 · 水平拉", "aux", 3, custom && p.role === "inside" ? 6 : 8, rir("pull-row", false));
      add(scapIds, custom && p.sport === "volleyball" ? "挥臂动力链 · 背阔/肩胛后束" : "背部辅助 · 肩胛/背阔", "aux", 3, 10, rir("pull-scap", false));
      if (!drop && rotationSlot % 2 === 0) supplement(upperPull, ["lat_pulldown", "cable_row", "inverted_row", "face_pull"]);
      if (rows.filter((r) => r.kind === "aux").length < 2) warnings.push("可用拉类辅项不足2个，不混入其他区域动作。");
    }
    if (["lower", "elastic"].includes(type) && !rows.some((r) => r.kind === "power")) warnings.push("器材、禁忌或动作池限制，无法安全安排下肢功率项，请教练确认替代。");
    typedExtra();
    prehab();
    if (rows.length && drop < .5) {
      const slotOffset = { elastic: 0, pushPower: 1, lowerUnilateral: 2, pull: 2, pullHorizontal: 0, pushStrength: 0, lower: 1 }[type] || 0;
      const coreOrder = lever === "tall_lever" ? [0, 1, 2] : p.sport === "football" ? [2, 0, 1] : [0, 1, 2];
      const famIdx = coreOrder[(week - 1 + slotOffset) % CORE_FAMILIES.length];
      const famA = CORE_FAMILIES[famIdx], famB = CORE_FAMILIES[(famIdx + 1) % CORE_FAMILIES.length];
      const pickA = available(rotation(famA, Math.floor((week - 1) / 1) % famA.length))[0];
      const coreSets = Math.min(dip, 3);
      if (pickA) core([pickA], "训练后核心", coreSets + "×" + (CORE_DOSE[pickA] || "8/侧"));
      if (!drop && (bp?.doubleCore || p.deficits.includes("core") || type === "pushStrength" || type === "lowerUnilateral")) {
        const pickB = available(rotation(famB, (week + slotOffset) % famB.length))[0];
        if (pickB) core([pickB], "训练后核心 · 抗旋/抗侧屈补充", Math.min(dip, 2) + "×" + (CORE_DOSE[pickB] || "8/侧"));
      }
    }
    const met = c.cond.metcon === "each" || c.cond.metcon === "once" && (type === "lower" || (c.sessionDays === 3 && type === "elastic"));
    if (met && !drop && !special.length && rows.length && phase !== "conversion") {
      const pool = type.startsWith("push") ? ["pushup", "mb_chest_pass", "landmine_press"]
        : type.startsWith("pull") ? ["face_pull", "db_row", "lat_pulldown"]
        : lever === "heavy_momentum" ? ["kb_swing", "step_up"] : ["kb_swing", "step_up", "jump_rope"];
      const ids = pool.filter((id) => allowed(id, s, c)).slice(0, 2);
      if (ids.length === 2) {
        const stations = ids.map((id) => {
          if (BODY_LOAD.has(id) || id === "jump_rope") return { id, weight: 0, unit: "kg外加", label: id === "jump_rope" ? "轻绳（0 kg外加）" : formatLoad(id, 0, "kg外加") };
          const u = unit(id), [light] = lightStart(s, id, 6);
          const plan = plannedLoad(s, { liftId: id, unit: u, kind: "aux", policy: rir("met-station", false), repMin: 15, struct: struct(2, 15) }, context, false);
          const weight = Math.min(light, plan.weight);
          return { id, weight, unit: u, label: formatLoad(id, weight, u) };
        });
        rows.push({ stations, name: "Met · " + ids.map((id) => ex(id).name).join(" / "), exerciseIds: ids,
        kind: "metcon", group: "同区域低技术收尾", dose: "2轮 × 每站20s · 转换" + (c.cond.discrete ? "60" : "40") + "s", intensity: stations.map((station) => ex(station.id).name + " " + station.label).join(" / ") + " · 目标RPE 6", rest: "轮间≥2 min", note: "可取消；不与高强度专项叠加", status: "planned" });
      }
    }
    if (!rows.length) warnings.push("动作池或限制不足，保留排课位置待教练安排，不混入其他区域动作");
    rows.forEach((r, i) => { if (!r.id) r.id = date + "-slot" + i; });
    const customRationale = custom
      ? "个体化定制处方（" + bp.fvLabel.split("（")[0] + " · " + bp.sportLabel.split(" · ")[0] + "）：主辅项变式与组次按五维画像及前后链/推拉结构排布。"
      : "先热身，再执行主项；辅项按薄弱部位补强。";
    return { dateStr: date, weekday: weekday(date), phaseKey: phase, phaseName: PHASES[phase].name, week, weekInPhase: w,
      blockName: block.label, title, status: "planned", sessionType: type, deload: !!drop, drop, rows, context,
      specialty: special.map((x) => x.content + (x.minutes ? " " + x.minutes + "min" : "")).join("；"),
      rationale: customRationale + (drop ? " 本课减量约" + Math.round(drop * 100) + "%（按组数取整），不推进负荷。" : "") + (c.specScheduleText ? " 专项备注：" + c.specScheduleText : ""), warnings };
  }
  // Prefer actual 5×5 work, even when there is a more recent uncompleted 5×5 prescription.
  function fiveReference(s, days, date, row) {
    const id = row.liftId, reset = s.exerciseResets?.[id];
    const actual = (s.trainingHistory || []).filter((h) => h.exerciseId === id && h.unit === row.unit && h.mode === "5x5" && h.date < date
      && !h.deload && (!reset || h.time > reset)).sort((a, b) => b.date.localeCompare(a.date) || String(b.time).localeCompare(String(a.time)))[0];
    if (actual) return { weight: actual.weight, date: actual.date, actual: true, impaired: actual.impaired || actual.pain || actual.quality === false || actual.sets < 5 || actual.reps < 5 || actual.rpe > 8 };
    for (let i = days.length - 1; i >= 0; i--) {
      const d = days[i];
      if (d.dateStr >= date || d.deload || d.status === "locked") continue;
      const r = d.rows.find((x) => x.liftId === id && x.struct?.sets === 5 && x.struct?.reps === 5 && x.weight > 0 && x.status !== "locked");
      if (r) return r.actual ? { weight: r.actual.weight, date: d.dateStr, actual: true,
        impaired: r.actual.pain || r.actual.quality === false || r.actual.sets < 5 || r.actual.reps < 5 || r.actual.rpe > 8 }
        : { weight: r.weight, date: d.dateStr, actual: false };
    }
    return null;
  }
  function applyFiveMinimum(s, days, day, row) {
    const ref = fiveReference(s, days, day.dateStr, row);
    row.minimum5x5 = ref;
    if (day.drop || ref?.impaired || compareHistory(s, row, day.context)?.impaired) {
      row.note += "；减量或最近反馈未达标，本课不强套5×5重量下限";
      return;
    }
    if (!ref) { row.note += "；暂缺同动作5×5对照，先由教练确认"; return; }
    // If history disagrees with today's safe ceiling, don't turn a stale test/poor recovery into a compulsory load.
    if (ref.weight > 0 && row.rm && ref.weight > round(row.rm * row.policy.cap / 100)) {
      row.note += "；前次5×5重于本处方上限，暂停3×3，须由教练复核测试与记录";
      row.status = "locked";
      delete row.weight;
      delete row.plannedWeight;
      row.intensity = "暂停3×3：前次重量超出处方上限";
      return;
    }
    if (ref.weight > 0) {
      const raised = row.weight == null || row.weight < ref.weight || row.plannedWeight == null || row.plannedWeight < ref.weight;
      row.plannedWeight = Math.max(row.plannedWeight || 0, ref.weight);
      row.weight = Math.max(row.weight || 0, ref.weight);
      if (raised) {
        row.workingPct = null;
        row.intensity = "计划首组 " + row.plannedWeight + " " + row.unit + (row.weight !== row.plannedWeight ? " · 当前首组 " + row.weight + " " + row.unit : "") + "（已应用5×5下限）";
      }
      row.note += "；同动作5×5下限 " + ref.weight + " " + row.unit + "（" + (ref.actual ? "实做" : "计划，待核对实做") + " " + ref.date + "）";
    }
  }
  function conditioningWeek(s, c, p, base, phase, block, thisWeek, bp) {
    const matchMins = n(s.matchMinutes) || 0;
    if (!c.cond.perWeek || block.drop || p.ready !== "normal" || p.knee || p.back || matchMins >= 75 ||
      s.schedule.some((x) => !/休息|不可训练/.test(x.content || ""))) return [];
    const day = [2, 4, 1, 3, 0, 5].map((i) => plus(base, i)).find((d) => d >= c.startDate && matchDistance(s, d, c) >= 3
      && !s.schedule.some((x) => x.day === weekday(d) && /休息|不可训练/.test(x.content || ""))
      && !thisWeek.some((slot) => slot.dateStr === d && (["elastic", "lower", "lowerUnilateral"].includes(slot.sessionType) || slot.deload)));
    if (!day) return [];
    const lowImpact = bp?.leverProfile === "heavy_momentum" || p.sport === "volleyball" || (n(s.jumpContacts) || 0) >= 140;
    const opts = c.cond.venue === "indoor" ? ["air_bike", "rowing"]
      : c.cond.venue === "track" ? (p.sport === "football" && phase === "gpp" ? ["tempo_run", "interval_run"] : p.sport === "basketball" && phase !== "gpp" ? ["yoyo", "interval_run"] : ["interval_run"])
      : lowImpact ? ["air_bike", "rowing", "interval_run"]
      : p.sport === "football" ? (phase === "gpp" ? ["tempo_run", "interval_run", "air_bike"] : ["interval_run", "yoyo", "air_bike"])
      : p.sport === "basketball" && bp?.active ? ["yoyo", "air_bike", "interval_run", "rowing"]
      : ["interval_run", "air_bike", "rowing"];
    const id = opts.find((k) => allowed(k, s, c));
    if (!id) return [];
    const focus = c.cond.focus === "auto" || !c.cond.focus ? phase === "gpp" ? "aerobic" : "speed" : c.cond.focus;
    const dose = id === "tempo_run" ? "2×8 min 节奏跑 / 间歇3 min"
      : id === "yoyo" ? "2组×6 min 往返间歇恢复 / 组间3 min"
      : p.sport === "volleyball" && (id === "air_bike" || id === "rowing") ? (focus === "aerobic" ? "8×30s 中高输出 / 45s恢复" : "8×8s 全力冲刺 / 40s回合间恢复")
      : focus === "aerobic" ? "6×60s / 60s轻松"
      : focus === "lactate" ? "4×15s / 90s轻松"
      : id === "interval_run" ? (p.sport === "football" ? "6×30m 冲刺重复" : "4×20m") : "6×8s";
    return [{ ...simple(id, "conditioning", "专项体能 · " + (lowImpact ? "零冲击能量系统" : p.sport === "football" ? "场地反复冲刺/有氧" : "专项间歇"), dose, focus === "aerobic" ? "RPE 5–6" : "高质量，不追疲劳", focus === "speed" ? "2–3 min" : "见组次"),
      dateStr: day, weekday: weekday(day), phase, note: "独立于力量训练；同日若有上肢课，错时分开完成。" }];
  }
  function generate(athlete, config, extras = {}) {
    const c = { ...config, cond: { perWeek: 0, metcon: "none", ...config.cond }, deload: { mode: "phase", drop: 40, ...config.deload },
      clusterGen: { lifts: [], rest: 15, ...config.clusterGen } };
    c.clusterGen.rest = Math.min(45, Math.max(10, Math.round(n(c.clusterGen.rest) || 15)));
    // 五维分型 + 专项位置 + 结构比率：驱动周课表宏观结构、力-速曲线主辅项动作选择与组次强度。
    const typing = typeof AthleteTyping !== "undefined" ? AthleteTyping.classify(athlete, extras.team || [athlete]) : null;
    const s = { ...athlete, schedule: scheduleFor(athlete, c), typingAdjust: typing ? typing.adjust : null };
    if (typing?.adjust.olyFocus && (!s.olyFocus || s.olyFocus === "auto")) s.olyFocus = typing.adjust.olyFocus;
    const p = profile(s), bp = buildBlueprint(s, p, typing, c);
    const days = [], calendar = [], conditioning = [], warnings = [...p.warnings], exposures = new Map();
    if (typing && typing.complete < 5) warnings.push("五维分型数据不全（" + typing.dims.filter((d) => !d.code).map((d) => "维度" + d.dim + "缺" + d.missing.join("/")).join("；") + "），已按已有体测、专项与位置进行个体化定制。");
    if (c.reference && !(athlete.schedule || []).length && s.schedule.length) warnings.push("周一/三/五专项为参考表模板，并非已确认赛程；可在运动员档案填写实际安排。");
    if (c.cond.perWeek && s.schedule.some((x) => !/休息|不可训练/.test(x.content || ""))) warnings.push("已有专项安排：优先保留实际安排，不额外叠加专项体能间歇。");
    if (s.contrastMode && s.contrastMode !== "none") warnings.push(c.reference ? "参考表模板不插入对比组；取消参考表模式可启用个体化复合对比提速处方。" : "已启用复合/法式对比提速逻辑：主蹲后自动衔接轻负重弹道蹲跳/中腿跳。");
    const monday = plus(c.startDate, -((new Date(c.startDate + "T12:00:00Z").getUTCDay() + 6) % 7));
    const stableSquat = (s.squatVariant === "box" || bp.fvMode === "velocity_deficit" || bp.leverProfile === "heavy_momentum") && allowed("box_squat", s, c) ? "box_squat" : "back_squat";
    let week = 0;
    for (const phase of PHASE_ORDER) {
      const len = c.phaseWeeks[phase] || 0;
      for (let w = 1; w <= len; w++) {
        const base = plus(monday, week++ * 7), block = period(phase, w, len, c, week, bp);
        const thisWeek = scheduleWeek(s, c, base, week, bp).map((slot) => buildDay(s, c, p, slot, phase, w, len, week, block, stableSquat, exposures, bp));
        thisWeek.forEach((d) => d.warnings.forEach((msg) => warnings.push(d.dateStr + " " + msg)));
        if (thisWeek.length < c.sessionDays) warnings.push("第" + week + "周仅排" + thisWeek.length + "课：起始日、休息日或比赛冲突");
        for (const day of thisWeek) {
          for (const row of day.rows.filter((r) => r.policy?.respectFive)) applyFiveMinimum(s, days, day, row);
          days.push(day);
        }
        const separate = conditioningWeek(s, c, p, base, phase, block, thisWeek, bp).map((r) => ({ ...r, week }));
        conditioning.push(...separate);
        calendar.push({ week, phaseKey: phase, phaseName: PHASES[phase].name, blockName: block.label, days: Array.from({ length: 7 }, (_, i) => {
          const date = plus(base, i), day = thisWeek.find((d) => d.dateStr === date), wk = weekday(date);
          const special = s.schedule.filter((x) => x.day === wk && !/休息|不可训练/.test(x.content || "")).map((x) => x.content).join("；");
          const label = date < c.startDate ? "计划未开始" : matchDistance(s, date, c) === 0 ? "比赛" : day ? [special, day.title].filter(Boolean).join("＋") : special ? special + (c.reference && phase === "gpp" && w === 12 ? "（建议减量）" : "") : "完全休息";
          return { date, weekday: wk, label: separate.some((r) => r.dateStr === date) ? (label === "完全休息" ? "专项体能（独立）" : label + "＋专项体能（独立）") : label };
        }) });
      }
    }
    // 生成计划时预设群聚1×15：只作用于已开放切换（熟练、非减量）的颈后急推 / 高翻（地面·悬垂）/ 中腿拉。
    const clusterLifts = new Set((c.clusterGen.lifts || []).flatMap((k) => k === "clean" ? ["power_clean", "hang_power_clean"] : [k]).filter((k) => DUAL.includes(k)));
    let clustered = 0;
    if (clusterLifts.size) for (const day of days) for (const row of day.rows) {
      if (!row.olySwitch || !clusterLifts.has(row.liftId) || !mutable(day, row) || (s.exerciseHolds || []).includes(row.liftId)) continue;
      setRowMode(s, day, row, "cluster15", "plan", 1);
      clustered++;
    }
    if (clusterLifts.size && !clustered) warnings.push("已选择群聚组，但本计划没有可切换的颈后急推/高翻/中腿拉（需熟练度已确认且非减量课）。");
    return { engineVersion: VERSION, profile: p, blueprint: bp, warnings: [...new Set(warnings)], days, calendar, conditioning,
      specialtySchedule: s.schedule.filter((x) => !/休息|不可训练/.test(x.content || "")), typing, clusterPlan: { lifts: [...clusterLifts], rest: c.clusterGen.rest, rows: clustered } };
  }
  /* 教练调整组次时统一按普列平表平滑换算负荷（涵盖中腿拉、高翻、高拉、负重引体、单腿杠铃/哑铃与全部力量/辅助动作） */
  function coachPrilepinPolicy(s, day, row, sets, reps, basePolicy) {
    const id = row.liftId, scheme = prilepin(sets, reps), base3 = prilepin(3, 3);
    const oldSets = row.struct?.type === "cluster" ? 15 : row.struct?.sets || 3;
    const oldReps = row.struct?.type === "cluster" ? 1 : row.struct?.reps || 3;
    const oldScheme = prilepin(oldSets, oldReps);
    const mode = sets + "x" + reps, gate = day.phaseKey !== "gpp" && row.kind === "power";
    const info = { schemePct: scheme.pct, zone: scheme.zone.label, total: scheme.total, mode, general: true };
    if (id === "mid_thigh_pull" && !row.segment) {
      const mt = midThighOpening(s, id, sets, reps, progress("mid-thigh-traditional", day.phaseKey === "gpp" ? 80 : 75, 90, { index: basePolicy?.index || 0, gate }), day.context);
      if (mt && mt.key !== "mid-thigh-traditional") return mt;
    }
    if (id === "high_pull") {
      const cleanBase = day.phaseKey === "gpp" ? 80 : 75;
      const r1 = (x) => Math.round(x * 10) / 10;
      const pct = sets === 3 && reps === 3 ? cleanBase : sets === 3 && reps === 5 ? cleanBase : r1(cleanBase * scheme.pct / base3.pct);
      const bonusKg = sets * reps <= 10 ? 2.5 : 0;
      return progress("high-pull-coach-" + mode, pct, Math.min(95, pct + 10), { index: basePolicy?.index || 0, gate, bonusKg, prilepin: info });
    }
    if (row.segment || (basePolicy?.openingWeight != null && id === "weighted_pullup")) {
      const bw = n(s.weight) || 0, prevExt = row.weight ?? basePolicy.openingWeight ?? 0;
      const impliedMax = (bw + prevExt) / (oldScheme.pct / 100);
      const nextExt = bw > 0 ? Math.max(0, round(impliedMax * (scheme.pct / 100) - bw, 2.5)) : Math.max(0, round(prevExt * (scheme.pct / oldScheme.pct), 2.5));
      return { ...basePolicy, key: (basePolicy.key || "pull") + "-prilepin-" + mode, openingWeight: nextExt,
        openingSource: (basePolicy.openingSource || "负重引体基线") + " · 普列平" + mode.replace("x", "×") + "（" + scheme.pct + "%）换算" };
    }
    const e = estimate(s, id, day.context);
    if (e) {
      const r1 = (x) => Math.round(x * 10) / 10;
      let pct = scheme.pct;
      if (BALLISTIC_LIGHT.has(id)) pct = r1(60 * (scheme.pct / base3.pct));
      else if (DUAL.includes(id) || ["power_snatch", "split_jerk", "push_press"].includes(id)) {
        const clean3 = basePolicy?.start != null ? basePolicy.start : day.phaseKey === "gpp" ? 80 : 75;
        pct = r1(clean3 * (scheme.pct / base3.pct));
      }
      return progress("prilepin-coach-" + mode, pct, Math.min(95, pct + 7.5), { index: 0, gate, prilepin: info });
    }
    if (row.weight != null && row.weight > 0) {
      const step = increment(id, row.unit), ratio = scheme.pct / oldScheme.pct;
      const nextKg = row.unit === "kg减载"
        ? Math.max(0, round(row.weight / ratio, step))
        : Math.max(step, round(row.weight * ratio, step));
      return { ...rir("prilepin-fallback-" + mode, false), gate, openingWeight: nextKg,
        openingSource: (row.plannedSource || "轻量起点") + " · 普列平" + mode.replace("x", "×") + "换算" };
    }
    return { ...rir("prilepin-coach-" + mode, false), gate };
  }
  function setRowMode(s, day, row, preset, origin, clusterStartWeek, opts = {}) {
    const base = row.traditional;
    if (preset === "cluster15") {
      const start = ["gpp", "power"].includes(day.phaseKey) ? 80 : 75;
      row.struct = { ...struct(1, 1), type: "cluster", segments: 15, intraRest: row.struct?.type === "cluster" && row.struct.intraRest ? row.struct.intraRest : day.context?.clusterRest || 15, preset };
      row.repMin = row.repMax = 1;
      const gate = day.phaseKey !== "gpp";
      row.policy = progress("cluster", start, 90, { gate, index: Math.max(0, day.weekInPhase - clusterStartWeek) });
      // 中腿拉群聚同样从 3×3 基线按普列平表取负荷（群聚15个单次按总次数落在80–90%带）。
      row.policy = midThighOpening(s, row.liftId, 15, 1, row.policy, day.context);
      row.clusterStartWeek = clusterStartWeek;
    } else if (preset === "custom") {
      const nextPolicy = coachPrilepinPolicy(s, day, row, opts.sets, opts.reps, base.policy);
      row.struct = { ...struct(opts.sets, opts.reps), preset };
      row.repMin = row.repMax = opts.reps;
      row.policy = nextPolicy;
      delete row.clusterStartWeek;
    } else {
      row.struct = preset === "default" ? { ...base.struct } : { ...struct(3, preset === "trad5" ? 5 : 3), preset };
      row.repMin = row.repMax = row.struct.reps;
      row.policy = preset === "trad5" && base.policy.start != null
        ? { ...base.policy, start: 77.5, key: base.policy.key + "-trad5" } : base.policy;
      // 中腿拉任一传统组次都以 3×3 = 150% 悬垂高翻为基线，经普列平表换算；缺高翻测试时沿用原规则。
      const mt = midThighOpening(s, row.liftId, row.struct.sets, row.struct.reps, base.policy, day.context);
      if (mt !== base.policy) row.policy = mt;
      delete row.clusterStartWeek;
    }
    row.modeSource = origin;
    delete row.hrCue;
    applyLoad(s, row, day.context);
  }
  function startSession(s, plan, di) {
    const day = plan.days[di];
    if (!currentPolicy(plan) || !day || day.started || ["locked", "completed"].includes(day.status) || day.locked) return false;
    for (const r of day.rows) {
      if (r.modeSource === "preview" && mutable(day, r)) setRowMode(s, day, r, "default", "default");
    }
    day.started = true;
    return true;
  }
  function chooseMode(s, plan, di, ri, preset, opts = {}) {
    const day = plan.days[di], row = day?.rows[ri];
    const custom = preset === "custom" && Number.isInteger(opts.sets) && Number.isInteger(opts.reps) && opts.sets >= 1 && opts.sets <= 8 && opts.reps >= 1 && opts.reps <= 20;
    if (!currentPolicy(plan) || !row?.olySwitch || !DUAL.includes(row.liftId) || !mutable(day, row)
      || !(["cluster15", "trad3", "trad5"].includes(preset) || custom) || (s.exerciseHolds || []).includes(row.liftId)) return 0;
    const oldAnchor = row.clusterStartWeek;
    startSession(s, plan, di);
    const anchor = oldAnchor ?? day.weekInPhase;
    setRowMode(s, day, row, preset, "coach", anchor, opts);
    let changed = 1;
    for (const future of plan.days) {
      if (future.dateStr <= day.dateStr || future.started) continue;
      for (const r of future.rows) {
        // 生成计划时预设的群聚（plan）由教练逐课改动，不被本课的切换覆盖。
        if (r.liftId !== row.liftId || !r.olySwitch || !mutable(future, r) || r.modeSource === "plan") continue;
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
    const nextPolicy = coachPrilepinPolicy(s, day, row, sets, reps, row.policy);
    row.struct = struct(sets, reps);
    row.repMin = reps;
    row.repMax = reps;
    row.policy = nextPolicy;
    row.baseNote = ex(row.liftId).cues + (row.liftId === "mid_thigh_pull" && nextPolicy.prilepin && !nextPolicy.prilepin.general
      ? "；教练手动改组次，按普列平表由3×3基线换算"
      : "；教练手动调整组次，已按普列平表自动换算负荷");
    row.traditional = { struct: { ...row.struct }, policy: row.policy };
    delete row.minimum5x5;
    applyLoad(s, row, day.context);
    return true;
  }
  /* 群聚组心率状态：支持实时监控记录（单次间歇被延长次数、平均单次间歇、本组峰值）以及常规峰值/1分钟恢复心率 vs 个人恢复上限。
     心率只与RPE共同使用，单独不授权加重；缺心率记录时按原RPE规则。 */
  function clusterHrStatus(hr, intraRest) {
    if (!hr || typeof hr !== "object") return null;
    const base = n(hr.baseRest) || n(intraRest) || 15, avg = n(hr.avgRest), max = n(hr.maxHr), rec = n(hr.recHr), target = n(hr.target);
    const reps = Math.max(1, n(hr.reps) || 15), ext = Math.max(0, n(hr.extended) || 0);
    if (avg == null && max == null && rec == null && n(hr.extended) == null) return null;
    const over = target && max != null ? max - target : 0, recOver = target && rec != null ? rec - target : 0;
    const reasons = [];
    if (avg != null && avg >= base + 15) reasons.push("平均单次间歇" + Math.round(avg) + " s");
    if (ext >= Math.ceil(reps / 3)) reasons.push(ext + "次因心率延长");
    if (over >= 15) reasons.push("峰值超上限" + Math.round(over) + " bpm");
    if (recOver > 0) reasons.push("恢复心率" + Math.round(rec) + " bpm高于上限" + Math.round(target));
    if (reasons.length) return { status: "strained", label: "恢复不足", reason: reasons.join("、"), base, avg };
    if ((avg == null || avg <= base + 5) && ext <= Math.floor(reps / 7) && over <= 5 && recOver <= 0) return { status: "good", label: "恢复良好", reason: "", base, avg };
    return { status: "moderate", label: "恢复一般", reason: "", base, avg };
  }
  function feedback(s, plan, di, ri, actual) {
    if (!currentPolicy(plan)) return legacyFeedback(s, plan, di, ri, actual);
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
    const v6 = modernLoad(day.context?.loadModel);
    const step = v6 ? increment(row.liftId, row.unit) : row.unit === "kg/手" ? 1 : 2.5, rm = row.rm || measured(s, row.liftId), bonus = q.bonusKg || 0;
    const actualPct = q.start != null && rm ? (row.workingPct != null && weight === row.weight ? row.workingPct : Math.max(0, (weight - bonus) / rm * 100)) : null;
    const pctStep = q.step ?? 2.5, rmLabel = q.referenceLabel || (q.referenceLift ? "高翻1RM" : "1RM");
    // 群聚组：心率（实时间歇延长次数、平均单次间歇、峰值/恢复心率 vs 个人上限）与RPE共同决定下次负荷。
    const hrInput = actual.clusterHR || ((n(actual.peakHR) != null || n(actual.recHR) != null) && n(actual.clusterTargetHR) != null
      ? { target: n(actual.clusterTargetHR), maxHr: n(actual.peakHR), recHr: n(actual.recHR), baseRest: row.struct.intraRest, reps: sets } : null);
    const hr = isCluster ? clusterHrStatus(hrInput, row.struct.intraRest) : null;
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
      if (actualPct != null) nextPct = Math.max(0, (nextWeight - bonus) / rm * 100);
      nextReps = row.repMin;
      action = v6 && weight === 0 && BODY_LOAD.has(row.liftId)
        ? "未达标准：保持0 kg外加，增加辅助或换更容易变式"
        : "未达质量、功率或完成标准：降负荷，复核技术与恢复";
    } else if (hr?.status === "strained" && rpe > row.targetRpe - .5) {
      if (rpe > row.targetRpe && actualPct != null) {
        nextPct = Math.max(0, actualPct - pctStep);
        nextWeight = round(rm * nextPct / 100 + bonus, step);
      } else if (rpe > row.targetRpe) nextWeight = Math.max(0, weight - step);
      action = "群聚心率恢复不足（" + hr.reason + "）且RPE " + rpe + "接近/高于目标" + row.targetRpe + "：" + (nextWeight < weight ? "下调一档" : "维持重量") + "，下次单次间歇起点+5 s";
    } else if (power && (actual.quality !== true || (q.gate && powerLoss == null))) {
      action = q.gate ? "待确认输出质量与功率损失≤5%，维持重量" : "功率与技术未确认，维持重量";
    } else if (rpe <= row.targetRpe && full) {
      if (reps < row.repMax && !isCluster) {
        nextReps = Math.min(row.repMax, reps + 1);
        action = "保持重量，每组多做1次，达上限再加重";
      } else if (q.start != null && actualPct != null && weight > 0) {
        const inc = hr?.status === "strained" ? 0 : hr?.status === "good" && rpe <= row.targetRpe - 1.5 ? pctStep * 2 : pctStep;
        nextPct = Math.min(q.cap, actualPct + inc);
        nextWeight = round(rm * nextPct / 100 + bonus, step);
        nextReps = row.repMin;
        const hrNote = hr ? "（心率" + hr.label + "，RPE " + rpe + "）" : "";
        action = inc === 0 ? "RPE达标但群聚心率恢复不足" + hrNote + "：维持负荷，先把单次间歇延长到能回落再加重"
          : nextPct > actualPct ? "合格" + hrNote + "：下次目标加" + Math.round(inc * 100) / 100 + "个" + rmLabel + "百分点（不超过计划上限）" : "已达到本组次负荷上限，保持或切换下一处方";
      } else if (q.start != null && !(v6 && weight > 0 && rpe < row.targetRpe && firstRir !== 1)) {
        action = "未校准e1RM且余量不足以确认加重，先维持";
      } else if (!q.holdIncrease && hr?.status !== "strained" && (weight > 0 || (v6 && ["landmine_press", "explosive_landmine_press", "landmine_lateral_press", "landmine_rotation", "weighted_pushup"].includes(row.liftId) && rpe < row.targetRpe)) && (!q.fixedRir || firstRir == null || firstRir >= 2)) {
        nextWeight = row.unit === "kg减载" ? Math.max(0, weight - step) : Math.max(weight + step, round(weight * 1.025, step));
        nextReps = row.repMin;
        action = row.unit === "kg减载" ? "完成且保留余量，下次减小辅助" : "完成次数且保留余量，按器械最小增量递进";
      }
    }
    const defaultRest = day.context?.clusterRest || 15;
    const nextIntraRest = hr ? Math.min(45, hr.status === "strained" ? Math.max(hr.base, Math.round(hr.avg || hr.base)) + 5 : hr.status === "good" ? Math.max(defaultRest, hr.base - 5) : hr.base) : null;
    startSession(s, plan, di);
    const h = { id, exerciseId: row.liftId, mode: prescriptionMode(row), unit: row.unit, date: feedbackDate,
      time: new Date().toISOString(), phase: day.phaseKey, policyKey: q.key, deload: row.deload, weight, sets, reps, rpe,
      firstRir, powerLoss, nextWeight, nextPct, nextReps, action, impaired, ...(v6 ? { rmAtFeedback: rm ?? null } : {}), quality: actual.quality === true, pain: !!actual.pain,
      ...(hr ? { hrStatus: hr.status, clusterHR: { ...hrInput }, nextIntraRest } : {}) };
    (s.trainingHistory ||= []).push(h);
    row.actual = { ...actual, weight, sets, reps, rpe, firstRir, bestPower: best, outputPower: output, powerLoss };
    row.status = "completed";
    let updated = 0;
    for (const d of plan.days) if (d.dateStr > feedbackDate) for (const r of d.rows) {
      if (r.liftId !== row.liftId || !mutable(d, r)) continue;
      if (nextIntraRest && r.struct?.type === "cluster" && !actual.pain) { r.struct.intraRest = nextIntraRest; r.rest = clusterRest(nextIntraRest); }
      if (actual.pain) {
        r.status = "locked";
        r.note += "；疼痛反馈，暂停并待教练确认";
        updated++;
      } else if (!row.deload && r.unit === h.unit && (
        (d.phaseKey === h.phase || row.liftId === "weighted_pullup") && r.policy.key === h.policyKey && prescriptionMode(r) === h.mode
        || v6 && ["aux", "core"].includes(r.kind) && !r.segment && r.policy.openingWeight == null)) {
        applyLoad(s, r, d.context, v6);
        if (r.policy.respectFive) applyFiveMinimum(s, plan.days, d, r);
        (r.revisions ||= []).push({ feedbackId: id, time: h.time });
        updated++;
      } else if (r.policy.respectFive && !row.deload && h.mode === "5x5") {
        applyLoad(s, r, d.context, v6);
        applyFiveMinimum(s, plan.days, d, r);
        (r.revisions ||= []).push({ feedbackId: id, time: h.time });
        updated++;
      }
    }
    return { ...h, updated };
  }
  return { VERSION, currentPolicy, DUAL, CURATED, INTRODUCED, NEW_DEFAULTS, POWER, TESTS, PHASE, FOCUS, RULES, profile, buildBlueprint, allowed, measured,
    generate, feedback, chooseMode, startSession, editTraditional, repDose, prescriptionMode, mutable, mode, unit, plus, diff,
    DECEL_IDS, PREHAB_IDS, LATERAL_IDS, UNILATERAL_DB_IDS, CORE_EXPANDED_IDS, INDIV_LIBRARY_IDS, SPLIT_SQUAT_FAMILY, CORE_FAMILIES, ADDED_LIBRARY,
    DECEL_DEFAULTS: ADDED_LIBRARY, LIBRARY_VERSION, PRILEPIN, prilepin, hangAnchor, cleanBenchmark, clusterHrStatus, MTP_BASE_PCT, SNATCH_FROM_CLEAN, HANG_FROM_FLOOR };
})();
