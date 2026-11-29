/* ============================================================
 * data.js — 体能训练工作台知识库
 * 依据：NSCA 力量与体能训练基础、Bompa & Haff 周期化理论、
 *       RPE/RIR 与心率自我调节研究、增强式与短跑训练文献、
 *       王卫星《实用体能训练指南》及篮球专项体能周期训练实践
 * ============================================================ */

/* 动作库：[id, 名称, 类别, 标签, 动作要点, 所需器械, 降阶动作, 升阶动作] */
const EX_RAW = [
  ["weighted_step_up", "杠铃负重登阶（单腿上箱）", "蹲类", "下肢,单侧,力量", "颈后稳扛杠铃，选稳固台阶；只用工作腿全掌蹬起，缓慢控制下箱。默认按杠铃总重记录，可降阶为哑铃负重登阶。", "barbell,box", "db_step_up|step_up", "bulgarian_split_squat"],
  ["rack_quarter_squat", "架上1/4蹲", "蹲类", "下肢,蹲,力量", "使用安全杆固定起点并记录杆高；推算负荷仅作保守起点。", "barbell,rack", "quarter_squat|box_squat", ""],
  ["high_pull", "杠铃高拉", "奥举爆发", "下肢,髋,爆发,奥举", "由髋膝踝三伸展爆发驱动，杠贴近身体高速拉起，不做翻腕接杠；负荷与高翻一致或高翻+2.5 kg。", "barbell", "mid_thigh_pull|kb_swing", "power_clean"],
  ["weighted_pullup", "负重引体向上", "拉类", "上肢,拉,最大力量", "从静止悬垂启动，下巴过杠，不借摆动；只记录外加重量。", "pullup", "pullup|assisted_pullup", ""],
  ["explosive_landmine_press", "地雷杠爆发推举", "推类", "上肢,推,爆发,稳定", "固定杠端，站姿或半跪，快速推出、控制回程；按杠端加片重量记录。", "barbell", "mb_chest_pass|landmine_press", ""],
  ["assisted_pullup", "减载引体向上", "拉类", "上肢,拉,力量", "以固定器械减载，同机器按减载公斤记录。", "machine", "lat_pulldown", "pullup"],

  ["mid_thigh_pull", "中腿拉（动态爆发拉）", "奥举爆发", "爆发,下肢,髋", "大腿中段起始，髋膝快速伸展；不是等长 IMTP", "barbell", "kb_swing", "power_clean"],
  ["mid_thigh_jump", "中腿跳（跳耸肩）", "奥举爆发", "爆发,下肢,髋", "大腿中段起始跳耸肩，杠贴身，落地稳定", "barbell", "kb_swing", "power_clean"],
  ["db_deadbug_press", "哑铃死虫推胸", "推类", "上肢,推,核心", "腰背稳定，推举时保持死虫姿态", "db", "dead_bug", "db_bench"],
  ["weighted_pushup", "负重俯卧撑", "推类", "上肢,推,力量", "固定负重，躯干成直线，记录外加重量", "body", "pushup", "bench_press"],
  ["barbell_squat_jump", "杠铃蹲跳", "奥举爆发", "爆发,下肢,蹲", "先掌握自重跳；轻杠起跳，落地稳定，输出下降即停", "barbell", "squat_jump", "mid_thigh_jump"],
  ["split_quarter_squat", "分腿1/4蹲", "蹲类", "下肢,蹲,单侧,力量", "固定脚距和蹲深；同动作实际工作重量优先", "barbell,rack", "split_squat", "bulgarian_split_squat"],
  ["drop_jump", "跌落跳（落地即弹起）", "弹跳速度", "弹跳,下肢,增强式", "低箱起步，短触地反弹；不能稳定落地则改落地练习", "box", "drop_landing", "depth_jump"],
  ["drop_landing", "跌落落地练习", "弹跳速度", "下肢,稳定,基础", "从低箱迈下，髋膝缓冲并稳定2秒，不反弹", "box", "air_squat", "drop_jump"],
  ["straight_knee_jump", "直膝跳", "弹跳速度", "弹跳,下肢,增强式,踝", "膝保持自然微屈，踝弹性发力，不锁膝硬落地", "body", "ankle_bounce", "pogo_jump"],
  ["standing_calf_raise", "站姿提踵", "器械辅助", "下肢,踝,力量", "完整幅度，顶部停顿；哑铃记录每手重量", "db", "ankle_bounce", "pogo_jump"],
  ["seated_calf_raise", "坐姿提踵", "器械辅助", "下肢,踝,力量", "屈膝坐姿，哑铃置膝上，控制离心", "db,bench", "standing_calf_raise", "pogo_jump"],
  ["copenhagen", "哥本哈根内收肌支撑", "核心", "下肢,单侧,稳定", "短杠杆膝支撑起步，再进阶到踝支撑", "body", "side_plank", "lateral_bound"],

  /* ---------------- 主项 ---------------- */
  ['back_squat','杠铃背蹲','主项','主项,下肢,蹲,最大力量,力量','杠位稳定，膝盖朝脚尖，全脚掌着地，蹲至髋低于膝','barbell,rack','goblet_squat|box_squat','pause_squat|front_squat'],
  ['power_clean','地面高翻','主项','主项,奥举,爆发,下肢,全身,高翻','杠铃从地面起始（一拉+二拉），髋膝踝三关节爆发伸展，接杠时肘部快速翻转，杠贴近身体','barbell,platform','kb_swing|hang_power_clean','clean_pull|power_snatch'],
  ['hang_power_clean','悬垂高翻','主项','主项,奥举,爆发,下肢,速度,高翻','膝上/大腿中段悬垂起始，取消一拉，专注二拉速度与接杠；中腿拉3×3以本动作1RM的150%定基线','barbell,platform','kb_clean|kb_swing','power_clean'],
  ['deadlift','硬拉','主项','主项,下肢,髋,最大力量,力量','杠贴小腿，背部中立，髋膝同时伸展，锁定时顶髋不后仰','barbell','kb_deadlift|rdl','rack_pull|pause_deadlift'],
  ['bench_press','卧推','主项','主项,上肢,推,最大力量,力量','肩胛收紧下沉，脚蹬地，杠触乳线，肘部约45–70度','barbell,bench','pushup|db_bench','pause_bench|incline_bench'],
  ['push_press_behind_neck','颈后急推','主项','主项,上肢,推,爆发,奥举','杠置颈后，下肢驱动爆发上推，锁定后快速下放；肩活动度不足者慎用','barbell','push_press|ohp','split_jerk'],
  ['split_jerk','杠铃分腿挺举','主项','主项,奥举,爆发,下肢,全身','前后分腿快速落地，前膝对齐脚尖，后膝微屈，头部穿过双臂','barbell,platform','push_press|push_press_behind_neck','snatch'],

  /* ---------------- 奥举 / 爆发 ---------------- */
  ['snatch','抓举','奥举爆发','奥举,抓举,爆发,全身,速度','宽握，杠贴近身体垂直上升，快速下潜接杠并锁肩','barbell,platform','power_snatch|hang_snatch','snatch_pull|overhead_squat'],
  ['power_snatch','高抓','奥举爆发','奥举,抓举,爆发,全身,速度','接杠高度接近高翻，减少下潜深度，突出爆发功率','barbell,platform','hang_snatch|db_snatch','snatch'],
  ['hang_snatch','悬垂抓举','奥举爆发','奥举,抓举,爆发,下肢,速度','从膝上或髋部起始，强化二拉功率与杠路控制','barbell,platform','db_snatch|kb_swing','power_snatch'],
  ['snatch_deadlift','抓举硬拉','奥举爆发','奥举,抓举,下肢,髋,最大力量','宽握慢速拉起至髋，发展抓举起始力量与背链','barbell','rdl|kb_deadlift','snatch_pull'],
  ['overhead_squat','过顶蹲','奥举爆发','奥举,抓举,核心,稳定,活动度','全程保持肩关节锁定，躯干直立，髋膝踝协调下蹲','barbell,rack','front_squat|goblet_squat','snatch'],
  ['clean_pull','高翻拉','奥举爆发','奥举,爆发,髋,最大力量','不翻腕，只做拉力，超载重量发展高翻基础力量','barbell','rdl|deadlift','power_clean'],
  ['snatch_pull','抓举拉','奥举爆发','奥举,抓举,髋,最大力量','宽握超负荷拉，强化抓举背链与伸展功率','barbell','snatch_deadlift|rdl','snatch'],
  ['kb_swing','壶铃摆动','奥举爆发','爆发,髋,体能,代谢,全身','髋部铰链发力而非手臂上抬，顶端臀部收紧，保持背部中立','kb','kb_deadlift|hip_thrust','kb_clean|db_snatch'],
  ['db_snatch','哑铃抓举','奥举爆发','爆发,单侧,全身,代谢,速度','单手将哑铃从地面加速拉至头顶，髋部驱动，接住时锁定','db','kb_swing|db_row','snatch'],
  ['kb_clean','壶铃高翻','奥举爆发','爆发,全身,代谢,力量','单手将壶铃贴身上翻至前架位，腕部中立避免砸前臂；按单手壶铃重量记录','kb','kb_swing|kb_deadlift','hang_power_clean|power_clean'],
  ['turkish_getup','土耳其起立','奥举爆发','核心,稳定,单侧,肩,活动度','分段起身，壶铃始终垂直，眼随铃走，全程控制','kb','side_plank|pallof_press','kb_clean'],
  ['rocket_push','火箭推','奥举爆发','上肢,推,爆发,速度,全身','借力推+挺举组合的连续爆发上推，强调下肢驱动与快速锁定','barbell','push_press|ohp','split_jerk'],
  ['thruster','杠铃深蹲推举','奥举爆发','爆发,全身,体能,代谢,下肢','前蹲起身顺势上推，一次发力完成，节奏连贯','barbell','rocket_push|goblet_squat','split_jerk'],

  /* ---------------- 蹲类 ---------------- */
  ['front_squat','前蹲','蹲类','下肢,蹲,最大力量,核心,稳定','杠置于三角肌前束，肘高抬，躯干直立，膝随脚尖方向','barbell,rack','goblet_squat|back_squat','pause_squat|overhead_squat'],
  ['bulgarian_split_squat','杠铃保加利亚分腿蹲','蹲类','下肢,蹲,单侧,稳定,力量','颈后稳扛杠铃，后脚背垫高，约85%负荷落在前腿，躯干微前倾，膝盖不内扣；默认按杠铃总重记录，可降阶为哑铃保加利亚蹲（与原地分腿蹲不排同一课）','barbell,box','db_bulgarian_split_squat|db_split_squat','single_leg_hop'],
  ['pistol_squat','单腿深蹲','蹲类','下肢,单侧,稳定,力量,平衡','单腿下蹲至最低，另一腿前伸，控制离心不塌腰','body','db_split_squat|step_up','bulgarian_split_squat'],
  ['box_squat','箱蹲','蹲类','下肢,蹲,髋,最大力量,速度','坐箱不放松，保持张力，臀部后引，可配合负荷停顿发展启动力','barbell,rack,box','goblet_squat|back_squat','pause_squat|quarter_squat'],
  ['quarter_squat','1/4蹲','蹲类','下肢,蹲,最大力量,速度','只下蹲至约1/4幅度，可超载重量，强化底部以上发力与膝踝刚度','barbell,rack','box_squat|squat_jump','back_squat'],
  ['pause_squat','暂停蹲','蹲类','下肢,蹲,最大力量,稳定','底部停顿2–3秒彻底消除牵张反射借力，专门针对弹性力量赤字型强化纯肌肉向心起始力与姿势控制；按杠铃总重记录','barbell,rack','box_squat|goblet_squat','front_squat|back_squat'],
  ['zercher_squat','泽奇蹲','蹲类','下肢,蹲,核心,最大力量','杠置于肘窝抱紧胸前，躯干自然直立抗屈曲，减轻长杠杆腰椎剪切力并强化前侧核心与上背刚性；按杠铃总重记录','barbell','goblet_squat|front_squat','back_squat'],
  ['goblet_squat','高脚杯蹲','蹲类','下肢,蹲,活动度,基础','抱壶铃/哑铃于胸前，作为活动度与动作模式教学工具','kb','air_squat','front_squat'],
  ['air_squat','自重深蹲','蹲类','下肢,蹲,基础,活动度','双臂前平举配平，全脚掌着地，蹲至髋低于膝','body','','goblet_squat'],
  ['reverse_lunge','杠铃后撤箭步蹲','蹲类','下肢,单侧,稳定,力量','颈后稳扛杠铃向后迈步，前脚全掌蹬回站立，膝盖不内扣；默认按杠铃总重记录，可降阶为哑铃后撤箭步蹲','barbell','db_reverse_lunge|air_squat','weighted_step_up|bulgarian_split_squat'],
  ['walking_lunge','行进箭步蹲','蹲类','下肢,单侧,耐力,力量','连续行进，控制节奏，适合体能与单侧力量结合（哑铃按每手记录）','db','db_reverse_lunge|db_split_squat','bulgarian_split_squat'],
  ['barbell_lateral_lunge','杠铃侧箭步蹲','蹲类','下肢,单侧,侧向,力量,对抗','颈后稳扛杠铃向侧方跨步屈髋下蹲，外侧脚强力蹬回中立位；强化篮球横移防守、排球拦网并步与足球侧向变向对抗，可降阶为哑铃侧箭步蹲','barbell','lateral_lunge|db_cossack_squat','cossack_squat'],
  ['lateral_lunge','哑铃侧箭步蹲（降阶）','蹲类','下肢,单侧,侧向,稳定,力量','手持哑铃向侧方迈步屈髋下蹲，支撑脚全掌蹬回；作为杠铃侧箭步蹲的哑铃降阶，按每手重量记录','db','air_squat','barbell_lateral_lunge|cossack_squat'],
  ['cossack_squat','杠铃哥萨克深蹲','蹲类','下肢,单侧,侧向,力量,内收,活动度','颈后或前架负重，一侧腿伸直脚跟着地、另一侧深蹲，强化球类运动员额状面单腿力量与内收肌离心控制；默认杠铃总重，可降阶为哑铃哥萨克蹲','barbell','db_cossack_squat|lateral_lunge','lateral_bound'],
  ['lateral_step_up','杠铃侧向登阶','蹲类','下肢,单侧,侧向,力量,稳定','站于稳固台阶侧面，工作腿在箱上侧向蹬伸起身并慢速下放；发展横向推进与骨盆额状面稳定，可降阶为哑铃登阶','barbell,box','db_step_up|step_up','weighted_step_up'],
  ['split_squat','杠铃分腿蹲（原地）','蹲类','下肢,单侧,蹲,力量','颈后扛杠，前后分腿站立垂直下蹲，前脚全掌受力；与保加利亚蹲同属分腿蹲模式，绝不在同课同时出现；可降阶为哑铃分腿蹲','barbell','db_split_squat|air_squat','bulgarian_split_squat'],
  ['db_step_up','哑铃负重登阶（降阶）','蹲类','下肢,单侧,力量','双手持哑铃只用工作腿蹬箱起身、慢速控制下箱；作为杠铃负重登阶的降阶动作，按每手重量记录','db,box','step_up','weighted_step_up'],
  ['db_bulgarian_split_squat','哑铃保加利亚分腿蹲（降阶）','蹲类','下肢,蹲,单侧,稳定,力量','双手持哑铃、后脚垫高完成单腿蹲起；作为杠铃保加利亚分腿蹲的降阶动作，按每手重量记录','db,box','db_split_squat','bulgarian_split_squat'],
  ['db_split_squat','哑铃分腿蹲（降阶）','蹲类','下肢,单侧,蹲,基础','双手持哑铃原地前后分腿垂直下蹲；作为杠铃分腿蹲的降阶动作，按每手重量记录（不与保加利亚蹲同课出现）','db','air_squat','split_squat|db_bulgarian_split_squat'],
  ['db_reverse_lunge','哑铃后撤箭步蹲（降阶）','蹲类','下肢,单侧,稳定,力量','双手持哑铃向后迈步下蹲蹬回；作为杠铃后撤箭步蹲的降阶动作，按每手重量记录','db','air_squat','reverse_lunge'],
  ['db_cossack_squat','哑铃哥萨克深蹲（降阶）','蹲类','下肢,单侧,侧向,力量,内收,活动度','胸前抱持哑铃完成哥萨克侧向深蹲；作为杠铃哥萨克深蹲的降阶动作，按单只哑铃重量记录','db','lateral_lunge|air_squat','cossack_squat'],
  ['step_up','自重登阶','蹲类','下肢,单侧,力量,平衡','单腿蹬箱起身，控制离心，膝盖对齐脚尖','box','air_squat','db_step_up|weighted_step_up'],
  ['leg_press','腿举','器械辅助','下肢,蹲,最大力量,器械','背部贴垫，膝盖不锁死，控制离心，作为主项后的容量补充','machine','goblet_squat','back_squat'],
  ['leg_curl','腿弯举','器械辅助','下肢,髋,器械,基础','腘绳肌训练，平衡股四头肌发展，预防膝伤','machine','nordic_curl','rdl'],

  /* ---------------- 髋铰链 ---------------- */
  ['rdl','罗马尼亚硬拉','髋铰链','下肢,髋,最大力量,稳定','膝微屈固定，髋部后移，杠贴腿下放至腘绳肌张力最大处','barbell','kb_deadlift|single_leg_rdl','rack_pull|good_morning'],
  ['rack_pull','架上拉','髋铰链','下肢,髋,最大力量','从膝上高度拉起，超载重量发展背链与锁定力量','barbell,rack','deadlift|rdl','deadlift'],
  ['pause_deadlift','暂停硬拉','髋铰链','下肢,髋,最大力量,稳定','离地2–5厘米停顿，消除地面反弹，强化起始力量','barbell','deadlift|rdl','rack_pull'],
  ['single_leg_rdl','单腿罗马尼亚硬拉','髋铰链','下肢,髋,单侧,稳定','单腿支撑，骨盆保持水平，强化单侧后链与平衡','db','kb_deadlift|split_squat','rdl'],
  ['hip_thrust','臀推','髋铰链','下肢,髋,力量,核心','肩部靠凳，下巴微收，顶峰顶髋保持1秒，避免腰椎超伸','barbell,bench','glute_bridge','rdl|single_leg_rdl'],
  ['glute_bridge','臀桥','髋铰链','下肢,髋,基础,稳定','仰卧屈膝，脚跟蹬地顶髋，顶峰夹紧臀部','body','dead_bug','hip_thrust'],
  ['good_morning','早安式','髋铰链','下肢,髋,最大力量,基础','杠置颈后，髋部后移，背部中立，作为后链辅助','barbell','rdl|glute_bridge','rack_pull'],
  ['kb_deadlift','壶铃硬拉','髋铰链','下肢,髋,基础','壶铃置于双脚之间，全脚掌发力，发展基础铰链模式','kb','glute_bridge|air_squat','kb_swing|rdl'],
  ['nordic_curl','北欧挺','髋铰链','下肢,后链,离心,康复','固定脚踝，身体缓慢前倒，腘绳肌离心控制','body','leg_curl','rdl'],
  ['back_extension','山羊挺身','髋铰链','下肢,髋,基础,稳定','髋部为轴，脊柱中立，顶端不过度伸展','machine','glute_bridge','good_morning'],

  /* ---------------- 推类 ---------------- */
  ['push_press','借力推','推类','上肢,推,爆发,最大力量','下肢蹬地传导力量，减少纯手臂推举，发展爆发上推','barbell','ohp|pushup','push_press_behind_neck'],
  ['ohp','站姿肩推','推类','上肢,推,最大力量,核心','核心收紧，避免腰椎代偿，杠路垂直','barbell','db_shoulder_press|pushup','push_press'],
  ['db_shoulder_press','哑铃肩推','推类','上肢,推,力量,稳定','允许肩胛骨沿自然上回旋轨迹运动，比固定直杠更契合排球等过顶挥臂项目；按每手哑铃重量记录','db','landmine_press|pushup','ohp'],
  ['incline_bench','上斜卧推','推类','上肢,推,最大力量','凳面30–45度，重点发展上胸与锁骨部前向对抗推力；按杠铃总重记录','barbell,bench','db_bench|pushup','bench_press'],
  ['db_bench','哑铃卧推','推类','上肢,推,最大力量,稳定','哑铃路径可控，肩关节活动更自然，兼顾单侧抗旋稳定；按每手重量记录','db,bench','pushup','bench_press'],
  ['pause_bench','暂停卧推','推类','上肢,推,最大力量,稳定','杠触胸停顿1–2秒消除胸廓反弹，强化篮下卡位与护球推离的静态起始发力率；按杠铃总重记录','barbell,bench','db_bench|pushup','bench_press'],
  ['dip','双杠臂屈伸','推类','上肢,推,力量,自重','躯干直立练三头，前倾练胸，肩部不适时减量','body','pushup','bench_press'],
  ['pushup','俯卧撑','推类','上肢,推,基础,自重','身体成直线，肩胛稳定，可作热身或体能循环','body','knee_pushup','dip|db_bench'],
  ['knee_pushup','跪姿俯卧撑','推类','上肢,推,基础,自重','膝部着地，身体成直线，控制离心','body','','pushup'],
  ['landmine_press','地雷管推举','推类','上肢,推,爆发,稳定','杠一端固定，斜向推起，肩部友好，可单侧进行','barbell','db_shoulder_press','push_press'],
  ['landmine_lateral_press','地雷杠分腿抗旋对抗推','推类','上肢,推,核心,对抗,单侧,稳定','前后或侧向分腿站姿，单手斜向推出地雷杠同时抵抗躯干旋转与侧向偏移，强化篮/排/足身体接触下的上肢对抗推力；按杠端加片记录','barbell','landmine_press|pallof_press','explosive_landmine_press'],
  ['mb_chest_pass','药球胸前传球','推类','上肢,推,爆发,专项,速度','胸前快速推出，接球缓冲，模拟传球与胸前对抗发力','mb','pushup','mb_slam'],
  ['mb_lateral_bound_throw','侧向跨步对抗药球推抛','奥举爆发','爆发,侧向,对抗,核心,专项','外侧脚侧向跨步蹬地缓冲后立即将药球向侧前方爆发推抛，训练横向移动衔接身体对抗发力的全身传导','mb','mb_rotational_throw|skater_jump','lateral_bound'],

  /* ---------------- 拉类 ---------------- */
  ['pullup','引体向上','拉类','上肢,拉,力量,自重','肩胛下沉启动，胸骨触杠，控制离心','pullup','inverted_row|lat_pulldown','barbell_row'],
  ['lat_pulldown','高位下拉','拉类','上肢,拉,力量,器械','躯干略后倾，肩胛先下沉，拉至上胸','cable','inverted_row','pullup'],
  ['barbell_row','杠铃俯身划船','拉类','上肢,拉,最大力量,背链','髋部铰链约45度，杠拉向下腹，肩胛后缩','barbell','db_row|inverted_row','pullup'],
  ['db_row','单臂哑铃划船','拉类','上肢,拉,力量,单侧','单手撑凳，背部中立，肘沿身体后拉','db','inverted_row','barbell_row'],
  ['cable_row','坐姿划船','拉类','上肢,拉,力量,器械','挺胸坐稳，肩胛后缩，拉至腹部','cable','inverted_row','barbell_row'],
  ['inverted_row','反向划船','拉类','上肢,拉,力量,自重','身体成直线，胸口触杠，肩胛后缩','pullup','band_pull_apart','pullup'],
  ['face_pull','面拉','拉类','上肢,拉,稳定,康复','绳索朝面部拉，肘高于肩，强化肩袖与后三角','cable','band_pull_apart','barbell_row'],
  ['band_pull_apart','弹力带拉开','拉类','上肢,拉,稳定,康复,基础','双臂伸直外展，肩胛后缩，激活后三角与肩袖','band','','face_pull'],
  ['straight_arm_pulldown','直臂下压','拉类','上肢,拉,基础','肘微屈固定，用背阔肌将绳索压至大腿','cable','band_pull_apart','lat_pulldown'],

  /* ---------------- 核心 ---------------- */
  ['plank','平板支撑','核心','核心,稳定,抗伸展,基础','肩在肘正上方，臀腹收紧，肋骨下沉避免塌腰','body','dead_bug','body_saw|hollow_hold'],
  ['side_plank','侧平板','核心','核心,稳定,抗侧屈,单侧','身体成直线，髋不下沉，强化侧向抗侧屈稳定','body','dead_bug','suitcase_carry|copenhagen'],
  ['dead_bug','死虫','核心','核心,稳定,抗伸展,基础','腰椎贴地维持腹内压，对侧手脚缓慢伸展，控制呼吸节奏','body','','plank|hollow_hold'],
  ['pallof_press','Pallof抗旋推','核心','核心,稳定,抗旋转','分腿或半跪姿将绳索自胸前推出并停顿2秒，抵抗旋转，保持骨盆与肩线正直','cable','side_plank','half_kneeling_chop|landmine_rotation'],
  ['hanging_leg_raise','悬垂举腿','核心','核心,抗伸展,力量','肩胛微下沉稳定，骨盆后倾带动举腿，严禁惯性摆动借力','pullup','hollow_hold|dead_bug','ab_wheel'],
  ['ab_wheel','健腹轮','核心','核心,抗伸展,力量,稳定','跪姿骨盆微后倾缓慢推出，腰椎零塌陷，靠前侧核心张力拉回','body','body_saw|plank','hanging_leg_raise'],
  ['body_saw','前臂滑行锯（抗伸展）','核心','核心,稳定,抗伸展,力量','前臂平板支撑，双脚后滑小幅拉长力臂再拉回，强化高速冲刺与变向中的前侧抗伸展刚性','body','plank|dead_bug','ab_wheel'],
  ['russian_twist','俄罗斯转体','核心','核心,速度,专项','躯干旋转控制幅度，骨盆稳定，可持药球增加负荷','mb','dead_bug','mb_rotational_throw'],
  ['farmers_carry','农夫行走','核心','核心,稳定,对抗,体能,握力','双手持重哑铃肩胛下沉、躯干直立稳步前行，强化轴向与对抗底盘刚性；按每手重量记录','db','suitcase_carry','sandbag_carry'],
  ['suitcase_carry','单侧农夫走（抗侧屈）','核心','核心,稳定,抗侧屈,单侧,对抗','单手持哑铃行走，躯干严格直立抗侧屈，不向负重侧塌陷或耸肩；按单手重量记录','db','side_plank','farmers_carry'],
  ['bear_crawl','熊爬','核心','核心,稳定,全身,抗旋转','四点支撑双膝离地2–3厘米，对侧手脚同步小步前移，骨盆如桌面平稳','body','dead_bug','bird_dog_row'],
  ['hollow_hold','空心支撑','核心','核心,稳定,抗伸展,力量','下背部紧贴地面，肩胛与双腿离地呈船形，保持腹压与自然呼吸','body','dead_bug|plank','hanging_leg_raise'],
  ['landmine_rotation','地雷杠站姿抗旋弧线转体','核心','核心,抗旋转,对抗,力量','宽站微屈膝，双手持地雷杠端由一侧髋旁经胸前转向另一侧并制动锁住骨盆，强化对抗旋转链；按杠端加片记录','barbell','pallof_press|half_kneeling_chop','mb_rotational_throw'],
  ['half_kneeling_chop','半跪姿绳索斜向劈举','核心','核心,抗旋转,单侧,稳定','半跪姿夹臀锁稳骨盆，双手拉绳索沿对角线斜劈或斜举，强化单腿支撑下的上下肢力传导','cable','pallof_press|dead_bug','landmine_rotation'],
  ['bird_dog_row','单手鸟狗式哑铃抗旋划船','核心','核心,稳定,抗旋转,单侧','单手单膝撑凳、对侧腿后伸水平，持哑铃划船同时骨盆零翻转；强化后链-核心对角线稳定，按单手哑铃记录','db,bench','dead_bug|bear_crawl','suitcase_carry'],
  ['partner_band_iso','分腿弹力带侧向抗干扰稳控','核心','核心,对抗,抗侧屈,抗旋转,稳定','低重心运动员分腿站姿持弹力带于胸前，抵抗侧向牵拉或同伴随机轻推干扰，直接迁移至球类身体接触对抗','band','pallof_press|side_plank','suitcase_carry'],
  ['mb_rotational_throw','药球旋转抛','核心','核心,爆发,专项,速度,对抗','后脚蹬地驱动髋-躯干-上肢顺序爆发旋转抛球，强化横向变向与对抗旋转功率','mb','russian_twist','mb_lateral_bound_throw'],

  /* ---------------- 增强式 / 弹跳 ---------------- */
  ['box_jump','跳箱','弹跳速度','弹跳,爆发,下肢,速度,增强式','落地轻且快，髋膝踝充分伸展，箱高以落地质量为准','box','squat_jump','depth_jump'],
  ['depth_jump','深跳','弹跳速度','弹跳,爆发,下肢,速度,增强式,反应','从箱上落下即刻起跳，触地时间最短，强调反应力量','box','box_jump','depth_jump_hurdle'],
  ['depth_jump_hurdle','深跳接栏跳','弹跳速度','弹跳,爆发,下肢,增强式,反应','落地后立即跳过栏架，缩短触地时间，保持躯干稳定','box,hurdle','depth_jump','bounds'],
  ['hurdle_hop','连续障碍跳','弹跳速度','弹跳,下肢,速度,反应,增强式','连续快速跨跳，踝关节刚度与节奏','hurdle','pogo_jump|ankle_bounce','single_leg_hop'],
  ['broad_jump','立定跳远','弹跳速度','弹跳,下肢,爆发,增强式','双臂摆动配合髋膝伸展，落地稳定','body','squat_jump','triple_jump'],
  ['triple_jump','立定三级跳','弹跳速度','弹跳,下肢,爆发,增强式,单侧','单足-跨步-跳跃连贯，落地缓冲控制','body','broad_jump','bounds'],
  ['bounds','跨步跳（连续）','弹跳速度','弹跳,下肢,爆发,增强式,单侧,速度','左右交替大幅跨跳，主动扒地，强调水平功率','track','broad_jump','single_leg_hop'],
  ['alt_leg_bound','交替腿跨步跳','弹跳速度','弹跳,下肢,增强式,单侧,速度','连续交替腿跨跳，节奏均匀，落地即起','track','broad_jump','bounds'],
  ['single_leg_hop','单足跳（连续）','弹跳速度','弹跳,下肢,增强式,单侧,刚度','单腿连续向前跳，踝膝刚性强，落地不塌','track','squat_jump|step_up','bounds'],
  ['lateral_bound','侧向跨步跳','弹跳速度','弹跳,下肢,增强式,单侧,稳定','侧向蹬地跨跳，落地稳定后再起，强化侧向功率','track','lateral_hop','skater_jump'],
  ['lateral_hop','侧向单足跳','弹跳速度','弹跳,下肢,增强式,单侧','单腿侧向连续跳，控制骨盆水平','track','squat_jump','lateral_bound'],
  ['skater_jump','滑冰跳','弹跳速度','弹跳,下肢,增强式,单侧,稳定','左右侧向跳跃，落地单腿缓冲，模拟防守滑步','body','lateral_lunge','lateral_bound'],
  ['scissor_jump','分腿跳','弹跳速度','弹跳,下肢,增强式,速度','前后分腿跳起，空中交换腿，落地缓冲','body','split_squat','hurdle_hop'],
  ['tuck_jump','收腹跳','弹跳速度','弹跳,下肢,增强式,核心','起跳后收膝抱腹，落地轻，控制节奏','body','squat_jump','box_jump'],
  ['squat_jump','深蹲跳','弹跳速度','弹跳,下肢,增强式,基础','半蹲起跳，髋膝踝充分伸展，落地缓冲','body','air_squat','box_jump'],
  ['pogo_jump','Pogo 跳','弹跳速度','弹跳,下肢,增强式,刚度,踝','踝关节快速弹跳，膝几乎不屈，触地时间极短','body','ankle_bounce','hurdle_hop'],
  ['ankle_bounce','踝跳','弹跳速度','弹跳,下肢,刚度,踝,基础','小腿发力连续小跳，踝关节刚性强','body','jump_rope','pogo_jump'],
  ['jump_rope','跳绳','体能代谢','体能,速度,基础,踝','踝关节弹性，节奏轻快，可作热身与恢复','body','ankle_bounce','jump_rope_double'],
  ['jump_rope_double','双摇跳绳','体能代谢','体能,速度,踝,协调','一跳双摇，手腕快速发力，控制落地','body','jump_rope','pogo_jump'],
  ['cm_jump','连续反向纵跳（归档）','弹跳速度','弹跳,爆发,下肢','历史归档动作：连续反向纵跳，落地即起保持动作质量','body','squat_jump','depth_jump'],

  /* ---------------- 速度 / 加速 / 灵敏 ---------------- */
  ['sprint_10m','10米加速跑','速度灵敏','速度,加速,下肢,专项','前倾躯干，第一步积极下压，步频优先','track','high_knee','sprint_30m'],
  ['sprint_30m','30米冲刺','速度灵敏','速度,加速,下肢,专项','加速-最高速度-减速分段控制，充分休息保证质量','track','sprint_10m','sprint_fly_20'],
  ['sprint_fly_20','飞行20米（助跑）','速度灵敏','速度,最高速度,下肢,专项','20–30米助跑后进入计时区，保持放松高速跑姿','track','sprint_30m','sprint_60m'],
  ['sprint_60m','60米冲刺','速度灵敏','速度,速度耐力,下肢,专项','起跑-加速-保持-放松，注意后程不僵','track','sprint_30m','sprint_fly_20'],
  ['block_start','起跑器30米','速度灵敏','速度,加速,专项','前脚蹬伸充分，前三步低姿积极，避免直立过早','track','sprint_10m','sprint_30m'],
  ['acceleration_band','弹力带加速跑','速度灵敏','速度,加速,爆发,专项','同伴/固定点提供阻力，前倾蹬伸，逐步加大阻力','band,track','sprint_10m','hill_sprint'],
  ['hill_sprint','上坡冲刺','速度灵敏','速度,加速,力量,专项','坡度为3–5%，前倾蹬地，强化加速期力量输出','track','acceleration_band','sled_sprint'],
  ['sled_sprint','雪橇冲刺','速度灵敏','速度,加速,力量,专项','轻负荷雪橇，躯干前倾，持续蹬地，距离10–20米','sled,track','acceleration_band','hill_sprint'],
  ['sled_push','雪橇推','速度灵敏','速度,加速,体能,下肢','躯干前倾约45度，持续发力，适合阻力加速','sled','acceleration_band','sled_sprint'],
  ['sled_pull','雪橇拉','速度灵敏','速度,体能,背链','绳索置腰/肩，后链驱动，发展力量耐力','sled','sled_push','sled_drag'],
  ['sled_drag','雪橇拖','速度灵敏','速度,体能,背链,力量','倒退或前进拖拽，重心稳定，步幅紧凑','sled','sled_push','sled_pull'],
  ['band_lateral_shuffle','弹力带抗阻侧滑步','速度灵敏','侧向,灵敏,对抗,下肢,防守','腰部或膝上套弹力带，保持低重心运动员姿态连续快速横向滑步，双脚不交叉不并拢，强化篮/排/足防守横移与对抗支撑','band','skater_jump|glute_activation','lateral_decel_cut'],
  ['lateral_sled_drag','侧向雪橇拖行（滑步/交叉步）','速度灵敏','侧向,力量,对抗,速度,下肢','低重心侧向滑步或交叉步拖拽雪橇10–15米，强化球类运动员额状面水平推进与下肢抗冲撞底盘','sled,track','band_lateral_shuffle','lateral_decel_cut'],
  ['high_knee','高抬腿','速度灵敏','速度,加速,基础,热身','膝抬至髋高，支撑腿充分伸展，节奏快','track','a_skip','sprint_10m'],
  ['a_skip','A字跳','速度灵敏','速度,加速,协调,热身','提膝勾脚，落地扒地，保持高重心','track','high_knee','b_skip'],
  ['b_skip','B字跳','速度灵敏','速度,协调,热身','提膝后小腿前伸再扒地，建立正确跑姿','track','a_skip','sprint_30m'],
  ['straight_leg_run','直腿跑','速度灵敏','速度,协调,热身,刚度','膝伸直，前脚掌扒地，强调踝刚性与步频','track','a_skip','sprint_fly_20'],
  ['carioca','交叉步','速度灵敏','灵敏,协调,热身,变向','髋部转动，脚步交替前后交叉，保持肩线稳定','track','lateral_hop','change_of_direction'],
  ['back_pedal','后退跑','速度灵敏','灵敏,速度,防守,变向','低重心后退，目视前方，步幅小而快','track','carioca','change_of_direction'],
  ['change_of_direction','变向绕桩','速度灵敏','灵敏,变向,专项,减速','接近桩时降重心，外侧脚蹬地，髋部先转','track','carioca|back_pedal','reactive_agility'],
  ['reactive_agility','反应灵敏（口令/灯光）','速度灵敏','灵敏,反应,专项,变向','听到/看到信号再启动，强调第一步反应与低重心','track','change_of_direction','agility_505'],
  ['decel_drill','减速制动','速度灵敏','灵敏,减速,专项,稳定','2–3步内减速，髋部下沉，膝盖对齐脚尖','track','back_pedal','agility_505'],
  ['agility_505','5-10-5折返跑','速度灵敏','灵敏,速度,下肢,专项','降低重心，变向时髋部下沉，蹬地有力','track','change_of_direction','reactive_agility'],
  ['agility_l','L型灵敏跑','速度灵敏','灵敏,变向,专项','直线冲刺接90度转角，转角前降重心','track','change_of_direction','agility_505'],
  ['mirror_drill','镜像步','速度灵敏','灵敏,反应,防守,协调','跟随同伴移动，保持面对面，低重心碎步调整','track','carioca','reactive_agility'],

  /* ---------------- 体能 / 代谢 ---------------- */
  ['rowing','划船机','体能代谢','体能,耐力,代谢','蹬腿-髋-拉臂顺序，节奏均匀，监控心率','rower','jump_rope','interval_run'],
  ['air_bike','风阻单车','体能代谢','体能,耐力,代谢','手脚协同，高强度间歇时保持输出','bike','jump_rope','interval_run'],
  ['interval_run','间歇跑','体能代谢','体能,耐力,代谢,速度耐力','按距离/时间分组，间歇严格控制，保持配速稳定','track','tempo_run','yoyo'],
  ['tempo_run','节奏跑','体能代谢','体能,有氧,耐力','20–30分钟阈值配速，呼吸节奏稳定','track','rowing','interval_run'],
  ['yoyo','Yo-Yo间歇恢复','体能代谢','体能,耐力,专项,速度耐力','折返跑间歇，模拟篮球反复冲刺恢复能力','track','interval_run','reactive_agility'],
  ['burpee','波比跳','体能代谢','体能,代谢,全身,耐力','动作连贯，保证动作质量前提下提高密度','body','squat_jump','devil_press'],
  ['devil_press','恶魔推','体能代谢','体能,代谢,全身,爆发','哑铃从地面经深蹲位直接推至头顶，一次发力','db','burpee','thruster'],
  ['wall_ball','墙球','体能代谢','体能,代谢,全身,爆发','深蹲后药球上抛至靶点，接球连贯下蹲','mb','thruster','devil_press'],
  ['mb_slam','药球砸地','体能代谢','爆发,体能,核心,上肢','全身协调用力，快速下砸，充分伸展','mb','mb_chest_pass','mb_rotational_throw'],
  ['sandbag_carry','沙袋搬运','体能代谢','体能,力量,对抗,核心','抱起沙袋行走/扛肩，躯干稳定，呼吸节奏','body','farmers_carry','sled_push'],
  ['battle_rope','战绳','体能代谢','体能,代谢,上肢,耐力','双臂交替快速抖动，保持下蹲稳定姿态','body','jump_rope','interval_run'],
  ['circuit','循环训练','体能代谢','体能,代谢,全身,耐力','多个动作连续完成，控制间歇，发展无氧耐力','body','jump_rope','interval_run'],

  /* ---------------- 活动度 / 恢复 ---------------- */
  ['hip_flexor_stretch','髋屈肌拉伸','活动恢复','活动度,恢复,下肢','骨盆后倾下拉，避免腰椎代偿，每侧30–45秒','body','',''],
  ['thoracic_rotation','胸椎旋转','活动恢复','活动度,恢复,核心','四点跪姿或坐姿旋转，改善胸椎活动度','body','',''],
  ['ankle_mobility','踝背屈活动度','活动恢复','活动度,恢复,下肢','靠墙弓步推膝，改善深蹲踝关节受限','body','',''],
  ['foam_roll','泡沫轴放松','活动恢复','恢复,活动度','滚压股四头、臀肌、背阔，控制呼吸','body','',''],
  ['glute_activation','臀肌激活','活动恢复','活动度,稳定,下肢,康复','弹力带侧走/臀桥，激活臀中肌与臀大肌','band','',''],
  ['cat_cow','猫牛式','活动恢复','活动度,恢复,脊柱','脊柱逐节屈伸，配合呼吸，唤醒核心','body','',''],
  ['hip_90_90','90/90 髋切换','活动恢复','活动度,恢复,髋','前后腿均90度，交替翻转，改善髋内外旋','body','',''],
  ['breathing_reset','呼吸重置','活动恢复','恢复,核心,稳定','仰卧90/90呼吸，呼气时肋骨下沉，重建腹压','body','',''],

  /* ---------------- 减速制动（球类多向急停/变向/着陆防伤，按 低速→高速、双腿→单腿、封闭→开放 递进） ---------------- */
  ['snap_down','快速下落制动（Snap Down）','减速防伤','减速,落地,下肢,基础,防伤','踮脚举臂→快速下落成运动员半蹲并定住2秒；双脚同时着地，膝对脚尖，躯干前倾，无声落地','body','drop_landing','sl_drop_landing'],
  ['sl_drop_landing','单腿跌落着陆定住','减速防伤','减速,落地,单侧,下肢,防伤','低箱（20–30cm）迈下单腿落地，髋膝踝同步缓冲定住2–3秒；膝不内扣、骨盆水平','box','snap_down|drop_landing','lateral_bound_stick'],
  ['lateral_bound_stick','侧向跨跳定住','减速防伤','减速,落地,侧向,单侧,防伤','侧向蹬伸跨跳，外侧腿单腿落地定住2秒；先距离后速度，躯干不倒向外侧','body','snap_down','lateral_bound'],
  ['cut_45_stick','45°切入制动定住','减速防伤','减速,变向,专项,单侧,防伤','中速跑3–5步，外侧脚45°切入制动并定住；降重心、脚掌全掌着地、膝对脚尖','track','decel_drill','change_of_direction'],
  ['penultimate_brake','助跑制动踏跳衔接（归档）','减速防伤','减速,落地,防伤','历史归档动作：短助跑降低重心制动衔接踏跳','track','snap_down','cut_45_stick'],
  ['approach_jump_stick','上步起跳双脚着陆定住（归档）','减速防伤','减速,落地,防伤','历史归档动作：短上步起跳后双脚缓冲定住2秒','body','snap_down','sl_drop_landing'],
  ['sprint_to_stop','短距离冲刺急停制动','减速防伤','速度,减速,制动,专项,防伤','5–10米加速后在2–3步内低重心急停定住2秒，增大胫骨后倾角与步频减速，提升水平制动力','track','decel_drill|snap_down','lateral_decel_cut'],
  ['lateral_decel_cut','侧向减速急停变向','减速防伤','灵敏,减速,制动,侧向,变向,防伤','侧滑步或斜向加速后外侧脚强力制动定住并衔接反向起动，贴近篮/排/足实战攻防转换制动','track','lateral_bound_stick|decel_drill','reactive_agility'],

  /* ---------------- 防伤强化（肌腱/后链/内收/踝/髋/肩袖） ---------------- */
  ['eccentric_split_squat','慢离心分腿蹲（4s制动）','减速防伤','下肢,单侧,离心,制动,防伤','4秒缓慢控制离心下放，底部停顿1秒再快速蹬起；股四头肌离心制动力与髌腱负荷耐受','db','split_squat|reverse_lunge','bulgarian_split_squat'],
  ['iso_soleus_hold','屈膝比目鱼肌慢离心/等长提踵','减速防伤','下肢,踝,离心,制动,防伤','屈膝位3秒慢离心控制与底部等长停顿；强化比目鱼肌与跟腱耐受（哑铃按每手记录）','db','seated_calf_raise|standing_calf_raise','pogo_jump'],
  ['hip_airplane','单腿髋关节飞机（防膝内扣）','减速防伤','下肢,髋,单侧,稳定,防伤','单腿支撑控制骨盆内外旋，强化臀中肌与动态膝踝对线，降低着地与变向膝外翻风险','body','side_plank|glute_bridge','single_leg_rdl'],
  ['spanish_squat_iso','西班牙蹲等长','减速防伤','防伤,等长,膝,下肢','弹力带固定于膝后，胫骨近垂直后坐至膝约60–90°，保持30–45秒；用于髌腱负荷管理与股四耐受','band','air_squat','reverse_nordic'],
  ['reverse_nordic','反向北欧挺','减速防伤','防伤,离心,膝,下肢','跪姿髋伸直，躯干整体后倒至可控角度再回正；股四头肌离心，幅度循序渐进','body','spanish_squat_iso','nordic_curl'],
  ['tib_raise','胫骨前肌勾脚','减速防伤','防伤,踝,下肢,基础','背靠墙、脚跟着地，脚尖尽力勾起顶端停1秒；平衡小腿前后侧，落地缓冲辅助','body','ankle_mobility','standing_calf_raise'],
  ['soleus_iso','屈膝比目鱼肌等长','减速防伤','防伤,踝,等长,下肢','屈膝约45°踮脚，前脚掌支撑保持30秒（可负重）；跟腱与比目鱼肌耐受','body','standing_calf_raise','seated_calf_raise'],
  ['sl_balance_reach','单腿平衡伸够（Y字）','减速防伤','防伤,踝,平衡,单侧,稳定','单腿站立，另一腿向前/后内/后外三个方向伸够，支撑膝对脚尖；降低踝扭伤风险','body','',''],
  ['band_external_rotation','弹力带肩外旋','减速防伤','防伤,肩,上肢,稳定','肘贴身体屈90°，前臂向外旋转，慢回；肩袖耐力与盂肱稳定','band','','prone_ytw'],
  ['prone_ytw','俯卧Y-T-W','减速防伤','防伤,肩,上肢,稳定','俯卧或俯身，拇指向上依次做Y、T、W，肩胛先后缩下沉再抬臂','body','band_external_rotation','face_pull']
];

const EQUIPMENTS = [
  { id:'body',    name:'自重 / 无器械' },
  { id:'barbell', name:'杠铃 + 杠片' },
  { id:'rack',    name:'深蹲架 / 力量架' },
  { id:'bench',   name:'卧推凳' },
  { id:'platform',name:'奥举台 / 举重垫' },
  { id:'kb',      name:'壶铃' },
  { id:'db',      name:'哑铃' },
  { id:'mb',      name:'药球' },
  { id:'band',    name:'弹力带 / 迷你带' },
  { id:'box',     name:'跳箱 / 台阶' },
  { id:'hurdle',  name:'栏架 / 小栏' },
  { id:'track',   name:'跑道 / 平整场地' },
  { id:'sled',    name:'雪橇 / 阻力撬' },
  { id:'bike',    name:'风阻单车' },
  { id:'rower',   name:'划船机' },
  { id:'cable',   name:'绳索 / 固定器械' },
  { id:'pullup',  name:'单杠 / 引体架' },
  { id:'machine', name:'腿举 / 腿弯举等器械' }
];
const EQUIP_LABEL = {};
EQUIPMENTS.forEach(function(e){ EQUIP_LABEL[e.id] = e.name; });

const EXERCISES = EX_RAW.map(function(r) {
  return {
    id: r[0], name: r[1], cat: r[2], tags: r[3].split(','), cues: r[4],
    equip: (r[5]||'body').split(',').filter(Boolean),
    down: (r[6]||'').split('|').filter(Boolean),
    up: (r[7]||'').split('|').filter(Boolean),
    main: r[3].indexOf('主项') >= 0
  };
});

/* ============================================================
 * 阶段展示定义（实际剂量统一读取 TrainingEngine.PHASE）
 * ============================================================ */
const PHASES = {
  gpp:        { key:'gpp',        name:'力量储备期', short:'一般储备', color:'#4f8cff', desc:'稳定主项积累容量；使用限定基础跳跃池，长储备再转入高强度、维持与减量。' },
  power:      { key:'power',      name:'最大功率期（力量速度）', short:'最大功率', color:'#ff6b35', desc:'功率前置，蹲类由5×5过渡到3×3；增加专项跳跃变化。' },
  speed:      { key:'speed',      name:'速度力量期', short:'速度力量', color:'#9b6dff', desc:'三种增强式与举重衍生项前置；短幅蹲、箱蹲与单腿后链辅助分工。' },
  conversion: { key:'conversion', name:'专项转化期', short:'专项转化', color:'#12a594', desc:'按项目与比赛需求调整剂量，保留力量和功率，不强制改为短幅蹲。' }
};

const PHASE_ORDER = ['gpp','power','speed','conversion'];

const PHASE_TAGS = {
  gpp: ['力量','耐力','稳定','核心','单侧','活动度','基础','康复','增强式'],
  power: ['爆发','奥举','最大力量','弹跳','力量','抓举','增强式'],
  speed: ['速度','灵敏','弹跳','爆发','奥举','加速','反应','增强式','刚度'],
  conversion: ['速度','灵敏','体能','弹跳','爆发','核心','专项','对抗','增强式']
};

const WEAKNESS_TAGS = {
  lower:  ['下肢','蹲','髋','最大力量'],
  upper:  ['上肢','推','拉','最大力量'],
  power:  ['爆发','弹跳','奥举','速度','增强式'],
  speed:  ['速度','灵敏','加速','变向'],
  lateral:['侧向','对抗','单侧','变向','稳定'],
  core:   ['核心','稳定','抗旋转','抗伸展','抗侧屈'],
  cond:   ['体能','耐力','代谢','速度耐力'],
  unilateral: ['单侧','稳定','平衡'],
  mobility: ['活动度','恢复','康复']
};

/* ============================================================
 * 主项自动调节阶梯 —— 依据教练提供的“以深蹲为例”表
 * 每组做 “X+Y”：先完成 X 次，再尽可能多做 Y 次；
 * 达到 Y 则下一档 +2.5%，六次走完重新估算 1RM（此时新重量）。
 * ============================================================ */
const AUTO_REG_BLOCKS = [
  { id:'B1', name:'5+10 基础容量', sets:3, minReps:5, extra:10, grow:7.0,
    pcts:[62.5,65,67.5,70,72.5,72.5],
    note:'每组先做 5 次，再尽可能多做至 10 次额外；六次走完按 +7% 重估 1RM' },
  { id:'B2', name:'3+10 强度容量', sets:3, minReps:3, extra:10, grow:6.5,
    pcts:[65,67.5,70,72.5,75,75],
    note:'每组 3 次为主，额外次数补足容量；六次走完按 +6.5% 重估 1RM' },
  { id:'B3', name:'5+5 力量', sets:4, minReps:5, extra:5, grow:5.3,
    pcts:[77.5,80,82.5,85,87.5,87.5],
    note:'每组 5 次，额外至多 5 次；六次走完按 +5.3% 重估 1RM' },
  { id:'B4', name:'3+5 最大力量', sets:4, minReps:3, extra:5, grow:5.8,
    pcts:[80,82.5,85,87.5,90,90],
    note:'每组 3 次，额外至多 5 次；六次走完按 +5.8% 重估 1RM' }
];

/* 阶段 → 阶梯区间（一般储备前半段用 B1，后半段进 B2） */
function regBlockIndex(phaseKey, weekInPhase, phaseWeeks){
  if(phaseKey==='gpp') return weekInPhase > Math.max(1, phaseWeeks/2) ? 1 : 0;
  if(phaseKey==='power') return 2;
  if(phaseKey==='speed') return 2;
  return 3;
}

/* 水平分级 */
const LEVELS = ['初级','中级','精英'];
const LEVEL_FACTOR = { '初级':0.7, '中级':1.0, '精英':1.25 };
function deriveLevel(s){
  const bw = parseFloat(s.weight)||0;
  const sq = parseFloat(s.squat)||0;
  const years = parseFloat(s.years)||0;
  const ratio = bw>0 ? sq/bw : 0;
  if(years>=5 && ratio>=1.7) return '精英';
  if(years>=2 && ratio>=1.35) return '中级';
  return '初级';
}

/* RPE → %1RM 参考表（次数维度），依据 Helms 等 RPE/RIR 研究与力量举常用表整理 */
const RPE_TABLE = [
  { rpe:10, rir:0,   reps:[100,97,94,92,89,87,83,79] },
  { rpe:9,  rir:1,   reps:[96,93,91,88,86,83,79,75] },
  { rpe:8,  rir:2,   reps:[92,89,87,84,82,79,75,71] },
  { rpe:7,  rir:3,   reps:[88,85,83,80,78,75,71,67] },
  { rpe:6,  rir:4,   reps:[85,82,80,77,75,72,68,65] }
];
const RPE_REP_HEADERS = [1,2,3,4,5,6,8,10];

/* 篮球运动员体能参考常模（男 / 女） */
const NORMS = {
  male: {
    squatBW:[2.0,1.5], deadliftBW:[2.5,2.0], benchBW:[1.5,1.1], cleanBW:[1.5,1.1],
    vj:[70,55], broad:[250,210], sprint30:[4.0,4.5], agility505:[4.2,4.8],
    pullup:[15,8], plank:[120,60]
  },
  female: {
    squatBW:[1.6,1.2], deadliftBW:[2.0,1.6], benchBW:[1.0,0.75], cleanBW:[1.2,0.9],
    vj:[55,42], broad:[210,175], sprint30:[4.5,5.0], agility505:[4.7,5.3],
    pullup:[8,3], plank:[90,45]
  }
};

/* ============================================================
 * 专项体能 / 能量代谢模型（据教练提供的负荷表整理，并按篮球与文献量化）
 * ============================================================ */
const ENERGY_TABLE = [
  { id:'aerobic_base', phase:'一般准备期', goal:'有氧能力（Ae）', sys:'有氧', dist:'>200 m 持续跑',
    zone:'70–79% HRmax', work:'持续 30–45 min', rest:'—', rpe:'5–6',
    dose:{ '初级':'持续 20 min', '中级':'持续 30 min', '精英':'持续 45 min' },
    means:'持续跑 / 法特莱克 / 单车 / 划船机',
    note:'基础有氧底座，心率控制在 70–79%，可交谈强度；篮球运动员每周 1–2 次即可。' },
  { id:'aerobic_mixed', phase:'专项准备期', goal:'有氧耐力（有氧/无氧混合）', sys:'有氧 + 无氧混合', dist:'80–200 m 间歇',
    zone:'80–89% HRmax', work:'30s–2 min', rest:'45s–2 min', rpe:'6–7',
    dose:{ '初级':'6 × 100 m', '中级':'8 × 150 m', '精英':'10 × 200 m' },
    means:'200–400 m 间歇跑 / 折返跑 / 单车间歇',
    note:'组间不完全恢复，发展反复奔跑能力；与专项训练日错开至少 6 小时。' },
  { id:'max_speed', phase:'速度', goal:'最大速度（Ac）', sys:'磷酸原（ATP-CP）', dist:'20–80 m',
    zone:'90–95% 最大速度', work:'3–5 s', rest:'3–5 min', rpe:'7–8',
    dose:{ '初级':'6 × 20 m', '中级':'8 × 30 m', '精英':'10 × 30 m' },
    means:'30 m 起跑 / 飞行 20 m / 弹力带加速 / 上坡冲刺',
    note:'全速质量优先，间歇必须充分；出现速度下降即结束该组。' },
  { id:'alactic', phase:'速度耐力', goal:'磷酸原速度耐力（AnSE）', sys:'磷酸原 + 少量糖酵解', dist:'20–60 m',
    zone:'90–95%', work:'3–6 s', rest:'1–2 min（组间 5–7 min）', rpe:'8',
    dose:{ '初级':'6 × 30 m', '中级':'8 × 40 m', '精英':'10 × 60 m' },
    means:'30–60 m 反复冲刺 / 折返冲刺 / 阻力跑',
    note:'发展反复冲刺能力（RSA），组内不完全恢复，组间充分恢复。' },
  { id:'glycolytic', phase:'速度耐力', goal:'糖酵解速度耐力（GlySE）', sys:'无氧糖酵解', dist:'80–150 m',
    zone:'90–95%', work:'10–20 s', rest:'1 min（组间 3–4 min）', rpe:'8–9',
    dose:{ '初级':'4 × 100 m', '中级':'6 × 120 m', '精英':'8 × 150 m' },
    means:'100–150 m 重复跑 / 全场折返 / 15 s 高强度间歇',
    note:'血乳酸明显上升，注意安排在专项课之后而非之前。' },
  { id:'se', phase:'专项耐力', goal:'速度耐力（SE）', sys:'乳酸耐力（LS）', dist:'80–150 m',
    zone:'90–95%', work:'20–30 s', rest:'5–8 min', rpe:'8–9',
    dose:{ '初级':'3 × 100 m', '中级':'4 × 120 m', '精英':'5 × 150 m' },
    means:'150 m 重复跑 / 全场攻防转换间歇',
    note:'高强度长间歇，质量优先；每周不超过 2 次。' },
  { id:'lse', phase:'专项耐力', goal:'长距离速度耐力（LSE）', sys:'乳酸耐力', dist:'150–300 m',
    zone:'90–95%', work:'30–60 s', rest:'6–10 min', rpe:'9',
    dose:{ '初级':'2 × 200 m', '中级':'3 × 250 m', '精英':'4 × 300 m' },
    means:'200–300 m 重复跑 / 3 分钟连续攻防',
    note:'接近比赛负荷，适合专项转化期；赛前 7–10 天停止。' },
  { id:'lle', phase:'专项耐力', goal:'速度-乳酸耐力（LLE）', sys:'乳酸耐力（LA）', dist:'300–600 m',
    zone:'90–100%', work:'45–90 s', rest:'10–12 min', rpe:'9–10',
    dose:{ '初级':'2 × 300 m', '中级':'3 × 400 m', '精英':'4 × 600 m' },
    means:'300–600 m 重复跑 / 4 分钟连续高强度攻防',
    note:'乳酸耐受训练，负荷极高，仅精英/赛前阶段使用，需监控恢复。' },
  { id:'competition', phase:'专项竞技', goal:'比赛耐力（LA）', sys:'乳酸耐受 + 有氧恢复', dist:'全场 / 6–10 min 段落',
    zone:'90–100%', work:'6–10 min', rest:'3–5 min', rpe:'9',
    dose:{ '初级':'3 × 6 min', '中级':'5 × 8 min', '精英':'6 × 10 min' },
    means:'全场对抗 / 3v3 连续攻防 / 比赛模拟',
    note:'与专项教练协同安排，赛前以减量为主，不再叠加高量。' }
];

/* ============================================================
 * 代谢调节 / 离散训练模板（CrossFit 式能量代谢课）
 * ============================================================ */
const CONDITIONING = [
  { id:'emom_kb', name:'EMOM 10′ · 壶铃摆 + 俯卧撑', equip:['kb','body'], phases:['gpp','conversion'],
    scheme:'每分钟 1 轮：壶铃摆 15 次 + 俯卧撑 10 次，共 10 分钟；剩余时间休息',
    load:'RPE 7–8 · 心率 80–88% HRmax', target:'髋爆发 + 上肢推力耐力' },
  { id:'amrap_mixed', name:'AMRAP 12′ · 哑铃抓举 + Pogo + 熊爬', equip:['db','body'], phases:['speed','conversion'],
    scheme:'12 分钟内尽可能多轮：哑铃抓举 8/侧 + Pogo 跳 20 次 + 熊爬 10 m',
    load:'RPE 8 · 心率 85–92% HRmax', target:'全身功率 + 代谢' },
  { id:'no_rest_circuit', name:'无间歇循环 5 轮 · 壶铃摆/哑铃抓举/俯卧撑/Pogo', equip:['kb','db','body'], phases:['gpp','conversion'],
    scheme:'壶铃摆 20 → 哑铃抓举 8/侧 → 俯卧撑 15 → Pogo 30 s，动作间不歇，轮间 60 s，共 5 轮',
    load:'RPE 8 · 心率 85–92% HRmax', target:'无氧耐力 + 动作密度' },
  { id:'bike_intervals', name:'风阻单车 30s on / 30s off × 12', equip:['bike'], phases:['gpp','power'],
    scheme:'30 秒全力 / 30 秒慢骑，共 12 组（约 12 分钟）',
    load:'RPE 8 · 峰值心率 90%+', target:'心肺功率、低关节冲击' },
  { id:'sled_metcon', name:'雪橇推 20 m × 8（轻负荷短间歇）', equip:['sled'], phases:['speed','conversion'],
    scheme:'20 m 轻负荷雪橇推，间歇 45 s，共 8 组',
    load:'RPE 8 · 心率 85–90% HRmax', target:'加速力量 + 乳酸耐受' },
  { id:'wallball_emom', name:'EMOM 12′ · 墙球 + 波比', equip:['mb','body'], phases:['conversion','speed'],
    scheme:'奇数分钟墙球 12 次，偶数分钟波比 10 次，共 12 分钟',
    load:'RPE 8–9 · 心率 88–95% HRmax', target:'全身爆发 + 比赛节奏' },
  { id:'discrete', name:'离散训练 · 全天 3 次微剂量', equip:['kb','body'], phases:['gpp','conversion'],
    scheme:'早/午/晚各 1 次：壶铃摆 20 + 俯卧撑 10 + 跳绳 60 s；不追求疲劳，只累积容量',
    load:'RPE 5–6 · 不影响专项训练', target:'低疲劳累积、技术保持（适合赛程密集期）' },
  { id:'sandbag', name:'沙袋搬运 6 × 20 m（对抗耐力）', equip:['body'], phases:['conversion','power'],
    scheme:'沙袋抱行/扛肩 20 m，间歇 60 s，共 6 组',
    load:'RPE 7–8', target:'对抗力量 + 躯干稳定' },
  { id:'devils_row', name:'恶魔推 + 划船 5 轮', equip:['db','rower'], phases:['power','conversion'],
    scheme:'恶魔推 10 次 + 划船 250 m，共 5 轮，轮间 90 s',
    load:'RPE 8–9', target:'全身代谢 + 拉力耐力' },
  { id:'rope_metcon', name:'跳绳 8 × 45 s / 15 s（踝弹性 + 代谢）', equip:['body'], phases:['gpp','speed'],
    scheme:'45 秒快跳 / 15 秒休息，共 8 组',
    load:'RPE 7', target:'踝刚度 + 心肺' },
  { id:'yoyo_cond', name:'Yo-Yo IR1 间歇恢复跑', equip:['track'], phases:['conversion','speed'],
    scheme:'20 m 折返递增配速，力竭前 2 次停止；记录完成的级别',
    load:'RPE 9 · 心率 90%+', target:'专项反复冲刺恢复能力' }
];

/* 各训练日的主项安排（只列「力量主项」；奥举主项由 OLY_CORE 周内轮转另行安排） */
const MAIN_BY_DAYTYPE = {
  lower:  ['back_squat','deadlift'],
  lower2: ['front_squat','rdl'],
  upper:  ['bench_press','ohp'],
  upper2: ['ohp','bench_press'],
  speed:  ['back_squat','deadlift']
};

/* ★ 三大必练奥举主项（每次力量课必排 1 个，按 exposure 周内轮转，三选一轮流覆盖）
   顺序即平手时的优先序：高翻 → 颈后急推 → 杠铃分腿挺举 */
const OLY_CORE = ['power_clean','push_press_behind_neck','split_jerk'];

/* 奥举与训练日主题的匹配倾向：当日首选 / 次选（仅用于打破平手，不限制轮转覆盖） */
const OLY_SLOT_PREF = {
  lower:  { primary:'power_clean',             secondary:'split_jerk' },
  lower2: { primary:'split_jerk',              secondary:'power_clean' },
  upper:  { primary:'push_press_behind_neck',  secondary:'power_clean' },
  upper2: { primary:'push_press_behind_neck',  secondary:'split_jerk' },
  speed:  { primary:'power_clean',             secondary:'split_jerk' }
};

/* 奥举主项元信息（用于计划横幅与档案提示） */
const OLY_CORE_LABEL = { power_clean:'地面高翻', hang_power_clean:'悬垂高翻', push_press_behind_neck:'颈后急推', split_jerk:'杠铃分腿挺举' };

/* 体感修正：用于与 RPE 偏差叠加 */
const FEEL_ADJUST = { '轻松':-0.5, '适中':0, '吃力':0.5, '非常吃力':1.0 };

/* 周期模板（每周训练日主题） */
const WEEK_TEMPLATES = {
  3: [
    { day:1, type:'lower',  title:'下肢最大力量（高强度·低容量）' },
    { day:3, type:'upper',  title:'上肢力量 + 核心' },
    { day:5, type:'speed',  title:'增强式/冲刺 + 奥举爆发 + 田径场体能' }
  ],
  4: [
    { day:1, type:'lower',  title:'下肢最大力量（高强度·低容量）' },
    { day:2, type:'upper',  title:'上肢力量 + 投掷/核心' },
    { day:4, type:'speed',  title:'增强式/冲刺 + 奥举爆发' },
    { day:5, type:'lower2', title:'辅助力量 + 后链（容量日）' }
  ],
  5: [
    { day:1, type:'lower',  title:'下肢最大力量（高强度·低容量）' },
    { day:2, type:'upper',  title:'上肢力量 + 核心' },
    { day:3, type:'speed',  title:'增强式/冲刺 + 奥举爆发' },
    { day:4, type:'upper2', title:'上肢辅助 + 肩袖' },
    { day:5, type:'lower2', title:'下肢辅助 + 核心（容量日）' }
  ]
};

/* 心率-RPE 匹配参考：不同 RPE 下的期望心率储备百分比（HRR%） */
const HR_EXPECTED = [[5,60],[6,68],[7,76],[8,84],[9,91],[10,97]];

/* 文献与实践依据 */
const REFERENCES = [
  {
    "t": "E01 · American College of Sports Medicine Position Stand. Resistance Training Prescription for Muscle Function, Hypertrophy, and Physical Performance in Healthy Adults: An Overview of Reviews · DOI 10.1249/MSS.0000000000003897",
    "k": "力量、肌肥大与功率目标需要不同的负荷、容量及执行要求；并非人人都需要复杂技术或练至力竭。 适用边界：不是精英篮球专属指南；不能用其一般成人结论否定竞技周期化，也不能把通用功率负荷区间直接套给所有奥举衍生动作。"
  },
  {
    "t": "E02 · Exploring the Dose–Response Relationship Between Estimated Resistance Training Proximity to Failure, Strength Gain, and Muscle Hypertrophy: A Series of Meta-Regressions · DOI 10.1007/s40279-024-02069-2",
    "k": "力量增长与估计 RIR 的关系很小；增肌对更接近力竭的刺激更敏感。 适用边界：探索性结果且 RIR 是估计值；不能据此宣称某个精确 RIR 对所有运动员最优。"
  },
  {
    "t": "E03 · Effects of different velocity loss thresholds during resistance training on jump and sprint performance in trained populations: a systematic review and three-level meta-analysis · DOI 10.3389/fphys.2026.1893020",
    "k": "较低速度损失对部分跳跃及冲刺指标有小幅有利效应。 适用边界：证据质量低至中等，部分结局无显著差异；不支持越低越好或全动作统一阈值。"
  },
  {
    "t": "E04 · Optimizing Post-activation Performance Enhancement in Athletic Tasks: A Systematic Review with Meta-analysis for Prescription Variables and Research Methods · DOI 10.1007/s40279-024-02170-6",
    "k": "PAPE 受热身完整性、训练经历、激活方式与恢复时长影响；完整热身后额外效应可能很小。 适用边界：总体偏倚风险高、合并证据确定性低；急性表现变化不能直接等同长期训练收益。"
  },
  {
    "t": "E05 · The effects of different velocity loss thresholds on post-activation performance enhancement in basketball players · DOI 10.7717/peerj.21550",
    "k": "在完整热身后，80% 1RM、5–20% 速度损失的方案在 3/8 分钟未产生显著组平均 CMJ 表现改善；个体反应存在差异。 适用边界：19 名男子大学运动员的急性实验；相对力量未显著调节结果，不能据此把固定力量比值作为 PAPE 资格或保证有效的阈值。"
  },
  {
    "t": "E06 · Effects of 12 weeks of French contrast training on lower-limb explosive performance in male collegiate basketball players · DOI 10.1186/s13102-026-02021-z",
    "k": "在该方案下，法式对比组相对所比较的传统抗阻方案改善了若干下肢表现指标。 适用边界：单项小样本研究且试验为事后注册；不能证明优于所有合理的传统计划，也不应照搬其固定百分比。"
  },
  {
    "t": "E07 · The Effectiveness of Cluster vs. Rest-Redistribution Set Configurations to Maintain Movement Velocity During Resistance Training: A Systematic Review and Bayesian Network Meta-analysis · DOI 10.1186/s40798-026-01106-w",
    "k": "群聚及休息重分配通常比传统连续组更能维持动作速度；不同替代结构间差别可能很小。 适用边界：主要回答急性速度维持；没有验证本项目三个动作专属的 1×15、固定心率系数或长期最优方案。"
  },
  {
    "t": "E08 · Changes in Sprinting and Jumping Performance During Preseason in Professional Basketball Players · DOI 10.3390/jfmk10030339",
    "k": "公开计划同时包含下肢力量、爆发力与上肢增肌，并使用不同 RIR：分别为 1–3、6–8 与 0–2。 适用边界：属于已实施的职业实践报告，不能单独证明哪种动作或 RIR 造成成绩变化；位置分组差异有限。"
  },
  {
    "t": "E09 · Compatibility of Concurrent Aerobic and Strength Training for Skeletal Muscle Size and Function: An Updated Systematic Review and Meta-Analysis · DOI 10.1007/s40279-021-01587-7",
    "k": "最大力量和肌肥大通常可以兼容；爆发力适应更可能受到同课并行安排影响。 适用边界：不等于所有有氧与力量都必须分日；田径场独立且不连续是用户明确要求。"
  },
  {
    "t": "E10 · Impact of Lower-Volume Training on Physical Fitness Adaptations in Team Sports Players: A Systematic Review and Meta-analysis · DOI 10.1186/s40798-024-00808-3",
    "k": "较低容量可能取得相近适应；减量中减少容量并保留质量具有实践依据。 适用边界：证据确定性很低，不能确定统一最小有效剂量或通用减量百分比，更不支持赛前 10 天全部停力量。"
  },
  {
    "t": "E11 · Length, structure, and organization of in-season programs",
    "k": "围绕比赛、旅行与专项课安排简洁的全身抗阻课；赛季内仍保留力量发展/维持机会。 适用边界：专业实践建议，不是某位现役 NBA 运动员的最新私有完整计划；页面没有清晰发表日期，不推定年份。"
  },
  {
    "t": "E12 · Microdosing – Resistance Training Frequency and its Implications for Sports Performance",
    "k": "公开篮球示例在双赛周保留短小的弹跳、力量/功率和拉类训练，并按比赛日拆分课次。 适用边界：示例不等于某球队实测完整处方；其中百分比不能直接外推给本项目运动员。"
  },
  {
    "t": "E13 · Evidence and future directions of microdosing strategies in team sports: a systematic review · DOI 10.5114/biolsport.2026.161104",
    "k": "小剂量分散训练可作为密集赛程中的一种编排选择；等总量时部分结果与传统分配相近或更好。 适用边界：定义、剂量和研究对象不统一，长期证据有限；2027 是卷期年份，文章已于 2026-11-16 在线公开。"
  },
  {
    "t": "E14 · Heart Rate Determined Rest Intervals in Hypertrophy-Type Resistance Training",
    "k": "存在以个体心率辅助休息安排的研究。 适用边界：不是动态中腿拉/高翻/颈后急推 1×15 单次群聚的验证；不能据此支持峰值心率×0.89、固定心率上限或所谓错过 PCr 恢复窗口。"
  },
  {
    "t": "E15 · Individualized Amplitude–Time Models of Post-activation Performance Enhancement Using the Velocity-Loss Method in Trained Populations: A Systematic Review and Individual Participant Data Meta-analysis · DOI 10.1007/s40279-026-02569-3",
    "k": "个体的表现—恢复时间关系不同；恢复时间、激活强度和速度损失是重要变量，组层面有利处方不能直接充当个人最优处方。 适用边界：激活方式主要为深蹲和卧推，部分力量分层估计不稳定，女性数据少；不能把模型里的力量分界硬编码成资格标准。"
  },
  {
    "t": "E16 · Recovery After an Official Soccer Match: An Analysis of Markers of Muscle Damage and Oxidative Stress, and Endocrine, Neuromuscular and Perceptual Responses · DOI 10.3390/jfmk10030351",
    "k": "恢复指标的时间进程不同，48小时后仍可能存在损伤或疲劳表现，不能按固定日期宣告完全恢复。 适用边界：小样本观测研究；不能证明每人需要相同48/72小时间隔或直接推出本工具的组数。"
  },
  {
    "t": "E17 · Neuromuscular and Subjective Recovery Responses to Day and Night Fixtures During Congested and Noncongested Microcycles in Professional Soccer Players · DOI 10.1519/jsc.0000000000005508",
    "k": "赛后神经肌肉表现与主观恢复可能下降，应联合客观与主观信息调整，不把日夜赛或密集标签当成独立的负荷公式。 适用边界：观测性结果，不能证明本工具比赛前后2/3天或单一阈值最优；女性和青少年外推有限。"
  },
  {
    "t": "E18 · Plyometric-jump training with versus without unstable load to improve physical fitness in trained young volleyball players: a randomized controlled trial · DOI 10.1186/s13102-026-02011-1",
    "k": "两种跳跃训练均改善部分纵跳高度和平衡表现，附加不稳定负荷的额外优势有限；支持保留常规跳跃，并按能力考虑进阶。 适用边界：短周期、小样本、回顾性注册；不能把不稳定负荷或每周3次跳课设为所有排球运动员默认，也不能直接验证本工具的技术课跳次阈值。"
  },
  {
    "t": "E19 · The Adductor Strengthening Programme prevents groin problems among male football players: a cluster-randomised controlled trial · DOI 10.1136/bjsports-2017-098937",
    "k": "渐进内收肌训练降低自报腹股沟问题，支持足球后链之外保留内收肌训练及短杠杆降阶。 适用边界：不是急性腹股沟痛的康复处方；本工具2组15–25秒等长支撑并非照搬该研究，不能宣称等效预防效果。"
  },
  {
    "t": "E20 · Harper DJ et al. Biomechanical and Neuromuscular Performance Requirements of Horizontal Deceleration: A Review with Implications for Random Intermittent Multi-Directional Sports · Sports Med 2022 · DOI 10.1007/s40279-022-01693-0",
    "k": "多向球类运动中高强度减速比高强度加速更频繁、冲击力与负荷率更高；离心肌力、反应力量与低重心膝踝对线控制是关键决定因素，支持按基础下落控制→单腿/侧向定住→高速冲刺急停与侧向变向制动递进。 适用边界：叙述性综述而非干预RCT，出现膝痛须暂停高冲击制动并转康复评估。"
  },
  {
    "t": "E21 · Negra Y et al. Effects of a horizontal speed deceleration training programme on measures of physical fitness in youth male handball players · J Sports Sci 2024 · DOI 10.1080/02640414.2024.2356440",
    "k": "8周水平减速训练随机对照试验改善了CMJ纵跳、505变向与反复冲刺表现，支持在保留原力量/功率主课的同时加入专门减速制动练习。 适用边界：小样本青少年男子手球人群且未直接观察损伤发生率，外推成年篮/排/足人群需按恢复控制剂量。"
  },
  {
    "t": "E22 · van Dyk N, Behan FP, Whiteley R. Including the Nordic hamstring exercise in injury prevention programmes halves the rate of hamstring injuries: a systematic review and meta-analysis of 8459 athletes · Br J Sports Med 2019 · DOI 10.1136/bjsports-2018-100045",
    "k": "纳入北欧挺（NHE）的防伤方案显著降低腘绳肌损伤率，支持在下肢课与前链主导分型运动员中安排低疲劳腘绳离心训练。 适用边界：原始研究以足球等冲刺项目为主，效果高度依赖长期依从性与渐进低剂量。"
  },
  {
    "t": "E23 · Lian ØB, Engebretsen L, Bahr R. Prevalence of Jumper's Knee Among Elite Athletes From Different Sports · Am J Sports Med 2005 · DOI 10.1177/0363546504270454；Rio E et al. Isometric exercise induces analgesia and reduces inhibition in patellar tendinopathy · Br J Sports Med 2015 · DOI 10.1136/bjsports-2014-094386",
    "k": "排球与篮球等高频弹跳项目髌腱病患病率显著偏高；股四头肌等长负荷在急性期具有镇痛与负荷管理价值。 适用边界：Rio 2015为小样本急性交叉试验；西班牙蹲、胫骨前肌与屈膝比目鱼肌等长属常见体能与理疗实践，不能替代医疗诊断。"
  },
  {
    "t": "E24 · Lauersen JB et al. The effectiveness of exercise interventions to prevent sports injuries · Br J Sports Med 2014 · DOI 10.1136/bjsports-2013-092538；Longo UG et al. FIFA 11+ in Elite Male Basketball Players · Am J Sports Med 2012 · DOI 10.1177/0363546512438761；McGuine TA & Keene JS · Am J Sports Med 2006 · DOI 10.1177/0363546505284191",
    "k": "力量训练、神经肌肉落地控制与单腿平衡训练可降低运动损伤及篮球下肢/踝扭伤风险，支持每课保留低疲劳防伤强化。 适用边界：各RCT方案异质性大，不能宣称单一动作免疫损伤。"
  },
  {
    "t": "E25 · Morin JB & Samozino P. Interpreting Power-Force-Velocity Profiles for Individualized and Specific Training · Int J Sports Physiol Perform 2016 · DOI 10.1123/ijspp.2015-0638；Jiménez-Reyes P et al. · Front Physiol 2017 · DOI 10.3389/fphys.2016.00677",
    "k": "针对力-速曲线失衡（力量赤字型采用高负荷肌力导向处方 vs 速度/RFD滞后型采用低容量快速发力与弹道对比处方）以及发力矢量偏置进行个体化抗阻定制，显著优于全队套用同一模板的固定训练组。 适用边界：分型阈值受测试协议与队内样本影响，应随阶段复测动态刷新处方。"
  },
  {
    "t": "E26 · Suchomel TJ, Nimphius S, Stone MH. The Importance of Muscular Strength in Athletic Performance · Sports Med 2016 · DOI 10.1007/s40279-016-0486-0；Suchomel TJ, Comfort P, Lake JP. Weightlifting Derivatives · Strength Cond J 2017 · DOI 10.1519/SSC.0000000000000275",
    "k": "相对最大力量是爆发与减速能力的底座；地面高翻、悬垂高翻、高翻拉、中腿拉等不同举重衍生动作覆盖力-速曲线不同区间。 适用边界：中腿拉3×3＝150%悬垂高翻1RM及高抓＝高翻×60%为教练设定的基线换算规则，实际执行须结合速度与技术校准。"
  },
  {
    "t": "E27 · Sayers SP et al. Cross-validation of three jump power equations · Med Sci Sports Exerc 1999 · DOI 10.1097/00005768-199904000-00013；Tufano JJ, Brown LE, Haff GG. Cluster Set Structures · J Strength Cond Res 2017 · DOI 10.1519/JSC.0000000000001581",
    "k": "纵跳与体重回归方程可用于无测力台条件下横向估算峰值功率（五维分型手册采用CMJ回归式）；组内间歇的群聚结构有助于维持每次动作速度与功率输出。 适用边界：回归功率不等同测力台实测；群聚1×15默认15 s间歇并结合心率+RPE调控负荷属教练可调实践方案，仍以动作速度与技术质量为硬门槛。"
  },
  {
    "t": "E28 · Andersen V et al. Muscle Activation and Strength in Squat and Bulgarian Squat on Stable and Unstable Surface · Int J Sports Med 2014 · DOI 10.1055/s-0034-1382016；Speirs DE et al. Unilateral vs. Bilateral Squat Training · J Strength Cond Res 2016 · DOI 10.1519/JSC.0000000000001096；Helme M et al. · J Strength Cond Res 2022 · DOI 10.1519/JSC.0000000000003727",
    "k": "有训练经验男性杠铃保加利亚分腿蹲6RM约为双腿背蹲6RM的64.2%（前侧工作腿承受约84.4%垂直地面反作用力），单侧杠铃分腿蹲训练在单腿力量、冲刺与505变向上可获得与双侧背蹲相当的迁移；支持杠铃保加利亚蹲以背蹲1RM约61.5%作e1RM基准并禁止与原地分腿蹲同课叠加。 适用边界：比例受后脚高度与躯干倾角影响，首课须按RIR校准，无杠铃或平衡受限时降阶为哑铃。"
  },
  {
    "t": "E29 · Ebben WP et al. Using Squat Testing to Predict Training Loads for the Deadlift, Lunge, Step-Up, and Leg Extension Exercises · J Strength Cond Res 2008 · DOI 10.1519/JSC.0b013e31818747c9；Appleby BB, Newton RU, Cormack SJ · J Strength Cond Res 2019 · DOI 10.1519/JSC.0000000000003055",
    "k": "深蹲力量可有效回归预测杠铃登阶（Step-Up）与箭步蹲工作负荷，且70–90%单侧1RM杠铃登阶在单侧地面反作用力刺激上显著高载荷并改善下肢力量与变向表现；结合教练实践基准（背蹲155 kg时4×4杠铃登阶100 kg、杠铃保加利亚蹲80 kg）及普列平表84%强度，设定杠铃登阶e1RM≈0.77×背蹲1RM、杠铃后撤箭步蹲≈0.60×背蹲1RM。 适用边界：预测负荷高度依赖箱高（推荐膝关节约90°或略高）且严禁后腿蹬地借力。"
  },
  {
    "t": "E30 · Suchomel TJ, Comfort P, Stone MH. Weightlifting Pulling Derivatives: Rationale for Implementation and Application · Sports Med 2015 · DOI 10.1007/s40279-015-0314-y",
    "k": "省去翻腕接杠环节的杠铃高拉（High Pull）等拉类衍生项消除了接杠机动性限制，可在85–110%+高翻1RM区间灵活覆盖速度力量至力量速度带；支持杠铃高拉以高翻1RM为1:1同基准，并在低次数高强度处方（如3×3）与高翻一致或增加2.5 kg，组次调整时按普列平表同步换算。 适用边界：杠路偏离或拉高显著下降时立即减重，不以牺牲三伸展速度换取绝对公斤数。"
  },
  {
    "t": "E31 · Taylor JB et al. Activity Demands During Multi-Directional Team Sports: A Systematic Review · Sports Med 2017 · DOI 10.1007/s40279-017-0772-5；Escamilla RF et al. · Clin Biomech 2010 · DOI 10.1016/j.clinbiomech.2009.11.003；McGill SM. Core Training: Evidence Translating to Better Performance and Injury Prevention · Strength Cond J 2010 · DOI 10.1519/SSC.0b013e3181df4521",
    "k": "篮球、排球与足球包含大量侧向滑步、切入变向与身体接触对抗；哥萨克深蹲、侧箭步蹲、侧向登阶及抗阻侧滑步强化额状面髋外展/内收控制，而抗伸展、抗侧屈（单侧负重走）与抗旋转三维核心刚性减少上下肢力传导泄漏。 适用边界：额状面抗阻动作受髋踝活动度制约，须从可控深度与轻负荷渐进。"
  },
  {
    "t": "E32 · Suchomel TJ, Nimphius S, Bellon CR, Stone MH. The Importance of Muscular Strength: Training Considerations · Sports Med 2018 · DOI 10.1007/s40279-018-0862-z；Contreras B et al. Force-Vector Theory: Barbell Hip Thrust vs Front Squat · J Strength Cond Res 2017 · DOI 10.1519/JSC.0000000000001510",
    "k": "不同相对力量水平、四肢杠杆比例、前后链比率与上下肢推拉结构的运动员需要差异化的抗阻动作选择、组次强度曲线与周课次分配（如推力过载型加密水平拉与肩胛稳定、下肢力量赤字与足球冲刺型加密下肢单侧与后链课次、垂直/水平矢量偏置差异化选用蹲类与臀推）。 适用边界：个体化排课属于综合决策规则而非单一固定公式，临场仍须依据RPE与动作速度动态微调。"
  }
];
