# MEGUMI Creator Kit · 2.0.0rc23

首次协作先看 [多人改稿与反馈](TEAM.md)。先看下面 5 行。只读相关模块，查可用能力先看 capabilities.json，查字段再看 FIELDS.md 和 worldkit.spec.json。工程是纯数据，禁止引入脚本。Windows x64 在包根目录运行。保持原件不变，在包外独立目录写入。

~~~powershell
$p = ".\runtime\python.exe"
& $p kit.py index examples/court
& $p kit.py evidence examples/court --seat 3 --turn 4 --seed 0
& $p kit.py expect examples/court --file examples/court.expect.json
& $p kit.py expect examples/signal --file examples/signal.expect.json
~~~

## 让角色自行规划

直接打开 examples/route 或在工坊选择「雪线前的采样车」。选择目标、行动预估和退路见 [多步规划](PLANNING.md)。

## 抽样前先确定变的是哪一项

游戏开局变化时物理主种仍为 17。不要把 56 个开局当成 56 次独立察觉试验。要观察察觉差异，使用「只换物理主种」，核对每局实际发出、只见接触与内容送达。详见 [多局验真](AUDIT.md)。

## 多人演出与结果核验
- 新字段见 FIELDS.md 开头。运行 explore 查看 seats 的每席 initial、changes、final，含 goods、supply；这些只给作者。关键结果仍需 evidence 和 expect。
- 与 world.zip 并列放可选 dialogue.json，格式 {"lines":[{"speaker":3,"action":8,"kind":"yes","texts":["我来。","换我来。"]}]}。speaker 是观察到的发送者，action 是收到的行动 ID，kind 选 ask/yes/no/hold/finish/task/offer/take/pass，每组唯一，最多 32 句、每句 250 字。按此人此类消息在本席此前出现的次数轮换，没收到内容就没有对白。勿代替收据。套件源码不需要改。
- 可选 stage.json 和 assets/ 只供演出，不写入物理声明。格式 {"theme":"ink","cover":"assets/cover.webp","people":{"3":{"base":"assets/p.png","yes":"assets/smile.png"}},"places":{"0":"assets/bg.webp"},"items":{"2":"assets/key.png"}}。theme 可选 light 或 ink，编号为作者稳定 ID。
## 局部维护与实测

在套件目录执行。只读下面相关一节，具体边界见 MAINTAIN.md。回归文件应另存在工程目录之外。

~~~powershell
& $p kit.py schemas .
& $p kit.py impact examples/signal --ref people:1
& $p kit.py explore examples/signal --seat 0 --count 2 --file examples/goals.json
& $p kit.py map examples/minimal.json ../dock.world.json --tiled examples/ferry.tmj
& $p kit.py plan ../dock.world.json ../trial.plan.json --from-step 3 --file examples/goals.json --option 1
~~~

- index 每行给出稳定编号、显示名和模块路径。改一个对象时复制该卷，在外部编辑，再用 & $p kit.py replace examples/court ../revised.zip --module parts/people/1.json --file ../minister.json。整卷替换后校验所有引用；若原件已有坏引用，可直接用正确替换卷修复。跨卷改编号需在目录副本里同时修改。单文件 index 的卷名是规范化结果。
- evidence 是单席自动局一步的紧凑记录。before 决策前，submitted 提交（ref 为动作 id，移动为目的地），delivered 同步送达，after 结算后，transfers 按稳定编号核对本步交易，receipts 仅保留 SDK 原始收据，payments 本席可见履约记录。交换编号和收据 step 为 SDK 原值，从零起；命令步号和 delivered.step 从 1 起。rules 每次选取列出未中原因，完整观测另用 debug。
- expect 输入 1 至 64 个 {seat,turn,seed,expect}，expect 只写要核对的字段（before、after、submitted、delivered、transfers、receipts、payments、relationEvents、rules、active），每个字段按 JSON 精确相等，包括顺序。先写业务预期，失败后查 evidence 和 debug，不能把测量复制成独立预测。更新作品后重跑两组样例。exit 1 表示失败。每个种子另做终局重放。仅适用于全自动策略，不能解释真人前缀。
- examples/signal 为恋综相遇，检查两人同时私下发问时第三人只收到自己的消息。examples/court 为架空廷议，检查下令、转达、承诺、成交、公开回报分开。更多限制见 FIELDS.md。

## 收据验真无需猜内部编号

写预期时首选 transfers。比如行动 id 为 21，卖方 id 为 1，买方 id 为 3，第 3 步成交，写 {"seat":3,"turn":3,"seed":0,"expect":{"transfers":[{"actionId":21,"seller":1,"buyer":3,"turn":3,"settled":true}]}}。编号均为工程中的整数 id，turn 从 1 起。seller 为物品持有人，buyer 为接受方。未成交只表示此笔没有结算，不代表对方拒绝；没有收据也不能证明别人的交易结果。要确认到账还应查 after.goods。原始 receipts.exchange 用动作数组位置，不可把动作 id 拼进去；两套字段顺序对应，原始 step 从 0 起。可运行 examples/court.expect.json 看实际样例。

## 只看到特定内容时演出

见 [CUES.md](CUES.md)。对照完整内容、只见接触、内容变成别的消息和资源拆合。

## 本地工坊与小范围修改

在解压目录运行 & $p -B -m http.server 1931 --bind 127.0.0.1 --directory workshop，然后打开 http://127.0.0.1:1931/preview/create/ 。只提供工坊静态文件，不要把私人工作目录当服务器目录。按 Ctrl+C 关闭。浏览器不用外网。AI 只读本指南、相关字段和示例，无需阅读 runtime、workshop 和程序文件。游戏脚本使用 JSON。

在工坊导入工程 ZIP，展开「模块工程 → 让 AI 只改一个文件」。读取指定卷、贴回 JSON 并检查。调试器只显示所选席位自己的记录。单文件可先导出为 ZIP 再分卷编辑。不要给 AI 发原图或完整私有档案；有图先用 detach，详见 FIELDS.md。

## 只改一条边，验证收到、转述、执行

~~~powershell
& $p kit.py replace examples/court ../lost.zip --module parts/channels.json --file examples/lost.json
& $p kit.py expect ../lost.zip --file examples/lost.expect.json
& $p kit.py expect examples/relay --file examples/relay.expect.json
& $p kit.py replace examples/relay ../clean.zip --module parts/edge.json --file examples/clean.json
& $p kit.py expect ../clean.zip --file examples/clean.expect.json
~~~

内阁发出、户部听见、户部发起交割、边镇持有是四件事。needs 与 sellerNeeds 仅表示公开完成，不代表本席收到。inbox 是尝试资格，seen 是行为条件，goods 是本席实有。廷议对照中即使户部没有听见，公开前置仍然成立；自动策略没有收到就不发放，人类接管者有权另选。relay 两版均提交 10，只有收到的符号不同；收到「申请通过」不等于授权。详见 FIELDS.md 中信道和限制。

## 从空白或最小模板开始

把本目录交给写剧本的 AI。请只修改独立工作目录里的数据。交付时给出工程 ZIP、单文件、检查结果、一个预期和一个反例。不要把角色私密工程、诊断输出发给玩家。此包面向本机 Windows，附独立 Python 环境，不联网，无需开发仓库。命令从本目录用 PowerShell 执行。若重复执行请改输出名，工具不覆盖。

~~~powershell
$p = ".\runtime\python.exe"
$work = "../blind-work"
New-Item -ItemType Directory -Force $work | Out-Null
& $p kit.py check examples/minimal.json
& $p kit.py split examples/studio "$work/story"
& $p kit.py debug "$work/story" --seat 1 --turn 2 --seed 0
& $p kit.py run "$work/story" --seed 0
~~~

1. 先读 [字段语义](FIELDS.md)，看 examples/minimal.json 两人预约和 examples/studio 三席并发。按编号引用，不靠名字或数组位置。要扩写一人，直接改 story/parts/cast/desk.json。比如把第二条 priority 从 3 提到 9，第二步应由同意老郑变为同意小麦。再跑 debug 与 run 比较。保留其他文件。
2. 形状按 [单文件 Schema](project.schema.json)（Draft 2020-12）。分卷看 manifest.schema.json 和 module.schema.json，模块放 world 的片段，不包 world。worldkit.spec.json 是当前 SDK 的结构与引用索引。版本和摘要见 versions.json。用 UTF-8 无 BOM、标准 JSON、整数和布尔类型，禁注释、同名键和代码。工坊要求补全展示字段，不能只填底层最少字段。
3. 每次先 check。修首个错误指向的文件与文件内路径，再检查。people.0 指该文件的第一项，不是角色编号。改显示名保留 id。若改 id 或删除，查 references、refByKind 和 r编号/s编号键并同步修改所有文件，工具不会重写引用。修复后必须试跑，校验通过不保证剧情可达。
4. debug 是全自动试跑，不含玩家操作。同种子也可能走不同分支。--seat 是角色数字 id，--turn 从 1 起，SDK 内部 turn、rule、事件时间和数组索引从 0 起。evidence 把决策前 observations 翻译为来源、消息种类和行动名称。selected 为实际提交，take 只代表尝试。请看 receipts 的 settled 与 beforeGoods / afterGoods 核对本席成交和实有量，收据为空不能推断他人结果，decision.passes 逐次列组合选择，legal 是该次可行菜单。selected 命中，condition_missed 查 failed 及规则条件，lower_priority 看 winner，weighted_out 表示同级未抽到，rank_filtered 是对象被筛掉，no_legal_candidate 查时窗、地点、费用或对象。不是所有失败都能细分到一个子条件。第 2 步值班员有两个请求，优先级 8 胜 3，忙碌条件未中。第 3 步无法补答已过期的首次请求。重复发问可能产生新窗口。run 验终局和物理重放，指纹不证明作者意图。
5. 从同一工作目录输出，换一种格式重开。ZIP 直接用工坊「打开文件」导入，在编辑器顶部「模块工程 · 世界调试器」查看并下载。普通下载单文件会丢原切分。原分卷按稳定 id 更新，新行追加到最后一个同类卷，不能保序时请明确重新分卷。保留原分卷不保证压缩字节、改动卷排版不变。

~~~powershell
& $p kit.py check "$work/story"
& $p kit.py join "$work/story" "$work/story.json"
& $p kit.py zip "$work/story" "$work/story.zip"
& $p kit.py check "$work/story.zip"
& $p kit.py map examples/minimal.json "$work/island.json" --tiled examples/ferry.tmj
~~~

模块目录仅放 manifest.json 和清单内 parts/ 下的 .json。按 modules 顺序追加 people、places、actions、stock、meters、relations、routes，其他世界字段只定义一次。最多 64 个模块、共 4 MiB，路径用英文数字、下划线、短横线与 /。ZIP 根目录直接放清单，禁止嵌套压缩、外部链接、加密。不要把导出放进源工程。

## 可选地理工具

在 [Tiled JSON 地图](https://doc.mapeditor.org/en/stable/reference/json-map-format/) 打开 examples/ferry.tmj。顶层 MEGUMI 对象层里 Place 的名即地点名，placeId 为整数。Route 的 source/target 必须是 [object 属性引用](https://doc.mapeditor.org/en/stable/manual/custom-properties/)，cost 和 duration 为整数，firstStep / lastStep 为可选整数出发步（含两端，1 至总步数），travelers 可选字符串如 0,2。路段编号用 Tiled 对象 ID。导入替换全部地点和路段，同编号保留已有背景。只读对象层，不解释瓦片、坐标、碰撞、外部模板，不自动寻路。仅用 rules 策略时，无任务的中转站可明确写 move 规则，place 填下一站。plan 策略会在规划范围内自行考虑路线与等待，无需逐段写 move，详见 PLANNING.md。地图不会自动改变角色或生成行动。

多局验真与同题分叉见 [AUDIT.md](AUDIT.md)。
