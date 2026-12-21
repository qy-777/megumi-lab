# 现行 Lab 的构建与验证

current/create 是网页和下载包共用的工坊及播放器。current/creator-kit 提供离线作者入口、规范与模块样例。worlds.html 提供首页。已发布作品保存在 create/demos，SHA-256 按文件原始字节校验，不通过重存 JSON 来升级版本。单独维护历史代码的目的仅是复现旧链接，禁止将旧压缩包当作现行源码。

## 从干净克隆开始

在仓库根运行，需 CPython 3.13 x64、Node 22、Chrome。以下是 Linux 命令，Windows 用 Scripts 下的 python.exe 代替 bin/python。两个 Python 环境分开，避免历史 SDK 污染现行构建。推荐直接核对 [.github/workflows/pages.yml](../.github/workflows/pages.yml)。

~~~sh
python -m venv .venv
.venv/bin/python -I bootstrap.py
.venv/bin/python -m pip install --no-deps --require-hashes -r requirements-sdk.txt
.venv/bin/python -m pip install -r requirements.txt
npm ci
.venv/bin/python -m pytest -q
.venv/bin/python -m lab.build
.venv/bin/python -m lab.vendor
.venv/bin/python smoke.py
.venv/bin/python -m lab.showcase

python -m venv build/current-env
build/current-env/bin/python -I current/fetch.py
build/current-env/bin/python -m pip install --only-binary=:all: --require-hashes -r current/requirements.txt
build/current-env/bin/python -m pip install --no-deps vendor/current/2.0.0/*.whl
build/current-env/bin/python -m pip check
build/current-env/bin/python -B current/build.py --offline --zip
build/current-env/bin/python -B current/tests/protocol.py build/Creator-Kit
build/current-env/bin/python -B current/tests/check.py
python -m http.server 1943 --bind 127.0.0.1 --directory dist
~~~

访问 http://127.0.0.1:1943/ 。历史 smoke 必须在替换根页之前运行。仅复查合成后保留的历史页，可对已启动的服务运行 node check.cjs http://127.0.0.1:1943/legacy.html 。带参数的 current/tests/check.py path/to/story.zip 可在临时目录内验收私有模块包，禁止提交输入、历史或日志。

- fetch.py --offline 只复查 vendor/current 本地缓存，默认通过公开地址下载并校验。构建 --offline 约束该缓存。--zip 仍通过 pip 下载锁哈希的 Windows 依赖，可预先准备本地 wheelhouse 并设置 PIP_NO_INDEX 与 PIP_FIND_LINKS。
- 当前构建只从原站构建产物复用锁定的 Pyodide 资源与历史入口。SDK 来自公开 wheel 和 browser-sdk.zip。CI 的 Windows x64 工具包位于 build/Creator-Kit.zip。它不依赖构建机或外部仓库。重复构建请用干净目录，避免覆盖既有产物。
- 发布前独立核对 lock.json、Schema、发布包与兼容测试。仅上传 CI 通过的 dist/ 和明确授权的创作包。站点工作流不自动发布新 Release。旧链接按锁定项目、原席位和开局号载入，新版 SDK 会提示重算，不能用原战报替代。旧套件保留独立下载以便复查。
- 新代码只调用公开 megumi 与 megumi.worldkit 接口。状态、执行、预算、随机、条件、策略、路线、验真由 SDK 和官方作者工具负责。Lab 处理作者文件、交互、观测呈现和测试。权限以获准视角为限。静态工程与客户端源码可被本机持有者查看，不应放入秘密或未授权数据。

## 按玩家所见接续场景

`current/harbor/` 是带肖像的独立预览示例。工坊工程可在 `presentation.stage` 中配 `layout: "portraits"` 和 `rules` 数组。站点构建将独立的 `scenes.json` 合并为同一组规则。人物、地点和行动用工程中的数字 ID。图片仍走内嵌素材，舞台没有独立的发信、移动或结算权限。

- `event` 可选 ask、yes、no、task、arrive、leave，依本席实际提交、收到的正文或同地名单变化匹配。可按 speaker、target、action、whenText 进一步限定。只见联络的事件不能触发正文。
- `delay` 从 0 开始，按后续主动决策次数计。开启 `together` 后，从事件之后到现在每一帧都要同地。texts 按出现次数轮换，换行保留。本人收到新回应时优先读回应。
- `replies` 中每项有 label、text 和 use。数字 use 只能映射当前可选、同一对象的 ask 或 task，或无对象的当地 task。前往地点用形如 `move:1` 的字符串。多条规则争用同一个行动时，以后定义的为先。text 只描述玩家选择，不预写他人答复。玩家另可沉默，沉默不会发出接话。
- suggest 提前显示可选项，hide 在本轮舞台隐藏，onceTogether 在同地相处期间过滤已问过的同一话题。这些显示规则不改变物理合法集。切换席位、回退、分叉时各自依据当前可见前缀。画面措辞保存在本次会话，物理回放只记录 SDK 行动。
- 在站点根地址后运行 `node current/tests/harbor.cjs http://127.0.0.1:1943/` 验证两条真实接话、沉默对照、人物切换、移动、日夜与终局重开。

## 比较新旧作品与策略

旧版入口为 /night/harbor1/，旧分享仍用 demo=harbor。新版入口为 /night/harbor/，分享使用 demo=harbor2。两者使用同一个播放器，各自校验内容摘要。在「换人、重来、托管与记录」里从同一开局换人，或在本席已做选择之后交还给原策略。观演时可从当前步接管。

完成上面的构建后，在现行环境执行 `python -I current/tests/pairs.py --full`。预先固定 0 至 23 和 1944426896，比较原版、新版与全员一步规划的独立整局非等待行动数，再在新版原局的每个真实决策点做[同信息对照](creator-kit/PLANNING.md)。统计行动差异，不把路径长短或预测值差异算成改选。新版中计量表代表早餐约定，换权只检查这些约定相对得分的价值。非定向任务预估置零另测个人作品和体验的影响。两种开场都检查接话与沉默，缺少行动和没有回执分别列出。完整测试含五席交还、重放、私信与改约权限；常规门禁只取固定回归局。
