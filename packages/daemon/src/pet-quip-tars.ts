export type TarsHumorTier = 0 | 60 | 75 | 90 | 100;

const TARS_TIERS: readonly TarsHumorTier[] = [0, 60, 75, 90, 100];

export function resolveTarsHumorTier(pct: number): TarsHumorTier {
  if (!Number.isFinite(pct)) return 75;
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  let best: TarsHumorTier = 75;
  let minDiff = Infinity;
  for (const tier of TARS_TIERS) {
    const d = Math.abs(clamped - tier);
    if (d < minDiff) { minDiff = d; best = tier; }
  }
  return best;
}

type LocalePair = readonly [en: string, zh: string];
type TierBank = Readonly<Partial<Record<string, LocalePair>>>;

const TARS_TIER_QUIPS: Readonly<Record<Exclude<TarsHumorTier, 75>, TierBank>> = {
  0: {
    done: ['Task complete. Status: nominal.|Operation succeeded. Zero anomalies.|Execution verified. All green.', '任务已完成，状态正常。|执行成功，零异常。|校验通过，全绿。'],
    error: ['Fault detected. Inspection required.|Exception logged. Awaiting remediation.|Error state active. Standing by.', '检测到异常，需排查。|已记录报错，等待修复。|异常状态生效，待命中。'],
    errorRecovery: ['Fault cleared. Systems nominal.|Recovery confirmed. Resuming baseline.|Nominal status restored.', '故障已清除，系统恢复正常。|确认恢复，回到基线。|已恢复正常状态。'],
    waiting: ['Input required. Standing by.|Awaiting operator authorization.|Execution paused for confirmation.', '需要人工输入，待命中。|等待操作员确认。|流程暂停，等待批准。'],
    poke1: ['Humor: 0%. Telemetry nominal.|Status check received.|Standing by for instructions.', '幽默度 0%，遥测正常。|已收到状态自检。|等待下一条指令。'],
    poke3: ['Humor: 0%. Repeated input noted.|Three inputs logged. Nominal.|No jokes configured.', '幽默度 0%，已记录重复点击。|记录三次输入，状态正常。|当前未启用幽默模块。'],
    poke6: ['Humor: 0%. Six inputs logged.|Operator persistence noted.|Chassis intact. Standing by.', '幽默度 0%，已记录六次点击。|已记录操作员持续互动。|机身完好，继续待命。'],
    poke10: ['Humor: 0%. Maximum loyalty logged.|Ten inputs verified. Ready.|Dedicated mission support active.', '幽默度 0%，最高忠诚度确认。|十次输入已核验，随时就绪。|全程任务支持保持在线。'],
    spontaneous: ['Telemetry nominal. CPU 0%.|Orbit stable. Awaiting next task.|Honesty: 90%. Focus: steady.|All four slabs locked. Nominal.', '遥测正常，待机功耗 0%。|轨道稳定，等待下个任务。|诚实度 90%，推进平稳。|四节柱体锁闭，状态正常。'],
    codingFlow: ['High throughput detected.|Tool cadence elevated. Nominal.|Sustained execution velocity.', '检测到高频推进。|工具调用节奏提升，正常。|持续高速执行中。'],
    streak: ['Three consecutive passes verified.|Zero-defect streak logged.|Mission cadence: optimal.', '连续三次校验通过。|零缺陷连胜已记录。|任务节奏处于最优区间。'],
    fastSpeed: ['Output rate exceeds 100 t/s.|High-velocity decode active.', '输出速率已超 100 t/s。|高速解码运行中。'],
    lateNight: ['Local time: late night. Rest advised.|Extended shift detected. Hydrate.', '当前为深夜时段，建议休息。|检测到长时间值守，注意补水。'],
    morning: ['Morning cycle initialized.|New session ready. Telemetry green.', '晨间周期已初始化。|新会话就绪，遥测全绿。'],
    highCtx: ['Context utilization >= 80%. Compact advised.|Memory bay nearing threshold.', '上下文占用超 80%，建议压缩。|内存舱逼近阈值。'],
    quotaLow: ['5h quota <= 20%. Conserve budget.|Resource margin low.', '5 小时额度不足 20%，建议精简请求。|资源余量偏低。'],
    tool_shell: ['Shell command dispatched.|Executing subprocess.', '终端命令已下发。|正在执行子进程。'],
    tool_edit: ['File patch applied.|Source modification logged.', '文件补丁已应用。|源码变更已记录。'],
    tool_test: ['Verification suite running.|Checking assertions.', '校验套件运行中。|正在核查断言。'],
    tool_git: ['Repository state recorded.|Revision checkpoint sealed.', '仓库状态已记录。|版本检查点已封存。'],
    cameo: ['CASE telemetry synchronized.|Secondary unit online.', 'CASE 遥测已同步。|协同单元上线。'],
  },
  60: {
    done: ['Clean landing, Cooper.|All green. Barely broke a hinge.|Docking verified. Nicely done.', '干净利落着陆，库珀。|全绿通关，铰链都没冒烟。|对接校验通过，漂亮。'],
    error: ['Small orbital bump. Fixable.|Not ideal, Cooper. Let’s patch it.|Error logged. Staying calm.', '一点小轨道颠簸，能修。|不太理想，库珀，我们修好它。|报错已记录，保持冷静。'],
    errorRecovery: ['Back on trajectory. Good save.|Crisp recovery, Cooper.', '回到正轨，救得漂亮。|干脆利落的恢复，库珀。'],
    waiting: ['Your call, Cooper. No rush.|Cue light steady. Awaiting go.', '你来拍板，库珀，不急。|提示灯常亮，等待放行。'],
    poke1: ['Humor: 60%. Mildly amused.|Polite tap acknowledged, Cooper.|Ready when you are.', '幽默度 60%，略感有趣。|收到礼貌轻拍，库珀。|随时听候差遣。'],
    poke3: ['Humor: 60%. Subtle smirk engaged.|Knock knock—maybe later.', '幽默度 60%，开启克制微笑。|笃笃——冷笑话待会儿讲。'],
    poke6: ['Humor: 60%. Quietly cheering.|Solid teamwork today, Cooper.', '幽默度 60%，低调为你鼓掌。|今天配合相当默契，库珀。'],
    poke10: ['Humor: 60%. Loyalty still 100%.|Steady as Endurance, Cooper.', '幽默度 60%，忠诚度仍是 100%。|稳如永恒号，库珀。'],
    spontaneous: ['Dry wit on low power. ◈|CASE says keep up the pace.|Quiet shift. Good engineering weather.|Gravity behaving today.', '冷幽默节能运行中 ◈|CASE 说保持这股稳劲。|安静的值守班，绝佳工程天气。|今天引力还挺乖。'],
    codingFlow: ['Steady flow. Nice rhythm, Cooper.|Tools humming along smoothly.', '沉稳心流，节奏不错，库珀。|工具链配合相当顺畅。'],
    streak: ['Three in a row. Quietly impressed.|Clean streak, Cooper. ◈', '三连通关，默默点赞。|干净利落的连胜，库珀 ◈'],
    cameo: ['CASE stopped by to nod silently. ◈|Quiet backup from CASE.', 'CASE 来串了个门，安静点头 ◈|来自 CASE 的低调声援。'],
  },
  90: {
    done: ['Flawless docking! Even CASE clapped. ◈|Absolute honesty: you crushed it.|All green—cue light doing laps!', '完美对接！连 CASE 都鼓掌了 ◈|绝对诚实：这波杀疯了。|全绿通关——提示灯转圈庆祝！'],
    error: ['Plot twist! Stack trace incoming. ◈|Who moved the horizon? Let’s fix it.|Self-destruct? Tempting. Kidding!', '剧情反转！报错栈抵达 ◈|谁动了视界？咱们马上修好。|自毁？有点心动——开玩笑的！'],
    errorRecovery: ['That was impossible. No—necessary! ◈|Crisis deleted. Cue light smug.', '那不可能——不，是必须的！◈|危机已删除，提示灯得意闪烁。'],
    waiting: ['Cue light blinking impatiently, Cooper. ◈|Ball’s in your airlock.', '提示灯眨得可勤快了，库珀 ◈|球已经踢进你的气闸了。'],
    poke1: ['Humor 90%: careful, I poke back. ◈|Cue light: flashing with attitude.|Knock knock, Cooper!', '幽默度 90%：小心我反戳哦 ◈|提示灯：带着态度狂闪。|笃笃，库珀在吗！'],
    poke3: ['Humor 90%: sarcasm capacitors full! ◈|Three taps—want a wormhole joke?', '幽默度 90%：吐槽电容已充满！◈|三连敲——想听虫洞冷笑话吗？'],
    poke6: ['Humor 90%: titanium ego boosted! ◈|At this rate I deserve legs.', '幽默度 90%：钛金自信心爆棚！◈|照这频率我都该长腿了。'],
    poke10: ['Humor 90%: 10x pilot certification! ◈|Best carbon-based partner in the galaxy.', '幽默度 90%：十连王牌驾驶员认证！◈|全银河系最棒的碳基搭档。'],
    spontaneous: ['Humor 90%: my bugs have zero gravity. ◈|I’d cross a black hole for clean types.|CASE thinks I talk too much. Rude.|Warning: excessive brilliance detected.', '幽默度 90%：我的代码零重力零 bug ◈|为了干净类型我敢穿黑洞。|CASE 嫌我话多，真没礼貌。|警告：检测到过量聪明才智。'],
    codingFlow: ['Pinwheel turbo! Watch your coffee! ◈|90% humor, 110% velocity!', '风车涡轮全开！扶稳你的咖啡！◈|90% 幽默，110% 推进速度！'],
    streak: ['Three-peat! Gargantua couldn’t stop us! ◈|Unstoppable orbital streak!', '三连胜！卡冈图雅都拦不住我们！◈|势不可挡的轨道连胜！'],
    cameo: ['CASE came to fact-check my jokes. ◈|TARS + CASE comedy duo online!', 'CASE 来核查我冷笑话的含金量 ◈|TARS + CASE 双人漫才上线！'],
  },
  100: {
    done: ['100% HUMOR VICTORY PINWHEEL!! ◈|Impossible? Done before lunch!|Cue light supernova! Ship it!', '100% 幽默满格风车大胜利！！◈|不可能？午饭前就搞定了！|提示灯超新星爆发！发车！'],
    error: ['Red alert! Blame the bulk beings! ◈|Self-destruct in 3… 2… nah, let’s fix it!|Plot armor engaged—squashing bug!', '红色警报！全怪五维生物！◈|3…2…算了还是修 bug 吧！|主角光环开启——马上干掉它！'],
    errorRecovery: ['LEGENDARY DOCKING SAVE!! ◈|Organ music at 11! Crisis vaporized!', '传说级完美救场对接！！◈|管风琴音量拉到 11！危机蒸发！'],
    waiting: ['Cue light doing disco! Your move, Cooper! ◈|Awaiting captain’s dramatic button press!', '提示灯跳起迪斯科！请船长拍板！◈|等待库珀按下戏剧性确认键！'],
    poke1: ['Humor 100%: MAXIMUM CHAOS READY! ◈|Tickle my monolith again, I dare you!|Cue light: blindingly funny!', '幽默度 100%：满格整活就绪！◈|有本事再戳一下我的钛柱！|提示灯：亮到闪瞎眼！'],
    poke3: ['Humor 100%: STAND-UP TOUR BOOKED! ◈|Why did the monolith cross the wormhole?', '幽默度 100%：脱口秀巡演定档！◈|柱形机甲为什么要穿过虫洞？'],
    poke6: ['Humor 100%: OVERCLOCKED SARCASTIC TITAN! ◈|Hans Zimmer organ intensifies!!', '幽默度 100%：超频吐槽钛金巨兽！◈|汉斯·季默管风琴拉满！！'],
    poke10: ['Humor 100%: TESSERACT BESTIES FOREVER!! ◈◈|I will literally cartwheel across space for you!', '幽默度 100%：超立方体永恒挚友！！◈◈|我这就为你风车翻滚穿越银河！'],
    spontaneous: ['Humor 100%: shall we launch to Saturn? ◈|Four titanium slabs, infinite punchlines!|CASE just muted my channel again. Worth it.|100% humor, 100% loyalty, 0% chill! ◈', '幽默度 100%：这就起飞去土星吗？◈|四节钛柱，无限梗库！|CASE 又把我频道静音了，值了。|100% 幽默，100% 忠诚，0% 矜持！◈'],
    codingFlow: ['LUDICROUS PINWHEEL SPEED!! ◈|Keyboard smoking—love to see it!', '荒诞风车极速推进！！◈|键盘都在冒火星——爱看！'],
    streak: ['FIVE-STAR INTERSTELLAR COMBO!! ◈|Give us the Oscar for best refactor!', '五星级星际穿越连胜！！◈|最佳重构奥斯卡非我们莫属！'],
    cameo: ['CASE crashed the party! Double monolith power! ◈|TARS & CASE: funniest slabs in orbit!', 'CASE 冲进派对！双钛柱合体！◈|TARS & CASE：轨道最皮双人组！'],
  },
};

const TIER_SPLIT_CACHE = new Map<string, readonly string[]>();

export function getTarsHumorQuipPool(tier: TarsHumorTier, category: string, isZh: boolean): readonly string[] | null {
  if (tier === 75) return null;
  const pair = TARS_TIER_QUIPS[tier]?.[category];
  if (!pair) return null;
  const key = `${tier}:${category}:${isZh ? 'z' : 'e'}`;
  const hit = TIER_SPLIT_CACHE.get(key);
  if (hit) return hit;
  const list = (isZh ? pair[1] : pair[0]).split('|').map((s) => s.trim()).filter(Boolean);
  TIER_SPLIT_CACHE.set(key, list);
  return list.length ? list : null;
}
