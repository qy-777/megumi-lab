# 给角色目标，让它自己选路

工坊的「雪线前的采样车」可直接试玩、旁观或改编。打开角色卡，点「在乎什么」或「多步规划」。选择多步规划，填向前看几步、在乎的结果与每单位权重。再给值得尝试的动作添加预计变化。多试一个较低价值的退路。打开「模块工程」选择该席、开局、步号，看实际选择与预期路线。这是从头全自动试跑，不包含你的手动选择。

**给 AI 的最小上下文**　用 examples/route/manifest.json 定位 parts/probe.json、map.json 和 actions.json。无需给每一段移动写规则。

- strategy 设为 plan，horizon 取 1 到 12，包括当前步。匹配的显式规则优先，含等待。已有 rules 会抢先执行时请先检查其条件。等待、仅回复阶段和没有行动资格的步骤也占用时间。当前只支持单步单行动。不要为了启用此选项改掉作品的行动额度。
- utility 评价本人的结果。例如 score 权重 1、energy 权重 1。goal、mission 与结局考核仍由作品独立声明。
- forecasts 表达作者对行动的估值。目标值的变化写在 changes。已知硬消耗由 SDK 处理。不要手填第二份账。准备工作也要配预测，可写空 changes。移动由策略自动计算路线，不另填正收益。一个方案不值得了，另一条预测可以成为退路。
- 和别人约见时，meetAt 填地点 ID，只代表自己的预计。必须到时当场合法才可开口。attempts 设 1 表示针对该行动与对象只实际尝试一次。它不区分拒绝、失约或未收到回信。若必须依据已收到的答复才行动，可以为退路预测添加 history，例如 [{"kind":"no","action":8,"source":2,"within":3}] 要求最近三步确实收到来自角色 2 的行动 8 否定答复。也可使用条件规则的 history，不要从缺信猜测对方意愿。
- 预估仅用于自己下一次决定。发出邀约的价值不会代替对方同意或物品到账。真实收支、可见消息与计划不同，下一拍再决策。不会预测他人的未来消息。复杂条件、过程、回应和交易只看当下合法性。非确定行动结束预估路径。最多检查 4096 条候选转移，达到上限会标注 transition_cap，不保证全局最优。

~~~powershell
$p = ".\runtime\python.exe"
& $p -B kit.py check examples/route
& $p -B kit.py debug examples/route --seat 0 --turn 1
& $p -B kit.py run examples/route --seed 0
~~~

先核对 selected、labels 和 decision.planning，后看 evidence 的 submitted、after、delivered 与 transfers。path 中后续项是预期，只有实际执行记录能证明到达与履行。诊断和试跑记录只交作者。历史工程保留原策略，打开某人再保存偏好不应替其他角色设置规划。

## 一次拒绝之后
用 examples/tide 的阿苇（r1）试演。parts/printer.json 只有估值，没有逐步规则。开局 0、1 都会先等待、装版、坐船，在第 5 步请求。开局 0 遇到谢绝后第 7 步印小报，开局 1 收到同意。仅把 parts/harbor.json 的票价 cost 从 2 改到 8，开局 0 会从第一步改接近单。当前仍付得起票价。history 需要本人收到相应内容，沉默不等于拒绝。
