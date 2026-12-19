# 用多局检查自己的作品

工坊展开「多局验真」，选择角色、起始开局、连续局数、策略、关注事件和比较终值。网页每批最多 8 个开局、24 次试跑，换起始号继续或下载配置。自定义 JSON 完全替代上方配置。

## 离线复验

在本包根目录用 PowerShell 运行，输出目录须尚不存在。

    .\runtime\python.exe -I -B audit/worldkit_audit.py audit/world.json audit/checks.json --out ../evidence-first

使用自己的单文件工程替换 audit/world.json，用该工程下载的配置替换 audit/checks.json。模块工程先用 kit.py join 合并。字段和分叉详见 [工具协议](audit/README.md)。

## 随机条件

默认主种 17，逐局用开局号生成初始化、策略和信道的流参数。每条流未必变化。先看 summary.coordinates，再查 runs 和 branches 各行的 masterSeed 和 streams。

例如固定开局 0，只改变物理主种。将下列片段合入本作品的配置，保留正确的角色、策略和事件。

    {"seeds":{"start":0,"stop":16},"masterSeed":"seed","streamSeed":0}

物理主种也可能改变其他随机事件。核对发送方、对象、动作、时刻、同一步的事件次序，分母只计真实发出且可比较的事件。未发出、没有察觉、只见往来、取得内容要分别统计。配置百分比不能直接当成实测频率。只有坐标与游戏开局一致时才可在工坊直接从本席重看。其他坐标请保持配置，离线复验。失败行不用于命中比较。

## 读结果

- 先看 summary.json 的 requested、passed、failed，再按策略检查各席有行动、仅等待与未轮到的局数。未配置效用不能当作零。命中率分母为有效局，样本不能证明所有开局都成立。
- events 中 sender + action 匹配发出的事件，可能包含答复。可进一步指定 kind。关心实际读到什么时用 receiver、status 为 content、receivedAction 和 receivedKind。只见往来不说明得知内容，发起、答应也不等于成交。
- 同一终值可以走不同路径。用 runs.jsonl 的 witness 定位 witnesses 里的记录。网页可从指定席位重看。用 branches.jsonl 检查实际改选。指定非法动作的失败行须保留。
- 报告和重放只交授权作者。网页下载含摘要、试跑与分叉记录，不含完整见证。请勿附在挑战链接里。浏览器加载完整工程，无法对持有文件的人提供保密隔离。
