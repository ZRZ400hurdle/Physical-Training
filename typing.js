/* ============================================================
 * typing.js — 运动员五维 24 型体能分类与个体化抗阻处方指令（纯计算，无 DOM / 存储）
 * 依据：《运动员五维24型体能分类体系》参考手册（9 项基础体测 → 生物力学比率 + 队内标准分）
 * 输出：每个维度 1 个定量标签 + 多维个体化处方策略（驱动周课表推拉/上下肢课次配比、力-速曲线主项变式与组次、
 *       次主项/单腿/后链方向特异性动作选择、增强式与减速防伤递进）。
 * ============================================================ */
"use strict";
const AthleteTyping = (function () {
  const n = (x) => (x === "" || x == null || !Number.isFinite(Number(x)) ? null : Number(x));
  const r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);

  /* 9 项输入：身高、体重、深蹲、卧推、硬拉、高翻、CMJ、30m、负重引体附加负重 */
  const INPUTS = [
    ["height", "身高 cm"], ["weight", "体重 kg"], ["squat", "深蹲1RM"], ["bench", "卧推1RM"], ["deadlift", "硬拉1RM"],
    ["clean", "高翻1RM（地面/悬垂）"], ["vj", "CMJ反向纵跳 cm"], ["sprint30", "30米冲刺 s"], ["pullupLoad", "负重引体外加kg（含次数）"],
  ];

  /* 队内样本不足（同性别 <3 人）时的临时参考常模：成年竞技运动员粗略均值/标准差，仅作占位，建档人数够后自动改用队内 Z 分数 */
  const REF = {
    male: { SQrel: [1.6, .3], PCrel: [1.05, .18], DLrel: [1.9, .3], CMJ: [55, 8], v30: [7.06, .3], W: [85, 11], Ppeak: [5000, 650], Prel: [59, 6], p30: [600, 80], PUrel: [1.25, .15] },
    female: { SQrel: [1.3, .25], PCrel: [.8, .15], DLrel: [1.6, .25], CMJ: [40, 6], v30: [6.19, .25], W: [68, 9], Ppeak: [3400, 450], Prel: [50, 6], p30: [421, 60], PUrel: [1.05, .12] },
  };

  function pullSystemMax(s, W) {
    const load = n(s.pullupLoad), reps = n(s.pullupLoadReps), body = n(s.pullup);
    if (load > 0 && reps >= 1 && reps <= 10) return { PU: (W + load) * (1 + reps / 30), basis: "负重引体 +" + load + "kg×" + reps + "（与引擎同一折算：总重×(1+次数/30)）" };
    if (body >= 1) return { PU: W * (1 + Math.min(10, body) / 30), basis: "自重引体 " + body + " 次折算" };
    return null;
  }

  function metrics(s) {
    const H = n(s.height), W = n(s.weight), SQ = n(s.squat), BP = n(s.bench), DL = n(s.deadlift);
    const PC = n(s.clean) > 0 ? n(s.clean) : n(s.hangClean) > 0 ? n(s.hangClean) : null;
    const CMJ = n(s.vj), t30 = n(s.sprint30);
    const m = { H, W, SQ, BP, DL, PC, CMJ, t30 };
    if (W > 0) {
      if (SQ > 0) { m.SQrel = SQ / W; m.SQallo = SQ / Math.pow(W, .67); }
      if (PC > 0) m.PCrel = PC / W;
      if (DL > 0) m.DLrel = DL / W;
      if (H > 0) m.RPI = H / Math.cbrt(W);
      if (t30 > 0) { m.v30 = 30 / t30; m.p30 = W * m.v30; }
      if (CMJ > 0) { m.Ppeak = 51.9 * CMJ + 48.9 * W - 2007; m.Prel = m.Ppeak / W; }
      const pu = pullSystemMax(s, W);
      if (pu) { m.PU = pu.PU; m.PUbasis = pu.basis; m.PUrel = pu.PU / W; if (SQ > 0) m.PUsq = pu.PU / SQ; if (BP > 0) m.PPR = BP / pu.PU; }
    }
    if (PC > 0 && SQ > 0) m.CSR = PC / SQ;
    if (DL > 0 && SQ > 0) m.HK = DL / SQ;
    if (BP > 0 && SQ > 0) m.UL = BP / SQ;
    return m;
  }

  const erf = (x) => { const t = 1 / (1 + .3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
  const cdf = (z) => .5 * (1 + erf(z / Math.SQRT2));

  /* 计算单个指标的 Z 与百分位：同性别队内 ≥3 人用队内，否则参考常模 */
  function standardizer(team, sex) {
    const ref = REF[sex] || REF.male;
    const pool = (team || []).filter((t) => (t.gender === "female" ? "female" : "male") === sex).map(metrics);
    const cache = {};
    function stats(key) {
      if (cache[key]) return cache[key];
      const vals = pool.map((m) => m[key]).filter((v) => Number.isFinite(v));
      if (vals.length >= 3) {
        const mu = vals.reduce((a, b) => a + b, 0) / vals.length;
        const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mu) * (b - mu), 0) / (vals.length - 1));
        if (sd > 1e-9) return (cache[key] = { mu, sd, vals, source: "队内" + vals.length + "人" });
      }
      const [mu, sd] = ref[key] || [null, null];
      return (cache[key] = mu == null ? null : { mu, sd, vals: null, source: "参考常模" });
    }
    return {
      z(key, v) { const st = stats(key); return st && Number.isFinite(v) ? (v - st.mu) / st.sd : null; },
      pct(key, v) {
        const st = stats(key);
        if (!st || !Number.isFinite(v)) return null;
        if (st.vals && st.vals.length >= 4) return 100 * st.vals.filter((x) => x < v).length / Math.max(1, st.vals.length - 1);
        return 100 * cdf((v - st.mu) / st.sd);
      },
      source(key) { const st = stats(key); return st ? st.source : "缺"; },
    };
  }

  /* 条件 → 余量（>0 满足），按尺度归一化以便在都不满足时找到最近类型 */
  const ge = (v, t, sc) => (v == null ? null : (v - t) / sc);
  const le = (v, t, sc) => (v == null ? null : (t - v) / sc);
  const within = (v, a, b, sc) => (v == null ? null : Math.min(v - a, b - v) / sc);
  const all = (...xs) => (xs.some((x) => x == null) ? null : Math.min(...xs));
  const any = (...xs) => { const ok = xs.filter((x) => x != null); return ok.length ? Math.max(...ok) : null; };

  const TYPES = {
    "01": ["弹性力量赤字型", "肌腱弹性与神经募集极强，绝对力量底座偏弱。"],
    "02": ["重甲慢速力量型", "最大肌力充沛，但发力率（RFD）和高速输出明显滞后。"],
    "03": ["重负荷爆发断层型", "慢力与轻量自重弹跳尚可，中重负荷快速三伸展能力断层。"],
    "04": ["轻量弹性滞后型", "擅长重负荷发力拉升，缺乏短触地快速牵张反射（SSC）。"],
    "05": ["双弱基础待建型", "肌肉力量底座与神经速度驱动同步处于低位。"],
    "06": ["高阶均衡峰值型", "最大力量向重爆发与轻量高速的各环节转化均已达高阶平衡。"],
    "07": ["前链伸膝主导型", "股四头肌伸膝能力占优，髋伸展与后链力量相对薄弱。"],
    "08": ["后链伸髋高效型", "臀大肌与腘绳肌强悍，且能有效转化为高速水平推进。"],
    "09": ["静态后链低转化型", "慢速拉起重物能力突出，但高速奔跑中的扒地与后链刚性不足。"],
    "10": ["前后链均衡型", "髋膝发力比例协调，无显著前后链结构失衡。"],
    "11": ["垂直爆发主导型", "垂直方向冲量与起跳高度突出，水平前倾加速能力相对落后。"],
    "12": ["水平加速主导型", "起跑水平投影与步频步幅推进强，垂直深蹲跳表现相对一般。"],
    "13": ["双向高速爆发型", "垂直与水平两个矢量均处于高位，多向运动迁移能力强。"],
    "14": ["双向低速偏弱型", "垂直与水平动态输出整体偏弱，尚无明显优势发力方向。"],
    "15": ["长杠杆高效代偿型", "瘦高长肢体导致绝对杠杆吃亏，但异速力量与运动效率高。"],
    "16": ["长杠杆力量赤字型", "瘦高且核心及下肢力值真正不足，做功行程长易产生力学代偿。"],
    "17": ["短杠杆紧凑重炮型", "敦实短杠杆、力臂优势明显，单位体重的绝对力量与功率双高。"],
    "18": ["重质量高动量型", "绝对输出与对抗冲击动量极大，但体重负担拖累相对功重比。"],
    "19": ["轻量化高功重比型", "体重轻、对抗绝对动量吃亏，但自重控制与相对功率极其出色。"],
    "20": ["前侧推力过载型", "卧推明显强于引体总重，上肢前侧肌群过强、后侧拉肌群滞后。"],
    "21": ["后侧拉力主导型", "负重引体能力远超卧推，背部与屈肘拉力占优、水平推力不足。"],
    "22": ["上重下轻失衡型", "上肢肌力与体量占比过高，下肢地面产力与上肢脱节。"],
    "23": ["下强上弱断层型", "下肢底盘强劲，但上肢与躯干刚性弱，易在高速传导中漏力。"],
    "24": ["上下肢高传导均衡型", "上肢推拉平衡且与下肢力量匹配，具备良好的全身力传导结构。"],
  };

  /* 五维分型个体化抗阻与周期定制指令：
     直接驱动① 周课表宏观结构（如1推2拉平衡、3下肢力量优先）、② 力-速曲线主项变式与组次曲线（如暂停背蹲5×6筑基 vs 坐箱启动6×3+蹲跳对比）、
     ③ 次主项/单腿/后链方向特异性动作池、④ 上肢推拉对抗结构、⑤ 增强式/减速/防伤与三维核心配置 */
  const ADJUST = {
    "01": { fvMode: "force_deficit", squatPref: ["pause_squat", "back_squat"], coMainPref: ["front_squat", "back_squat"], unilateralPref: ["split_squat", "weighted_step_up"], deficits: ["squat", "unilateral"],
      note: "力量赤字筑基：保留弹性强项，主项改用暂停背蹲/背蹲中等容量高张力（如5×6→5×5→4×4）消除底部借力，强化单腿杠铃力量底座。" },
    "02": { fvMode: "velocity_deficit", squatPref: ["box_squat", "back_squat"], coMainPref: ["barbell_squat_jump", "rack_quarter_squat"], unilateralPref: ["weighted_step_up", "reverse_lunge"],
      jumps: ["depth_jump", "tuck_jump", "box_jump", "pogo_jump"], olyFocus: "snatch", extra: { lower: ["barbell_squat_jump", "mid_thigh_jump"] },
      note: "破重甲提发力率（RFD）：摒弃高次数慢蹲疲劳，采用箱蹲静态向心爆发启动（6×3→5×3→4×2）配杠铃蹲跳对比组，奥举侧重高抓/悬垂高翻低次数极速输出。" },
    "03": { fvMode: "heavy_power_gap", squatPref: ["front_squat", "back_squat"], coMainPref: ["clean_pull", "rack_pull"], unilateralPref: ["weighted_step_up", "bulgarian_split_squat"],
      olyFocus: "pull", extra: { lower: ["clean_pull", "high_pull"] },
      note: "桥接中重负荷三伸展：主蹲前置前蹲强化接杠躯干刚性，加密中腿拉/高翻拉/杠铃高拉重负荷快速拉升。" },
    "04": { fvMode: "reactive_stiffness", squatPref: ["back_squat", "box_squat"], coMainPref: ["rack_quarter_squat", "split_quarter_squat"], unilateralPref: ["weighted_step_up", "bulgarian_split_squat"],
      deficits: ["ankle"], jumps: ["pogo_jump", "drop_jump", "depth_jump", "single_leg_hop"], extra: { elastic: ["pogo_jump", "straight_knee_jump"] },
      note: "补短触地SSC与关节刚度：省去冗余高次数深蹲酸痛（储备期改4×6精炼组次），强化专项膝角1/4蹲刚度、负重提踵与短触地反应跳。" },
    "05": { fvMode: "structural_foundation", splitBias: "foundation", squatPref: ["box_squat", "back_squat"], coMainPref: ["zercher_squat", "goblet_squat"], unilateralPref: ["split_squat", "reverse_lunge"],
      deficits: ["squat", "core"], coreCount: 2, jumpVolume: .75, decel: ["snap_down", "drop_landing"],
      note: "解剖适应与动作模式筑基：主辅项采用控制节奏4×8+泽奇蹲/高脚杯蹲+原地分腿蹲建立稳定力线，屏蔽超最大1/4蹲，跳跃量×0.75。" },
    "06": { fvMode: "peak_undulating", squatPref: ["back_squat", "box_squat"], coMainPref: ["front_squat", "rack_quarter_squat"], unilateralPref: ["weighted_step_up", "lateral_step_up"],
      decel: ["lateral_decel_cut", "cut_45_stick"],
      note: "高阶波浪转化：采用低酸痛波浪强度（4×5与4×3/箱蹲交替）与多向单侧动作，最大化专项高速迁移。" },
    "07": { chainBias: "quad_dominant", coMainPref: ["deadlift", "rdl"], hingePref: ["hip_thrust", "rdl", "nordic_curl"], deficits: ["posterior"], prehab: ["nordic_curl", "reverse_nordic"],
      note: "纠偏前链过强：次主项由股四蹲类改为硬拉/重RDL后链主项，强化臀推与北欧挺腘绳肌离心防伤。" },
    "08": { chainBias: "hip_fast", coMainPref: ["front_squat", "pause_squat"], hingePref: ["single_leg_rdl", "hip_thrust"], jumps: ["bounds", "broad_jump"],
      note: "发挥后链速度优势、补股四伸膝：次主项锁定前蹲/暂停蹲补膝主导肌力，后链改单腿RDL减脊柱轴向疲劳。" },
    "09": { chainBias: "hip_slow", coMainPref: ["front_squat", "box_squat"], hingePref: ["hip_thrust", "single_leg_rdl", "kb_swing"], deficits: ["ankle"], jumps: ["bounds", "single_leg_hop", "pogo_jump"],
      note: "打通静态后链向高速扒地转化：后链由慢速拉改为爆发顶髋臀推/单腿RDL/壶铃摆动，前置跨步跳与踝刚度。" },
    "10": { chainBias: "balanced", note: "前后链均衡：维持双侧蹲与髋铰链协调配比。" },
    "11": { vectorBias: "vertical", hingePref: ["hip_thrust", "rdl"], unilateralPref: ["lateral_step_up", "reverse_lunge", "weighted_step_up"], deficits: ["lateral"],
      jumps: ["bounds", "broad_jump", "lateral_bound"], decel: ["sprint_to_stop", "cut_45_stick"], extra: { elastic: ["broad_jump", "bounds"] },
      note: "补齐水平推进与额状面矢量：抗阻注入杠铃臀推（水平力矢量）、侧向登阶/哥萨克蹲及冲刺急停。" },
    "12": { vectorBias: "horizontal", coMainPref: ["front_squat", "rack_quarter_squat"], unilateralPref: ["weighted_step_up", "bulgarian_split_squat"],
      jumps: ["box_jump", "depth_jump", "tuck_jump", "skater_jump"], decel: ["sl_drop_landing", "lateral_decel_cut"], extra: { elastic: ["box_jump", "tuck_jump"] },
      note: "补齐垂直冲量与单腿离心制动：强化垂直轴向蹲、杠铃负重登阶与单腿着陆制动控制。" },
    "13": { vectorBias: "bidirectional_fast", unilateralPref: ["cossack_squat", "barbell_lateral_lunge", "weighted_step_up"], deficits: ["lateral"],
      jumps: ["lateral_bound", "skater_jump"], decel: ["lateral_decel_cut", "lateral_bound_stick", "cut_45_stick"], extra: { elastic: ["lateral_bound", "skater_jump"] },
      note: "双向高速多维强化：加密杠铃哥萨克蹲/侧箭步蹲与高速切入制动。" },
    "14": { vectorBias: "bidirectional_slow", deficits: ["squat"], jumpVolume: .85, decel: ["snap_down", "drop_landing"],
      note: "双向低速稳扎稳打：优先夯实双侧与单侧抗阻肌力，跳跃量×0.85。" },
    "15": { leverProfile: "tall_lever", squatPref: ["box_squat", "front_squat", "back_squat"], coMainPref: ["zercher_squat", "front_squat"], coreCount: 2, deficits: ["core", "lateral"],
      note: "长杠杆护腰与刚性传导：偏好箱蹲/前蹲/泽奇蹲降低长股骨腰椎剪切力，每课双核心锁死骨盆。" },
    "16": { leverProfile: "tall_lever", fvMode: "structural_foundation", squatPref: ["box_squat", "back_squat"], coMainPref: ["zercher_squat", "goblet_squat"], coreCount: 2,
      deficits: ["squat", "core"], jumpVolume: .80, prehab: ["spanish_squat_iso", "soleus_iso"],
      note: "长杠杆赤字保护：采用箱蹲/泽奇蹲与稳定单侧动作筑基，双核心抗屈曲抗侧屈，跳跃量×0.80并护髌腱。" },
    "17": { leverProfile: "compact_cannon", jumps: ["depth_jump", "box_jump"],
      note: "短杠杆重炮：发挥机械力臂优势，保持高功率举重衍生与快速增强式。" },
    "18": { leverProfile: "heavy_momentum", squatPref: ["box_squat", "back_squat"], unilateralPref: ["weighted_step_up", "reverse_lunge"],
      deficits: ["unilateral", "lateral"], jumpVolume: .75, prehab: ["spanish_squat_iso", "soleus_iso"], decel: ["snap_down", "sl_drop_landing"],
      note: "大体重关节减负：主蹲优先箱蹲减少髌股剪切，高冲击跳跃×0.75，有氧改风阻单车/划船机零冲击。" },
    "19": { leverProfile: "light_agile", upperPushPref: ["incline_bench", "bench_press", "landmine_lateral_press"], coreCount: 2, deficits: ["push", "lateral", "squat"],
      note: "轻量抗冲撞增甲：加密上斜卧推、地雷杠分腿对抗推、哥萨克蹲与重负荷农夫走提升对抗稳定性。" },
    "20": { upperBalance: "push_overloaded", splitBias: "pull_rebalance", upperPushPref: ["pause_bench", "landmine_press", "db_deadbug_press"], upperPullPref: ["barbell_row", "cable_row", "face_pull"],
      deficits: ["pull"], prehab: ["band_external_rotation", "prone_ytw"],
      note: "前侧推力过载重塑：周课表自动转为「1推2拉」（增设上肢水平拉与肩胛平衡专课），推课改护肩地雷杠/暂停推。" },
    "21": { upperBalance: "pull_dominant", splitBias: "upper_transfer", upperPushPref: ["bench_press", "incline_bench", "landmine_lateral_press"], deficits: ["push"],
      note: "补齐上肢水平与斜向推力：保留双推课，强化杠铃卧推、上斜卧推、哑铃卧推与地雷杠抗旋对抗推。" },
    "22": { upperBalance: "upper_heavy", splitBias: "lower_priority", deficits: ["squat", "unilateral"],
      note: "纠偏上重下轻：周课表自动转为「3下肢+2上肢」（增设下肢单侧与后链力量专课），优先补齐下肢地面产力。" },
    "23": { upperBalance: "lower_strong_upper_weak", splitBias: "upper_transfer", coreCount: 2, upperPushPref: ["bench_press", "incline_bench", "landmine_press"], upperPullPref: ["barbell_row", "weighted_pullup", "db_row"],
      deficits: ["push", "pull", "core"],
      note: "消除下强上弱漏力：强化上肢推拉复合肌肥大与旋转/抗侧屈双核心传导链。" },
    "24": { upperBalance: "balanced", note: "上下肢高传导均衡：维持协调推拉与全身动力链传递。" },
  };

  function classify(s, team) {
    const sex = s.gender === "female" ? "female" : "male";
    const youth = n(s.age) != null && n(s.age) < 18;
    const st = standardizer(team, sex);
    const m = metrics(s);
    const Z = {
      SQ: st.z("SQrel", m.SQrel), PC: st.z("PCrel", m.PCrel), DL: st.z("DLrel", m.DLrel),
      CMJ: st.z("CMJ", m.CMJ), v: st.z("v30", m.v30),
    };
    Z.burst = Z.CMJ != null && Z.v != null ? (Z.CMJ + Z.v) / 2 : null;
    const P = { Prel: st.pct("Prel", m.Prel), p30: st.pct("p30", m.p30), Ppeak: st.pct("Ppeak", m.Ppeak), W: st.pct("W", m.W), PUrel: st.pct("PUrel", m.PUrel) };
    /* 手册：女性/青少年/跨专项可把固定常数阈值换成同队 Z 分数 —— 这里把男子固定阈值换算成参考 Z 再比较 */
    const adaptive = sex === "female" || youth;
    const sqT = (t) => adaptive ? { v: Z.SQ, t: (t - REF.male.SQrel[0]) / REF.male.SQrel[1], sc: .5 } : { v: m.SQrel, t, sc: .15 };
    const sqGe = (t) => { const q = sqT(t); return ge(q.v, q.t, q.sc); };
    const sqLt = (t) => { const q = sqT(t); return le(q.v, q.t, q.sc); };
    const alloZ = (t) => (t / Math.pow(REF.male.W[0], .33) - REF.male.SQrel[0]) / REF.male.SQrel[1];
    const alloT = (t) => adaptive ? ge(Z.SQ, alloZ(t), .5) : ge(m.SQallo, t, .5);
    const alloLt = (t) => adaptive ? le(Z.SQ, alloZ(t), .5) : le(m.SQallo, t, .5);
    const d = (a, b) => (a == null || b == null ? null : a - b);
    const dims = [
      { key: 1, title: "力-速曲线与爆发转化", need: ["weight", "squat", "clean", "vj", "sprint30"], rules: {
        "01": all(sqLt(1.6), any(ge(m.CSR, .68, .04), ge(d(Z.burst, Z.SQ), .75, .5))),
        "02": all(sqGe(2.0), le(m.CSR, .55, .04), ge(d(Z.SQ, Z.burst), .75, .5)),
        "03": all(sqGe(1.7), ge(Z.CMJ, 0, .5), le(m.CSR, .55, .04)),
        "04": all(sqGe(1.8), ge(m.CSR, .64, .04), ge(d(Z.PC, Z.burst), .75, .5)),
        "05": all(sqLt(1.5), le(Z.CMJ, -.5, .5), le(Z.v, -.5, .5)),
        "06": all(sqGe(2.0), within(m.CSR, .62, .68, .04), ge(Z.CMJ, .5, .5), ge(Z.v, .5, .5)),
      } },
      { key: 2, title: "下肢动力链前后侧主导", need: ["weight", "squat", "deadlift", "sprint30"], rules: {
        "07": le(m.HK, 1.10, .08),
        "08": all(ge(m.HK, 1.30, .08), ge(Z.v, .3, .5)),
        "09": all(ge(m.HK, 1.30, .08), ge(d(Z.DL, Z.v), .75, .5)),
        "10": within(m.HK, 1.10, 1.30, .08),
      } },
      { key: 3, title: "发力方向矢量偏置", need: ["weight", "vj", "sprint30"], rules: {
        "11": ge(d(Z.CMJ, Z.v), .75, .5),
        "12": ge(d(Z.v, Z.CMJ), .75, .5),
        "13": all(ge(Z.CMJ, .5, .5), ge(Z.v, .5, .5), Z.CMJ == null || Z.v == null ? null : le(Math.abs(Z.CMJ - Z.v), .75, .5)),
        "14": all(le(Z.CMJ, -.5, .5), le(Z.v, -.5, .5), Z.CMJ == null || Z.v == null ? null : le(Math.abs(Z.CMJ - Z.v), .75, .5)),
      } },
      { key: 4, title: "体型杠杆与功重比", need: ["height", "weight", "squat", "vj", "sprint30"], rules: {
        "15": all(ge(m.RPI, 43.5, 1), le(Z.SQ, 0, .5), alloT(7.5), ge(Z.burst, .3, .5)),
        "16": all(ge(m.RPI, 43.5, 1), alloLt(6.8), le(P.Prel, 30, 10)),
        "17": all(le(m.RPI, 41.0, 1), sqGe(2.0), ge(P.Prel, 70, 10)),
        "18": all(le(m.RPI, 40.5, 1), ge(P.p30, 75, 10), ge(P.Ppeak, 75, 10), le(Z.SQ, 0, .5), le(P.Prel, 50, 10)),
        "19": all(le(P.W, 25, 10), le(P.p30, 50, 10), ge(P.Prel, 75, 10), P.PUrel == null ? ge(P.Prel, 75, 10) : ge(P.PUrel, 75, 10)),
      } },
      { key: 5, title: "上肢推拉与上下肢协同", need: ["weight", "squat", "bench", "pullupLoad"], rules: {
        "20": ge(m.PPR, 1.08, .06),
        "21": le(m.PPR, .85, .06),
        "22": all(ge(m.UL, .82, .05), ge(m.PUsq, .82, .06)),
        "23": all(le(m.UL, .58, .05), le(m.PUrel, 1.15, .06)),
        "24": all(within(m.PPR, .90, 1.05, .06), within(m.UL, .62, .78, .05), m.CSR == null ? 0 : ge(m.CSR, .62, .04)),
      } },
    ];
    const label = { weight: "体重", height: "身高", squat: "深蹲1RM", bench: "卧推1RM", deadlift: "硬拉1RM", clean: "高翻1RM", vj: "CMJ纵跳", sprint30: "30米冲刺", pullupLoad: "负重引体/自重引体" };
    const result = dims.map((dim) => {
      const missing = dim.need.filter((k) => k === "pullupLoad" ? m.PU == null : k === "clean" ? !(m.PC > 0) : !(n(s[k]) > 0)).map((k) => label[k]);
      const scored = Object.entries(dim.rules).filter(([, v]) => v != null).sort((a, b) => b[1] - a[1]);
      if (missing.length || !scored.length) return { dim: dim.key, title: dim.title, code: null, missing: missing.length ? missing : ["数据不足"] };
      const [code, margin] = scored[0];
      const exact = margin >= 0;
      return { dim: dim.key, title: dim.title, code, name: TYPES[code][0], portrait: TYPES[code][1], exact, margin: Math.round(margin * 100) / 100,
        applied: exact || margin >= -.5, runnerUp: scored[1] ? scored[1][0] : null };
    });
    const adjust = mergeAdjust(result);
    return {
      sex, adaptive, metrics: {
        SQrel: r2(m.SQrel), SQallo: r2(m.SQallo), PCrel: r2(m.PCrel), DLrel: r2(m.DLrel), CSR: r2(m.CSR), HK: r2(m.HK), v30: r2(m.v30), p30: r2(m.p30),
        Ppeak: m.Ppeak == null ? null : Math.round(m.Ppeak), Prel: r2(m.Prel), RPI: r2(m.RPI), PU: r2(m.PU), PPR: r2(m.PPR), UL: r2(m.UL), PUrel: r2(m.PUrel), PUsq: r2(m.PUsq),
        zSQ: r2(Z.SQ), zPC: r2(Z.PC), zDL: r2(Z.DL), zCMJ: r2(Z.CMJ), zV: r2(Z.v), zBurst: r2(Z.burst),
      },
      zSource: st.source("CMJ"), dims: result, adjust,
      code: result.map((x) => x.code || "--").join("-"),
      complete: result.filter((x) => x.code).length,
    };
  }

  function mergeAdjust(dims) {
    const out = {
      codes: [], fvMode: null, splitBias: null, chainBias: null, vectorBias: null, leverProfile: null, upperBalance: null,
      squatPref: [], coMainPref: [], unilateralPref: [], hingePref: [], upperPushPref: [], upperPullPref: [],
      coreCount: 1, deficits: [], jumps: [], decel: [], prehab: [], extra: {}, jumpVolume: 1, olyFocus: null, notes: [],
    };
    for (const d of dims) {
      if (!d.code || !d.applied) continue;
      out.codes.push(d.code);
      const a = ADJUST[d.code] || {};
      if (a.fvMode && (!out.fvMode || d.dim === 1)) out.fvMode = a.fvMode;
      if (a.splitBias && (!out.splitBias || d.dim === 5)) out.splitBias = a.splitBias;
      if (a.chainBias) out.chainBias = a.chainBias;
      if (a.vectorBias) out.vectorBias = a.vectorBias;
      if (a.leverProfile) out.leverProfile = a.leverProfile;
      if (a.upperBalance) out.upperBalance = a.upperBalance;
      if (a.coreCount) out.coreCount = Math.max(out.coreCount, a.coreCount);
      ["deficits", "jumps", "decel", "prehab", "squatPref", "coMainPref", "unilateralPref", "hingePref", "upperPushPref", "upperPullPref"]
        .forEach((key) => (a[key] || []).forEach((k) => { if (!out[key].includes(k)) out[key].push(k); }));
      Object.entries(a.extra || {}).forEach(([type, ids]) => { if (!out.extra[type]) out.extra[type] = { ids, code: d.code }; });
      if (a.jumpVolume) out.jumpVolume = Math.min(out.jumpVolume, a.jumpVolume);
      if (a.olyFocus && !out.olyFocus) out.olyFocus = a.olyFocus;
      if (a.note) out.notes.push(d.code + " " + TYPES[d.code][0] + "：" + a.note);
    }
    return out;
  }

  function inputStatus(s) {
    const missing = INPUTS.filter(([k]) => k === "pullupLoad" ? !(n(s.pullupLoad) > 0 && n(s.pullupLoadReps) >= 1) && !(n(s.pullup) >= 1) : k === "clean" ? !(n(s.clean) > 0) && !(n(s.hangClean) > 0) : !(n(s[k]) > 0)).map(([, l]) => l);
    return { filled: INPUTS.length - missing.length, total: INPUTS.length, missing };
  }

  return { classify, metrics, inputStatus, TYPES, ADJUST, INPUTS, REF };
})();
if (typeof module !== "undefined") module.exports = AthleteTyping;
