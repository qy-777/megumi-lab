# 只在亲耳听到时演出

最小工程 examples/cue。开局接管 1 号接收站，点「等一步」。中继台按策略发送 10 号消息。演出依赖接收站自己看见的内容，不读取发送者原意。

1. 在 parts/main.json 的 relations 建一项初值 0 的记录。events 只列 {"action":10,"kind":"task","scope":"direct","delta":1}。10 是行动 id，direct 要求收件人是实际对象。只看到往来不会加值。seen 还接受本人看到的公开内容。
2. 在 parts/cast.json 的发送者 people[0] 上写 cues [{"relation":0,"op":"gte","value":1,"pose":"yes","line":"你记得那条「设备就绪」。"}]。条件由观察者对该发送者的有向记录判断。只在同地舞台显示。图片放在发送者的 art.yes。例中是 1 像素验证图，可在角色页换透明 PNG。同一人物若多条命中，先写的优先。
3. 用 evidence 检查接收席 delivered 和 relationEvents。只见接触没有行动编号。看到别的内容也不能触发本条。relationEvents 的 turn 按 SDK 从 0 起。这里是累计记忆，一旦曾见内容，再同地仍可触发；本例没有表示“只显示一拍”或“下一次接触抹掉记忆”。没有用文案更改物理或策略。

从包根目录运行。文件写到上一级未占用路径。

~~~powershell
$p = ".\runtime\python.exe"
& $p kit.py expect examples/cue --file examples/cue.expect.json
& $p kit.py replace examples/cue ../contact.zip --module parts/edge.json --file examples/contact.json
& $p kit.py expect ../contact.zip --file examples/contact.expect.json
& $p kit.py replace examples/cue ../shift.zip --module parts/edge.json --file examples/relay/parts/edge.json
& $p kit.py expect ../shift.zip --file examples/shift.expect.json
& $p kit.py detach examples/cue ../text.zip --file ../art.zip
& $p kit.py attach ../text.zip ../restored.zip --file ../art.zip
& $p kit.py run examples/cue --seed 0
& $p kit.py run ../text.zip --seed 0
& $p kit.py run ../restored.zip --seed 0
~~~

三次 run 应为同一物理指纹。将 contact.zip、shift.zip 分别在本地工坊打开，点试玩，再等一步，前者只能看到往来，后者收到「设备检修」。两者都不应出现就绪短句或对应立绘。expect 验证收件和关系记录；演出是否实际显示要在工坊核对。


## 跨步演出
在 examples/cue 副本中把 parts/cast.json 内已有提示加上 "place":0、"event":10、"trigger":"once"。同地、本人记忆达标、刚收到该对象关于行动 10 的明确消息时才显示。event 指整项行动，包含其答复；若需限定消息类型，用 relation.events.kind 控制记忆来源。省略 place 或 event 或填 −1 时不加对应限制。匿名接触不能满足 event；仅凭历史记忆设置的短句不需要本步消息。

trigger 省略或 always 表示持续显示；enter 仅在条件由假转真时有资格；once 首次选中后让位。每个同地对象按数组顺序选一条，同时影响文字和 pose。回退时重算该观察者当时的历史前缀。检查接收站第 1 步口信、后一步及回退第 1 步；换 contact.json 或换位检查不亮。工坊角色页「按关系换立绘与短句」可改。以上只影响呈现，不能作付款或获知隐藏事实的依据。
