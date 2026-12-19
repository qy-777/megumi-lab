# 小步修改和验真

从 START_HERE.md 复制命令。除非另说，编号是作者写入的整数 id，步骤从 1 开始。所有诊断仅供作者，勿把包含其他角色选择、未发生的候选和私人设定的材料当玩家分享包。

## 先找引用
- kit.py schemas . 输出本机 VS Code json.schemas 设置。把输出合并到用户设置，打开以 manifest.json 为根的文件夹，不要在工程内保存 .vscode。换电脑后重新生成。模块校验不能替代装配后 check。
- kit.py impact examples/signal --ref people:1 输出声明和常用显式引用的原卷与字段。支持 places/actions/stock/relations/meters。即使某些引用已失效，模块能装配时仍可查。它只做结构检索，不承诺穷尽。单文件先转规范分卷，无法还原以前的拆分。
- 只改名字保留 id 和 key。改 id 时在工程副本内一次更改所有引用，含 r编号 字典、库存、优先级、阶段、旅行名单、收件条件、关系、演出、结局、授权名单。另查队伍、全员通配、物资消耗映射、媒体包、台词和外部预期。稳定身份 key 不变。用英文字母开头，后接字母、数字或下划线，总长 1–32。优先级为 0–9999。删除前用相同检查；删空 owners/targets 会扩大范围。
- 同一行动的非空 checks 与 condition 互斥，分组时先把原来的全部或任一语义合入，再移除 checks。check 报错看第一条原卷和字段，再跑 expect。模块只修一处可用 replace，跨卷同时编辑请先改副本再 check。旧预期用原种子跑，不因改稿自动写回；终局指纹变化不一定是错误。例子见 examples/court.expect.json，只选对你重要的席位、步号和字段。
- 可视工坊的「模块工程 · 世界调试器」保留导入卷，支持从执行痕迹回到规则。调试重开自动局，不能解释已经手动改变的历史。

## 查错过、竞争和退路
- explore 从 --seed 起连续 --count 1–32 局，逐局重放校验。seats.r编号.initial / changes / final 给出每个人的初态、按步记录的变化键和终态。goods 是持有物品，supply 是消耗性余量，不计作转给别人。仅限作者核对，禁止把全表打包给玩家。--seat 只筛步骤，simultaneous 仍为作者跨席汇总，potentialOrder 取自 SDK arbitration_for，列出潜在顺序；buyerSettled 为同一步同一交易多名接受方各自的结算回执。未成交不证明拒绝，也不证明余额不足。用 evidence --seat N --seed S --turn T 查本人 before、submitted、delivered、transfers、after，用 debug 查看规则失败项和更高优先规则。抽样未见不等于永远不可能。
- --file examples/goals.json 是 1–8 个独立目标，每项 place 为地点，earliest 和 latest 可省略，窗口指决策步开始时，闭区间。可选 action 为该地点唯一可选的直接行动 id。explore 配合 --seat 时，observed 是自动局处于该地或当时在该地提交该行动的步号，within 是窗口内子集。没指定行动时即使本步不能行动也记录在场。
- plan 从 --from-step（默认 1）接手同种子真实全自动前缀；若在途中则延至到达。SDK plan_route 负责路网、活跃阶段、能量与等待。第 T 步移动，耗时 1 时最早在 T+1 决策。路线 firstStep/lastStep 限制出发步而非到达步。省略 travelers 为全员，单方向同人时段不可重叠。当前需显式 routes，不支持额外移动物资时会报错。不要把接口限制当作无路。
- 每个备选从同一前缀独立试走。candidate 为规划结果（arrival 最早抵达、present 窗口内在场，等待会执行到 present），observed 为 SDK 实跑，location=-1 为在途。没有行动时停在到达的决策前，有行动时只试当步唯一匹配项，不搜索其他组合、其他到达时间或隐藏事实。看见受阻可调整 earliest 或改选第二条。仅证明本条方案走通与否。计划不改变角色的自动策略。
- plan 的可选输出参数写入 --option N（默认 1）走通的计划。打开原作品编辑界面，在「模块工程 · 世界调试器」导入计划。工坊从头重跑并停在下一步，可继续手动接手。只绑定同版、标题和席位，改稿后需重新生成，不能用来认证历史。示例先导入 dock.world.json，导入 trial.plan.json。将 --option 设为 2 并换输出名可试另一条。

## 演出
按 CUES.md 改条件和图片。文案不能证明他人意图；用接收者的 delivered 与 relationEvents 核对。没有消息内容时不以旁观接触补全剧情。


在工坊中打开「模块工程 · 世界调试器 → 出发时段与通行者」改已有道路，点检查并应用。全选不改原有显式全员清单，原来省略 travelers 则未来新增角色也能通行。角色页或交易页可补齐空白身份，保存后勿重新生成。交易页「同时接受时」可选同级抽签并设置每人优先级，或指定一人优先。用 explore 查看潜在顺序和实际回执，未主动接受的人不会成交。
