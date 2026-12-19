# Lab 创作字段 · 2.0.0rc23

- 环境条件 environment:[{"id":1,"chance":60}]。直接行动 hiddenEnv:1 绑定真实结果，不能作菜单提示。done 检查本人已完成动作（例如递出卡片）；history 检查本人实际收到的内容（例如对方答应）。ack 只适用于本人可发起、带 hiddenEnv 或有效 hiddenBy 的即时 task，ref 是该行动的稳定 ID，value 是累计成功次数门槛，不能证明对方收到。请用 evidence 核对。规则 history:[{"kind":"no","action":3,"source":2,"within":6,"min":1}] 表示本席最近六步确实收到过拒绝，max:0 表示未见，不能断言未发生。放在 people[].rules[] 内，规则总量交由 SDK 工作量门禁。
- 世界可选 reveal:{"activity":[0,1],"messages":[{"from":0,"to":1,"action":3}]}。activity 终局授权公开这些席的活动名称，不含私有目标。messages 只揭晓列出的具体发送→接收→行动，反向另列。curtain 只揭晓地点。公开改编包本身包含完整剧本，不要写真实秘密。


具体类型、上下界、枚举、必填项以 project.schema.json 为准，引用和特殊限制再过 check。建议复制最近的样例对象后修改。省略无关扩展，不用 null。ID 在各自集合内唯一。规划策略参见 [PLANNING.md](PLANNING.md)，字段 strategy、horizon、utility、forecasts、meetAt 和 attempts。单文件根为 type=project、runtime=2.0.0rc23 和 world。模块没有这层包装。

## 开局和时间
- world.format 固定 megumi-lab-creator/2。title 标题、intro 公共开场、seat 试玩接管的角色 id、curtain 终局可揭晓路线的角色 id 列表。resource 和 unit 是主预算、进度的显示名。completionLayout=dense 仅用于旧档。
- rounds 是实际步数。每步各席同时提交，下一步才看到送达。slots 是每席计划容量，默认 1。cycle.name 给周期命名，phases 依次重复，每个 name 和 active 指定阶段名及能行动的角色 id，refill 选择每周期补满主预算。detection 是消息察觉百分数。
- places 为 id、name、可选 image。人物 start 为地点 id。默认 travel 是移动成本；声明 routes 后只有列出方向可走，每条 id/source/target/cost 和可选 duration（步，默认 1）、travelers（省略全员）。途中地点为 −1，无同地人。moveSpend 是移动追加消耗。不能由场景图片推断路线。
- people 常规最多 10 席。name 显示名，team 组名，opening 本席开场，energy 初始预算。goal 是进度达标线，0 不考核；mission 为指定行动 id 或 −1。chance 百分比抽取 normal 或 other 私人状态，motives 中 id/name/weight 定义私有动机和权重。reception 取 standard，identity 跳过末层解码，faithful 保留原符号；不保证送达。
- stock 的 supply 为硬消耗，goods 为可转移物品。start 和 target 都要写，用 r角色编号映射初值和物品考核量。即使 supply 没有持有目标也要写 "target":{}。spend、moveSpend 和 fees 的成本映射用 s物资编号。meters 为每席独立数值，id/name/start。relations 为有向记录，start 初值，events 按 action、kind、scope 和 delta 更新。不可用他人真实余额或动机做按钮条件。

## 行动与证据
- actions 上限按随包 counts 检查。owners 发起席位、targets 对象，空数组默认全体；ownersTeam/targetsTeam 选组。place 为地点或 −1，near 要求同地，directed 让直接行动指定对象。public 公开，私聊 trace 让旁观仅知往来。say、yes、no、hold、finish 是相应时刻文案，不触发物理事件。
- cost 为发起主预算，spend 额外消耗，fees 按回应种类列额外消耗。gain 成功进度，price 同意或接受主成本，reward 同意方收益。sizes 可选数量按份计。once 限本人完成一次。requires 要本人已完成行动或 −1；needs 为指定 person 已完成公开 action，sellerNeeds 专门限制报价方。deadline 截止步，0 不限；every 间隔步。changes 在 on 事件给 who 的 meter 加 delta。
- task 直接行动。hiddenBy 指定某角色私人状态影响成败，尝试仍花费。process 延时 duration 后复查 meter 是否至少 minimum，−1 免复查；failure 失败收益、cancel 可取消、cancelGain 取消收益。
- ask 请求，下一步对象可 yes/no 或不答；hold 配 holdSteps 给延迟确认窗口。follow 要发起人再 finish。答应不等于到账。deal 交易，offer.seller 出让 give 物品 amount 份，收 get 物品 price 份，get=−1 赠予，preferred 优先对象或 −1，acceptPlace 限接受地点。take 只是尝试，核对成交收据。pledge 明确授权，按 from/to、asset、amount、wait、reply、term、priority、claim 配置双方、数量、等待、答复窗口、期限、优先和索取；loan/agree/deny/withdraw/revoke/pay/claim 分开处理。
- checks 默认全满足，anyCheck 改任一；condition 可嵌套 all/any 数组或 not 子项。叶子 kind/ref/value。here、at、done 分别引用同地人、本人地点、已完成行动。meter、goods 至少 value；score、energy、since 为进度、预算、步号下限。inbox 用 ref 行动和 sender 发送人检查最近 value 步已收到。无证据不等于拒绝。

## 评价与行为
- 未填 strategy 时保留 mode（ask/task/wait）和 strict 兜底设置。rules 策略仅按规则行动；utility 策略按估值。utility 数组各项 kind、weight 表示进度、主预算、物资、个人数值或有向关系的权重，ref 指具体项，关系另需 peer。forecasts 对 kind/action 和可选 peer 给 changes 的 delta 假设。假设不写账、不能代替收据。estimates 是控制者可选脱机估值说明。
- 每条 rules 用 kind 选动作，action/peer 限行动和对象，move 用 place 选目的地。event/source 指证据行动和来源，−1 表示不限（仅允许的字段）。priority 大优先，同级按 weight 抽取。motive、phase 和 checks 可叠加。rank 按 relation 的 max/min 选对象，可配 at_least 和 below。when=always 永远尝试；ready/busy 看私人处境；low 看预算不超过 value；above/below/stock 按 stock 编号检查本人存量大于、小于、不超过 value。received/accepted/rejected/seen/sentYes 只看上一拍请求、同意、拒绝、行动消息或自己同意。done 看累计完成，here 看同地。
- image 本地图片数据，art 按姿态提供差分。cues 按本人可见 relation、op、value 触发 pose 与 line。endings 按 goal 或 meter/op/value 展示 title、text。演出与考核分离。导出包含作者私密定义，不能当成无剧透挑战。

规则 peer 是动作对象，source 是观察来源。move、idle、offer、cancel 和非定向 task 必须使用 peer=-1。action=-1 的 task 如指定对象，至少要有一项可向它发起的定向任务。动态费用、时刻与实际送达仍须试跑。

## 信道、规模和外部资源

- channels 整组在一卷内，source/target 用角色 id，最多一端用 −1 通配，不可重叠。detection 表示察觉百分比，disclosure 表示内容披露百分比。最多 64 行，每行最多 32 个 shifts。每个 from/to 引用不同的定向 task，必须有相同 owners、targets、public、trace 且没有 sizes。out、base、in 分别是表达、途中、解码替换百分数，次序执行。identity 跳过 in，faithful 跳过三层。不要对已跳过层配置替换。请求、同意、交易和授权不能作为替换目标。只见往来时不得补写内容。精确约束见 worldkit.spec.json 的 channels。
- 规模以 worldkit.spec.json 的 counts 与 extended 为准。Schema 通过后还需 check 与 run；注意全员通配、方向和库存会影响展开。大于 44 个行动自动分卷时集中到一卷。
- 路段 firstStep 和 lastStep 均为 1 起的出发步，含两端。在途不因之后封路而回退；同向分时分人可行，禁止同人窗口重叠。规划入口见 MAINTAIN.md。
- people[].key 为稳定字符串身份，给参与竞争的各方不同的永久标识，改名或换数字编号时保留。多人接受同份报价时，可设 offer.arbitration 为 lottery、preferred 为 −1、priorities 为 {"r4":1,"r5":1}（改成实际买方）。高优先先尝试，同级用稳定身份抽签。优先顺序不等于实际付款，核实各方 transfers 和 after.goods。

- 路径规划用 Tiled 或 routes、move 和当前地点检查；时序见「世界 → 安排周期与阶段」。参数估计在「导演试演 → 顺便帮我试参数」，默认关闭，同批开局和原值比较；自选目标，不擅改草稿。声明在专业编辑器，ZIP 的单卷修改在「模块工程」。检查通过不保证角色会选到动作。
- art 差分可用 base、present、ask、hold、yes、no、message。只在同地、已送达内容或本人可见的关系条件下展示，cues 依条件首个匹配；匿名接触不显示发送表情。背景绑定 places.image。工作时可在工坊选本地 PNG、JPEG、WebP，图片会内嵌。用 kit.py detach illustrated.zip ../text.zip --file ../art.zip 将原图独立保存，交给 AI 的只有 text.zip。改完用 kit.py attach ../edited.zip ../combined.zip --file ../art.zip。资源以 people/编号/姿态 或 places/编号/image 对应，保持编号不变，禁止覆盖已有图。仅处理可信作者图片，不做图形转码，分离前后都要满足模块容量。资源 ZIP 不单独导入工坊。

调试信号时先看发送席 submitted，再看接收席 delivered，二者分别独立取同一开局号和步号。只见接触的记录没有行动名。target 如有值是 SDK 给本席的已知对象。若 r1 第 2 步看到一项消息，他最早第 3 步才可据此选动作。不能用当前步另一席刚发出的内容决定本步动作。不应把字面肯定、收到答复、发起交易和资产到账混成同一个预期。


## 完整演出工程
浏览器「导出 → 下载完整工程」在 world 同级保存 presentation。直接交给另一个浏览器打开文件即可继续编辑。模块 ZIP、拆分、合并与调试只处理世界规则；做模块维护请保留原完整工程，完成后将新的 world 换回原文件，保留 presentation 不变，并重新检查引用。ID 要和改后的角色、动作一致。

- presentation.lines 是数组。例 [{"speaker":3,"action":8,"kind":"yes","texts":["我来。","换我来。"]}]。speaker、action 是稳定整数 ID。kind 可选 ask、yes、no、hold、finish、task、offer、take、pass。同组按本席过去收到的内容轮换；仅见接触不会显示。工坊的行动页可修改或单独载入 {"lines":[...]}。
- presentation.stage 可选主题 theme (light 或 ink)，places、people、items 以各自 ID 的十进制字符串作键。地点、物品、cover 值为 assets/ 内的图片键。人物值如 {"base":"assets/p.webp"}。images 把图片键映射到完整的 data:image/webp;base64,... 或 data:image/png;base64,...。credits 保存许可文字。禁止外部网络素材。整份工程最多 15 MiB。
- 终局关系图只用本人看到的内容和授权列表。活动只给动作名，路线另授权。图中只改一步时，本步其他人的动作保留，之后包含接管者在内全席按作品原策略重新决策，不能据此推断对方动机。公开分享同题链接不含个人路径。可编辑工程本身包含私人设定，只可放虚构资料。


配置的目标须全部满足；完全未配置时，目标检查返回 None。它与角色效用、代打方式分别配置。
周期阶段 cycle.phases 可选 replyOnly: true。回应阶段仍按 SDK 合法菜单逐席选择，不能把送达当作同意。手动选择后，仅当本席没有行动资格或 SDK 确认只能等待时，舞台才自动前进。两人同时递来的消息可能相互独立。对于普通请求，答复要用后续收到的内容核验，不要只看发出方动作。

对白文件可加 labels 如 {"yes":"答应","no":"婉拒"}，缺省只写答复。interrupt:true 可将获准的主动行动保留到回应阶段，仍须通过合法菜单。
