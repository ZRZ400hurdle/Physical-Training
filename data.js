/* ============================================================
 * data.js — 体能训练工作台知识库
 * 依据：NSCA 力量与体能训练基础、Bompa & Haff 周期化理论、
 *       RPE/RIR 与心率自我调节研究、增强式与短跑训练文献、
 *       王卫星《实用体能训练指南》及篮球专项体能周期训练实践
 * ============================================================ */

/* 动作库：[id, 名称, 类别, 标签, 动作要点, 所需器械, 降阶动作, 升阶动作] */
const EX_RAW = [
  /* ---------------- 主项 ---------------- */
  ['back_squat','杠铃背蹲','主项','主项,下肢,蹲,最大力量,力量','杠位稳定，膝盖朝脚尖，全脚掌着地，蹲至髋低于膝','barbell,rack','goblet_squat|box_squat','pause_squat|front_squat'],
  ['power_clean','高翻','主项','主项,奥举,爆发,下肢,全身','髋膝踝三关节爆发伸展，接杠时肘部快速翻转，杠贴近身体','barbell,platform','kb_swing|hang_power_clean','clean_pull|power_snatch'],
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
  ['hang_power_clean','悬垂高翻','奥举爆发','奥举,爆发,下肢,速度','髋部起始，取消一拉，专注二拉速度与接杠','barbell,platform','kb_clean|kb_swing','power_clean'],
  ['clean_pull','高翻拉','奥举爆发','奥举,爆发,髋,最大力量','不翻腕，只做拉力，超载重量发展高翻基础力量','barbell','rdl|deadlift','power_clean'],
  ['snatch_pull','抓举拉','奥举爆发','奥举,抓举,髋,最大力量','宽握超负荷拉，强化抓举背链与伸展功率','barbell','snatch_deadlift|rdl','snatch'],
  ['kb_swing','壶铃摆动','奥举爆发','爆发,髋,体能,代谢,全身','髋部铰链发力而非手臂上抬，顶端臀部收紧，保持背部中立','kb','kb_deadlift|hip_thrust','kb_clean|db_snatch'],
  ['db_snatch','哑铃抓举','奥举爆发','爆发,单侧,全身,代谢,速度','单手将哑铃从地面加速拉至头顶，髋部驱动，接住时锁定','db','kb_swing|db_row','snatch'],
  ['kb_clean','壶铃高翻','奥举爆发','爆发,全身,代谢,力量','壶铃贴身上翻至架位，腕部放松，避免撞击前臂','kb','kb_swing|kb_deadlift','power_clean'],
  ['turkish_getup','土耳其起立','奥举爆发','核心,稳定,单侧,肩,活动度','分段起身，壶铃始终垂直，眼随铃走，全程控制','kb','side_plank|pallof_press','kb_clean'],
  ['rocket_push','火箭推','奥举爆发','上肢,推,爆发,速度,全身','借力推+挺举组合的连续爆发上推，强调下肢驱动与快速锁定','barbell','push_press|ohp','split_jerk'],
  ['thruster','杠铃深蹲推举','奥举爆发','爆发,全身,体能,代谢,下肢','前蹲起身顺势上推，一次发力完成，节奏连贯','barbell','rocket_push|goblet_squat','split_jerk'],

  /* ---------------- 蹲类 ---------------- */
  ['front_squat','前蹲','蹲类','下肢,蹲,最大力量,核心,稳定','杠置于三角肌前束，肘高抬，躯干直立，膝随脚尖方向','barbell,rack','goblet_squat|back_squat','pause_squat|overhead_squat'],
  ['bulgarian_split_squat','保加利亚分腿蹲','蹲类','下肢,蹲,单侧,稳定,力量','后脚垫高，重心在前腿，躯干略前倾，膝盖不内扣','db,box','split_squat|reverse_lunge','pistol_squat|single_leg_hop'],
  ['pistol_squat','单腿深蹲','蹲类','下肢,单侧,稳定,力量,平衡','单腿下蹲至最低，另一腿前伸，控制离心不塌腰','body','split_squat|step_up','bulgarian_split_squat'],
  ['box_squat','箱蹲','蹲类','下肢,蹲,髋,最大力量,速度','坐箱不放松，保持张力，臀部后引，可配合负荷停顿发展启动力','barbell,rack,box','goblet_squat|back_squat','pause_squat|quarter_squat'],
  ['quarter_squat','1/4蹲','蹲类','下肢,蹲,最大力量,速度','只下蹲至约1/4幅度，可超载重量，强化底部以上发力与膝踝刚度','barbell,rack','box_squat|squat_jump','back_squat'],
  ['pause_squat','暂停蹲','蹲类','下肢,蹲,最大力量,稳定','底部停顿2–3秒消除牵张反射，强化底部力量与姿势控制','barbell,rack','box_squat|goblet_squat','front_squat'],
  ['zercher_squat','泽奇蹲','蹲类','下肢,蹲,核心,最大力量','杠置于肘窝，躯干直立，对核心与上背要求高，适合基础力量补充','barbell','goblet_squat|front_squat','back_squat'],
  ['goblet_squat','高脚杯蹲','蹲类','下肢,蹲,活动度,基础','抱壶铃/哑铃于胸前，作为活动度与动作模式教学工具','kb','air_squat','front_squat'],
  ['air_squat','自重深蹲','蹲类','下肢,蹲,基础,活动度','双臂前平举配平，全脚掌着地，蹲至髋低于膝','body','','goblet_squat'],
  ['reverse_lunge','后撤箭步蹲','蹲类','下肢,单侧,稳定,力量','向后迈步，前脚跟蹬地发力，躯干直立，膝盖不内扣','db','split_squat|air_squat','walking_lunge|bulgarian_split_squat'],
  ['walking_lunge','行进箭步蹲','蹲类','下肢,单侧,耐力,力量','连续行进，控制节奏，适合体能与单侧力量结合','db','reverse_lunge|split_squat','bulgarian_split_squat'],
  ['lateral_lunge','侧箭步蹲','蹲类','下肢,单侧,稳定,活动度','侧向迈步，重心移至侧腿，强化髋外展与变向能力','db','split_squat|lateral_hop','cossack_squat'],
  ['cossack_squat','哥萨克侧蹲','蹲类','下肢,单侧,活动度,稳定','一侧腿伸直脚跟着地，另一侧深蹲，强化内收肌与髋活动度','body','lateral_lunge','lateral_bound'],
  ['split_squat','分腿蹲（原地）','蹲类','下肢,单侧,蹲,基础','前后分腿站立，垂直下蹲，前脚全掌受力，躯干直立','db','air_squat','reverse_lunge|bulgarian_split_squat'],
  ['step_up','登箱','蹲类','下肢,单侧,力量,平衡','单腿蹬箱起身，控制离心，膝盖对齐脚尖','box','split_squat','bulgarian_split_squat'],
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
  ['db_shoulder_press','哑铃肩推','推类','上肢,推,力量,稳定','哑铃路径自然，肩胛稳定，避免耸肩','db','pushup','ohp'],
  ['incline_bench','上斜卧推','推类','上肢,推,最大力量','凳面30–45度，重点发展上胸与肩前束','barbell,bench','db_bench|pushup','bench_press'],
  ['db_bench','哑铃卧推','推类','上肢,推,最大力量,稳定','哑铃路径可控，肩关节活动更自然，可作为卧推辅助','db,bench','pushup','bench_press'],
  ['pause_bench','暂停卧推','推类','上肢,推,最大力量,稳定','杠触胸停顿1–2秒，消除反弹，强化起始推力','barbell,bench','db_bench|pushup','bench_press'],
  ['dip','双杠臂屈伸','推类','上肢,推,力量,自重','躯干直立练三头，前倾练胸，肩部不适时减量','body','pushup','bench_press'],
  ['pushup','俯卧撑','推类','上肢,推,基础,自重','身体成直线，肩胛稳定，可作热身或体能循环','body','knee_pushup','dip|db_bench'],
  ['knee_pushup','跪姿俯卧撑','推类','上肢,推,基础,自重','膝部着地，身体成直线，控制离心','body','','pushup'],
  ['landmine_press','地雷管推举','推类','上肢,推,爆发,稳定','杠一端固定，斜向推起，肩部友好，可单侧进行','barbell','db_shoulder_press','push_press'],
  ['mb_chest_pass','药球胸前传球','推类','上肢,推,爆发,专项,速度','胸前快速推出，接球缓冲，模拟传球发力','mb','pushup','mb_slam'],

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
  ['plank','平板支撑','核心','核心,稳定,基础','肩在肘正上方，臀腹收紧，避免塌腰','body','dead_bug','hollow_hold'],
  ['side_plank','侧平板','核心','核心,稳定,单侧','身体成直线，髋不下沉，强化侧向稳定','body','dead_bug','suitcase_carry'],
  ['dead_bug','死虫','核心','核心,稳定,基础','腰椎贴地，对侧手脚缓慢伸展，控制节奏','body','','plank'],
  ['pallof_press','Pallof推','核心','核心,稳定,抗旋转','绳索胸前推出，抵抗旋转，保持躯干正直','cable','side_plank','suitcase_carry'],
  ['hanging_leg_raise','悬垂举腿','核心','核心,力量','骨盆后倾带动举腿，避免摆动借力','pullup','dead_bug|plank','ab_wheel'],
  ['ab_wheel','健腹轮','核心','核心,力量,稳定','跪姿推出，腰椎不塌，用腹部控制回收','body','plank','hanging_leg_raise'],
  ['russian_twist','俄罗斯转体','核心','核心,速度,专项','躯干旋转快速有力，可持药球增加负荷','mb','dead_bug','mb_rotational_throw'],
  ['farmers_carry','农夫行走','核心','核心,稳定,体能,握力','肩胛下沉，躯干直立，控制步幅与呼吸','db,kb','suitcase_carry','sandbag_carry'],
  ['suitcase_carry','单侧农夫走','核心','核心,稳定,单侧,握力','单侧负重，躯干抗侧屈，不向负重侧倾斜','kb','side_plank','farmers_carry'],
  ['bear_crawl','熊爬','核心','核心,稳定,全身,代谢','四点支撑膝离地，对侧手脚同步前移，骨盆稳定','body','dead_bug','sandbag_carry'],
  ['hollow_hold','空心支撑','核心','核心,稳定,力量','腰背贴地，肩脚离地，保持腹压与呼吸','body','plank','hanging_leg_raise'],
  ['mb_rotational_throw','药球旋转抛','核心','核心,爆发,专项,速度','髋-躯干-上肢顺序发力，模拟投篮/对抗旋转链','mb','russian_twist','mb_slam'],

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
  ['cm_jump','连续纵跳摸高','弹跳速度','弹跳,爆发,下肢,专项','连续起跳摸高，落地即起，保持动作质量','body','squat_jump','depth_jump'],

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
  ['breathing_reset','呼吸重置','活动恢复','恢复,核心,稳定','仰卧90/90呼吸，呼气时肋骨下沉，重建腹压','body','','']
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
 * 阶段定义（主项强度由自动调节阶梯给出，此处为参考区间）
 * ============================================================ */
const PHASES = {
  gpp:        { key:'gpp',        name:'一般储备期', short:'一般储备', color:'#4f8cff', desc:'夯实基础力量、肌肉耐力、关节稳定与有氧底座；5+10 阶梯起量，强度中高、容量最大。', intensity:[62.5,75], reps:'5+10 / 3+10', rpe:'6.5–7.5', sets:3 },
  power:      { key:'power',      name:'最大功率期', short:'最大功率', color:'#ff6b35', desc:'发展最大力量与高功率输出，主项进入 5+5 重负荷阶梯；中高强度、中低容量。', intensity:[77.5,87.5], reps:'3–5', rpe:'8–9', sets:4 },
  speed:      { key:'speed',      name:'速度力量期', short:'速度力量', color:'#9b6dff', desc:'把最大力量转化为快速发力：群聚组 + 增强式 + 短距离冲刺，强度高、速度优先。', intensity:[75,85], reps:'2–3（快速）', rpe:'7–8', sets:4 },
  conversion: { key:'conversion', name:'专项转化期', short:'专项转化', color:'#12a594', desc:'将体能迁移到比赛：3+5 高强度主项、专项耐力与代谢调节，末期减量。', intensity:[80,90], reps:'3–5 / 间歇', rpe:'8–9', sets:3 }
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
  core:   ['核心','稳定'],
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
const OLY_CORE_LABEL = { power_clean:'高翻', push_press_behind_neck:'颈后急推', split_jerk:'杠铃分腿挺举' };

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
  { t:'Buskard A, Wood R, Mullin E, Bruneau M, Jaghab A, Thompson B. Heart Rate Determined Rest Intervals in Hypertrophy-Type Resistance Training. JEPonline, 2017;20(1):13-22.', k:'【心率决定间歇的核心证据】34 名受试者交叉试验：以「个体自身心率标记」决定组间间歇，比固定 60 s 完成显著更多次数、动作表现下降更小。证明恢复时机应按个体实时心率判定，而非固定时间或固定绝对心率值。' },
  { t:'Piirainen JM, et al. / Polar Research Center. Polar Work-Rest Guide Whitepaper, 2023（专利 US7914418 / EP2113290）.', k:'【个体化恢复目标的工程实现】逐组自动识别该组峰值心率，由峰值推导本人的恢复心率目标；心率降到目标即提示可开始下一组。明确指出固定间歇不考虑组内强度、疲劳累积、个体恢复能力与日内波动。本工作台「实测峰值 × 0.89」即此思路。' },
  { t:'Latella C, Teo WP, Drinkwater EJ, Kendall KL, Haff GG. The Acute Neuromuscular Responses to Cluster Set Resistance Training: A Systematic Review and Meta-Analysis. Sports Medicine, 2019;49(12):1861-1877.', k:'25 篇急性研究 meta：群聚组显著维持平均速度（SMD 0.86）、峰值速度（0.82）、平均功率（0.69）与峰值力（0.31）。15–45 s 组内间歇的作用是保住每次动作质量，不是让心率回到安静水平。' },
  { t:'Tufano JJ, Brown LE, Haff GG. Theoretical and Practical Aspects of Different Cluster Set Structures: A Systematic Review. Journal of Strength and Conditioning Research, 2017;31(3):848-867.', k:'系统梳理基础群聚组、休息重分配（rest redistribution）、休息暂停三类结构；爆发力项目建议单次或双次 + 20–30 s 组内间歇，以速度损失 ≤10% 为终止标准。' },
  { t:'Jukic I, Tufano JJ. Rest Redistribution Functions as a Free and Ad-Hoc Equivalent to Commonly used Velocity-Based Training Thresholds During Clean Pulls at Different Loads. Journal of Human Kinetics, 2019;68（DOI 10.2478/hukin-2019-0052；PMID 31531129）.', k:'【高翻/拉力直接证据】80–120% 高翻 1RM 下，把 3×6 传统组重分配为 9×2（组间 45 s），速度损失 10%/20% 阈值内的次数更多、速度与功率维持更好（大负荷下效应量大）。说明奥举群聚组的间歇应短、以质量为准。' },
  { t:'Davies TB, Halaki M, Orr R, Mitchell L, Hackett DA. Effect of Cluster vs Traditional Set Resistance Training on Strength, Power, Velocity, Hypertrophy and Muscular Endurance: A Systematic Review and Meta-analysis. Sports Medicine, 2021;51(10):2209-2227.', k:'29 项长期对照 meta：群聚组与传统组在力量、功率、速度、围度、耐力适应上总体无显著差异；群聚组的价值在课内速度与疲劳管理，应作为功率/速度质量工具而非「更累」的工具。' },
  { t:'Jukic I, Van Hooren B, Ramos AG, Helms ER, McGuigan MR, Tufano JJ. The Effects of Set Structure Manipulation on Chronic Adaptations to Resistance Training: A Systematic Review and Meta-Analysis. Sports Medicine, 2021.', k:'组结构 meta：群聚/休息重分配方案课内血乳酸更低（SMD 1.61）、RPE 更低（0.81）、速度与功率衰减更小（0.83–1.97）；支持在赛季中用它控制心血管与感知疲劳。' },
  { t:'Jukic I, García Ramos A, Helms ER, McGuigan MR, Tufano JJ. Acute Effects of Cluster and Rest Redistribution Set Structures on Mechanical, Metabolic, and Perceptual Fatigue During and After Resistance Training: A Systematic Review and Meta-analysis. Sports Medicine, 2020;50(12):2209-2236（PMID 32901442）.', k:'32 篇研究 meta：替代组结构显著减轻速度与功率衰减（SMD 0.83–1.97）、降低血乳酸（1.61）与 RPE（0.81）；真实群聚组比单纯休息重分配更省疲劳。为「组内间歇短、心率无需降到安静水平」提供直接代谢与感知证据。' },
  { t:'Hardee JP, Triplett NT, Utter AC, Zwetsloot KA, McBride JM. Effect of Interrepetition Rest on Power Output in the Bench Press / cluster-set protocols. Journal of Strength and Conditioning Research, 2012.', k:'40 s 次间间歇条件下速度与技术维持最佳、RPE 显著低于传统组；提示爆发力群聚组间歇落在 15–45 s 区间即可，不必等心率大幅回落。' },
  { t:'Hultman E, Bergström J, McLennan Anderson N (1967); Harris RC, Edwards RHT, Hultman E, et al. (1976); Sahlin K, Ren JM (1989). PCr resynthesis kinetics.', k:'磷酸肌酸再合成：20–30 s 约恢复 50–70%、60 s 约 75%。因此 15–30 s 组内间歇正是 PCr 部分恢复窗口；若等心率降到 120–130 bpm（常需数分钟），训练密度与功率质量都会丢失。' },
  { t:'Karvonen MJ, Kentala E, Mustala O (1957)；ACSM Guidelines for Exercise Testing and Prescription, 11th ed.', k:'心率储备法（HRR / Karvonen）与 %HRmax 分区：同一绝对心率对不同 HRmax/静息心率者代表完全不同的相对强度；个体化阈值必须用 %HRmax 或 %HRR 表达，不能跨人套用固定 bpm。' },
  { t:'Cui Y, Yu X, Xu J, Wu Y. Cluster vs Traditional Sets on Maximum Strength: A Systematic Review and Meta-analysis. Frontiers in Physiology, 2025.', k:'21 项长期力量试验：总体无差异，但 4–8 周短中周期群聚组略优（SMD 0.24），>9 周传统组略优；用于功率/转化期短板块最合适。' },
  { t:'Francis C. The Charlie Francis Training System / Speed Trap, 1990.', k:'高低负荷日分离（High-Low Approach）：高 CNS 需求内容（极速跑、大强度力量）与低 CNS 内容（有氧、恢复）分日安排，永不在同一天串联两种高强度刺激——本工作台「专项体能日独立成课」即源于此。' },
  { t:'Issurin VB. Block Periodization: Breakthrough in Sport Training, 2008.', k:'板块周期：同一中周期内集中少量目标能力，避免多目标同日混杂导致适应互相干扰（interference effect）。' },
  { t:'Verkhoshansky Y, Siff M. Supertraining, 6th ed, 2009.', k:'专项训练理论与共轭序列系统：力量与速度/耐力刺激按顺序分离施加，同日串联会稀释训练效应并抬升伤病风险。' },
  { t:'Haff GG. The Triphasic Training model / concurrent training interference（Hickson, 1980；Wilson et al., JSCR 2012 meta）.', k:'同期训练干扰效应：力量与高量耐力同日训练会显著削弱力量与功率增益；安排上应分日或至少间隔 6 小时以上。' },
  { t:'Prilepin AV. The training of weightlifters (О методике тренировки тяжелоатлетов), 1974；经典「Prilepin Chart」.', k:'用每组次数与总次数确定合理强度区间：55–65% 每组 3–6 次/总 24；70–75% 3–6 次/总 18；80–85% 2–4 次/总 15；90%+ 1–2 次/总 4。本工作台的主项强度即由组次按此表反推，再用阶梯基准封顶。' },
  { t:'Haff GG, Nimphius S. Training Principles for Power. Strength & Conditioning Journal, 2012.', k:'功率训练原则：最大力量是爆发力的基础；需在力量与速度之间做“功率谱”上的平衡安排。' },
  { t:'Suchomel TJ, Nimphius S, Stone MH. The Importance of Muscular Strength in Athletic Performance. Sports Medicine, 2016.', k:'最大力量水平与冲刺、跳跃、变向等专项表现高度相关，准备期应优先发展最大力量。' },
  { t:'Bompa TO, Haff GG. Periodization: Theory and Methodology of Training, 5th ed.', k:'宏观-中观-微观周期架构；准备期高量低强度，赛前期量降强度升，比赛期维持与减量。' },
  { t:'NSCA. Essentials of Strength Training and Conditioning, 4th ed.', k:'阻力训练负荷、组数次数、间歇与进阶的通用规范；主项优先、辅助补充。' },
  { t:'Helms ER 等 RPE/RIR 与 %1RM 对应研究（JSCR）；Reactive Training Systems RPE 表。', k:'RPE 每偏离目标 1 级约对应 2.5%–5% 负荷变化；5+ 组次的自调节（APRE）按完成次数决定下次负荷。' },
  { t:'Mann JB, Bryant KR, Johnstone B, et al. Effect of autoregulatory progressive resistance exercise on strength. JSCR, 2010.', k:'APRE（自动调节渐进抗阻）用每组实际完成次数决定下次重量，6 次一循环重估 1RM，与本表阶梯同源。' },
  { t:'Foster C, et al. A new approach to monitoring exercise training. JSCR, 2001.', k:'session-RPE（sRPE）作为训练负荷监控指标，可用于量化训练单调性与疲劳。' },
  { t:'Markovic G. Does plyometric training improve vertical jump height? A meta-analytical review. BJSM, 2007.', k:'增强式训练可显著提升纵跳（平均 4–8%）；落地质量与触地时间是关键，需渐进增加强度。' },
  { t:'Rumpf MC, Cronin JB, Pinder SD, et al. Effect of different training methods on sprint performance. JSCR, 2016.', k:'短距离冲刺、阻力/助力跑与增强式组合对 10–30 m 加速能力最有效。' },
  { t:'王卫星, 韩春远.《实用体能训练指南》《中国篮球体能训练指南》.', k:'篮球力量素质周期阶段：生理适应(40–65%1RM)→最大力量(70–90%1RM)→力量转换→保持/补偿。' },
  { t:'陆鹏. 篮球专项体能训练（周期训练），北体能.', k:'一般准备期以有氧耐力与基础力量为主；赛前期减量提强度，向无氧功率与跑跳爆发力转化。' },
  { t:'CT Yeh. 篮球年度周期化范本：从休季到决赛的完整训练蓝图.', k:'Macro/Meso/Micro 三层架构；力量 25–30%、爆发 15–20%、SAQ 15–20%、心肺体能 15–20% 的时间分配参考。' },
  { t:'Buchheit M, Laursen PB. High-intensity interval training, solutions to the programming puzzle. Sports Medicine, 2013.', k:'不同 work:rest 比例对应不同能量系统适应；短间歇发展 VO2max，长间歇发展速度耐力。' },
  { t:'Gamble P. Periodization of Training for Team Sports Athletes. Strength & Conditioning Journal, 2006.', k:'团队项目需在力量、速度、耐力间做并发训练管理，避免相互干扰（interference effect）。' },
  { t:'Cormie P, McGuigan MR, Newton RU. Developing Maximal Neuromuscular Power: Part 2. Sports Medicine, 2011.', k:'爆发力/功率训练应放在课的前段、低疲劳状态下完成，组间充分恢复；速度或功率下降即停止该练习，容量让位于质量。' },
  { t:'Davies G, Riemann BL, Manske R. Current Concepts of Plyometric Exercise. International Journal of Sports Physical Therapy, 2015.', k:'增强式与冲刺安排在力量训练之前或作为独立课；强度高、总量低，落地质量与触地时间是首要标准。' },
  { t:'Turner A. The Science and Practice of Periodization: A Brief Review. Strength & Conditioning Journal, 2011.', k:'高低负荷日交替（high/low day）把高强度中枢负荷日与低强度容量日分开，兼顾刺激与恢复，是团队项目最常用的周内结构。' },
  { t:'Issurin VB. Block Periodization versus Traditional Training Theory: A Review. Journal of Sports Medicine and Physical Fitness, 2008.', k:'集中单一刺激的板块安排可减少并发训练干扰；高强度体能课与最大力量课不宜叠在同一天。' },
  { t:'Docherty D, Hodgson MJ. Effect of Postactivation Potentiation on Sprint Performance. Journal of Strength and Conditioning Research, 2005.', k:'大重量激活后可出现 4–8 分钟的功率提升窗口，是法式对比组与 PAP 复合组的生理基础。' },
  { t:'Comyns TM, Harrison AJ, Hennessy LK, Jensen RL. The Optimal Complex Training Rest Interval for Athletes From Anaerobic Sports. JSCR, 2006.', k:'复合式（重+轻）训练的重轻间隔以 3–4 分钟为宜，间隔过短或被拉长都会削弱增强效应。' },
  { t:'Meeusen R, et al. Prevention, Diagnosis and Treatment of the Overtraining Syndrome. European Journal of Sport Science, 2013.', k:'每 3–4 周安排 1 周减载（负荷降 40–50%）是预防过度训练、维持长期适应的标准做法。' },
  { t:'Rippetoe M, Kilgore L. Starting Strength: Basic Barbell Training, 3rd ed, 2011.', k:'【渐进超负荷核心】线性渐进模型：开把留出递增余量，每次训练加重小幅（2.5%），当无法继续线性进步时切换组次结构或重估 1RM。本工作台「开把减5%、每次+2.5%、触顶升级组次」即源于此。' },
  { t:'Zourdos MC, Klemp A, Dolan C, et al. Novel Resistance Training-Specific Rating of Perceived Exertion Scale Measuring Repetitions in Reserve. JSCR, 2016;29(2):267-275.', k:'RPE/RIR 与 %1RM 的量化对应：RPE 每级约 2.5% 负荷变化；用 RPE 自动调节下次训练的递增幅度（+2.5%/维持/−2.5%），让计划跟着运动员真实状态走。' },
  { t:'Helms ER, Cronin J, Storey A, Cross MR. Application of the Repetitions in Reserve-Based Rating of Perceived Exertion Scale for Resistance Training. Strength and Conditioning Journal, 2016;38(4):42-52.', k:'RIR-based progression：完成时 RIR≥3（轻松）→ 加重；RIR 1–2（适中）→ 维持；RIR 0 或失败 → 减重或退阶。本工作台 RPE≤7→+2.5%、RPE=8→维持、RPE≥9→退2.5% 即此逻辑。' },
  { t:'Suchomel TJ, Wagle JP, Douglas J, et al. Implementing Resistance Training-Based Adaptations to Enhance Sports Performance. Strength and Conditioning Journal, 2018.', k:'渐进超负荷是长期适应的核心驱动力：强度与容量的周期性递增必须可量化、可追踪，运动员才能"看到提升"；自动调节（RPE/RIR）让递增在真实恢复状态下微调，避免盲目加重导致过度训练。' }
];
