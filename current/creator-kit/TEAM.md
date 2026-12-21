# 让两个人或两个 AI 接力改稿

从 Audit1 迁移时保留原件、开局号和预期。新版使用 2.0.0。rc22 和 rc23 的纯数据工程导入后会重新校验，旧战报不能作为新版轨迹。新版多局验真会单列失败分叉，旧报告请用同一配置重跑。仅保留成功局的证据，失败局计入失败数。

在解压目录用 PowerShell。先把改动写成一句能观察的预期，例如“转达未送到时仍能看到制度前置，不能说当事人已读”。一个人负责改动，一个人先写验证条件。

~~~powershell
$p = ".\runtime\python.exe"
& $p kit.py index examples/court
& $p kit.py impact examples/court --ref actions:1
& $p kit.py check examples/court
& $p kit.py expect examples/court --file examples/court.expect.json
& $p kit.py replace examples/court ../revision.zip --module parts/channels.json --file examples/lost.json
& $p kit.py expect ../revision.zip --file examples/lost.expect.json
& $p kit.py evidence ../revision.zip --seat 3 --turn 4 --seed 0
~~~

1. 保存起点 ZIP 的 SHA256（Get-FileHash）。分工到文件，给接手者清单、相关分卷与必要的目标描述。impact 不能穷尽所有引用，改编号之前按 MAINTAIN.md 补查映射。不要凭姓名猜编号。
2. 每次 replace 的输入都用上一份已通过的版本。两人改了同一卷就先对照基线合并，再检查。相同输出路径会被拒绝。不要把说明、报告或测试文件塞进工程目录。
3. check 查装配与合法性。定位错误时先看来源字段，再检查依赖引用。示例刻意改变了送达，旧预期应出现差异。逐条解释差异，保留仍应成立的旧断言。多局验真见 AUDIT.md。
4. 分清 evidence 的 submitted（本人本拍提交）、delivered（本拍结束收到）、evidence（决策前已知）。按 senderId、target、actionId、kind 和拍次核对答复给谁。无 target 时不能据此声称发给本人。成交看 transfers 的 settled 与余额。未见答复不能推断拒绝。ack 是本人特定即时行动的成功次数，适用条件见 FIELDS.md。
5. 工坊打开新 ZIP，试玩并再次导出、重开，再跑同一 expect。模块 ZIP 与命令行处理世界分卷，外层 presentation 台词和舞台请另存工坊完整工程。不要把发布站内部的展示文件当项目。分享前区分作者工程和玩家链接。
6. 交接只需版本、输入摘要、修改卷、命令、种子、席位、拍次、预期与实见、首个差异和未验证项。回报问题请先删去密钥、真人信息、原始私信和未授权重放。
