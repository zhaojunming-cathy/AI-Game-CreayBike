# 复验步骤

项目以游戏根目录为工作目录。启动和构建见 [README](../README.md)。下列命令用于复验，不参与玩家运行。Playwright 优先使用 macOS 的已安装 Google Chrome，其他环境可用 Playwright 的 Chromium，或用 `CHROMIUM_BIN` 指定可执行文件。需要启用真实 GPU，否则输出只能代表软件渲染器。画面与声音导出需在 PATH 提供含 libx264、AAC 的 FFmpeg 和 ffprobe。

## 1. 游戏和测试浏览器

```sh
npm ci
npm test
npm run build
npx playwright install chromium webkit firefox
npm run preview
```

在另一个终端执行 `npm run dev`。预览版使用 4174，系统集成测试默认访问这里。美术检查页由开发版 5173 提供。第三个终端执行下方测试。端口、CPU 资源、浏览器版本、刷新率和其他图形任务会影响数据。两轮基准测试之间让浏览器完整退出，不要同时运行录制或其他显卡负载。

## 2. 逻辑与空间

`npm test` 中的 [连续复位检查](../tests/consistency.test.mjs)会在每道旗门后依次转出悬崖，暂停并恢复，验证完赛时的通过数、罚时和事件顺序。另将时长相同的输入按 1 至 27 个物理步分组，与逐步更新对照。

```sh
node scripts/first-jump.mjs
node scripts/simulate.mjs > qa/perf/simulate.txt
node scripts/steering-sensitivity.mjs
node scripts/visibility.mjs visibility
node scripts/clearance.mjs > qa/perf/clearance.txt
node scripts/riderCheck.mjs
node scripts/ocean-audit.mjs > qa/art/ocean-audit.txt
node qa/art/canopy-audit.mjs > qa/art/canopy-audit.txt
node scripts/cockpit-shots.mjs
node scripts/cockpit-cycle.mjs
node scripts/cockpit-motion.mjs posture62
AUDIO_SOAK=1 node qa/art/audio-check.mjs
```

`first-jump` 在正方形视口按模拟时钟记录首跳。`simulate` 输出完全松手、持续踩踏两种走线。`visibility` 做中心投影和地表视线抽样。`clearance` 用岩面三角形和树冠边界筛查骑行走廊。另有[近景](../qa/art/cockpit-notes.md)、[海岸](ocean-credits.md)、[林冠](canopy.md)和[天空](sky-credits.md)的局部测试。

## 3. 桌面、触控、恢复和完赛

```sh
node scripts/framing.mjs
node scripts/phone-check.mjs
node scripts/restarts.mjs
node scripts/inputs.mjs
node scripts/layout.mjs layouts
node scripts/check-offline.mjs
DEV_SITE=http://127.0.0.1:5173/ node scripts/entries.mjs
node scripts/context.mjs
node scripts/fallback.mjs
node scripts/emergency.mjs brake
node scripts/player-shadow.mjs
node scripts/platforms.mjs platforms
node scripts/playthrough.mjs play 1600 960
node scripts/pointer-runs.mjs
node scripts/personal-best.mjs
node scripts/distance-run.mjs
node scripts/portable-engines.mjs webkit firefox
node scripts/ride-guide.mjs
```

若需验证普通 HTTP 服务，可临时另开 `python3 -m http.server 4173 --bind 127.0.0.1`，再为 `entries.mjs` 同时传入 `RAW_SITE=http://127.0.0.1:4173/`。已有服务占用端口时请换一个未使用的端口。

`?square` 可令正式版和测试页都按 1∶1 画幅打开。`framing.mjs` 在三个视口分别截取五张静帧，截取相同的中心区域比较实际合成输出，随后用 Chrome 与 WebKit 的触屏模拟测试离线版切换画幅、旋转和继续。脚本会等起点遮罩的过渡消失后才捕获首帧。

`?qa` 只在测试页开放运行状态、渲染器、单步接口并关闭最佳成绩写入。`?qa&manual` 将画面时钟交给采样脚本。`?q=high` 可换成 `medium`、`low` 或 `auto`，覆盖单次画质。默认游玩不带这些参数。

`playthrough.mjs` 观察车辆状态，根据 `tests/driver.mjs` 计算方向并通过 Playwright 真实发键。它只按 W、A、D，不修改车速、坐标、碰撞和成绩。录得的墙钟时间和发键次数允许有小幅波动。`pointer-runs.mjs` 以同一目标路线计算横向位移，分别通过 Chrome 的双指触控事件与鼠标中键加左键拖动完成全程。`personal-best.mjs` 使用禁网的新浏览器配置文件，直接打开本地单文件，不带测试参数，验证储存、重载和再次过门的差值。`distance-run.mjs` 以同样的禁网配置，只看界面里程，按固定清单发键。`ride-guide.mjs` 使用这次结果和 `steering-sensitivity.mjs` 生成的模拟数据绘制走线图。测试会更新本项目的验证文件，不使用日常浏览器配置。

`portable-engines.mjs` 依次在 Playwright 提供的独立 WebKit 和 Firefox 中断网打开 `deliverables/Cloudbreak.html`。只根据屏幕的里程读数按 13 次方向键，全程踩踏。每种引擎在 `qa/shots/` 生成起点、骑行、结算、再次过门四张图，在 `qa/perf/` 写入完整帧间隔、操作和成绩。可在命令末尾只写一个引擎名。重载页面后还会重新出发，核对第一门分段差，暂停并回到起点。两张交付时的骑行截图另存于 `qa/history/`，测试不会覆盖这两张存档。

`fallback.mjs` 隐藏浮点颜色缓冲扩展、模拟双核设备、降低帧回调频率并单次阻止 WebGL 2 初始化，分别检查低动态范围反射、自动分辨率和加载失败后的重试。最后一个用例会故意触发两条创建图形设备失败的日志，重新加载成功后检查无额外错误。可用这个测试定位回退分支的问题，但它不模拟实际 GPU 性能。

### 首次输入与声音

```sh
node scripts/audio-latency.mjs cold control,control-tap,control,control-tap,control,control-tap
node scripts/activation.mjs activation
node scripts/audio-prep.mjs audio-prep
```

三项默认都在禁网环境打开单文件，读取正式页面的实际控件。第一项每次换新的 Chrome 进程和配置，记录从捕获到 W 的 keydown 或出发按钮的 click 到下两次浏览器动画回调、音频上下文构建及 resume 完成的时间。脚本只观察游戏自己调用的 resume。它不包含物理按键扫描、触屏按下至 click 的时间或合成器送显耗时。参数 `SITE` 可指向旧版的 file URL。为第一条命令设置 `COMPARE_FILE` 为 v62 单文件路径，可在相同供电环境下配对运行两版，按键与触屏各一对后更换顺序。两份记录的 `sequence` 是试验次序。交付包保存旧版本原始指标，未打包历史游戏构建。

第二项在同一进程下开八个独立页面，包含两次出发前手动静音。第三项观察音频节点与输出波形，以 Chrome 和 WebKit 各复查默认设置、已保存静音、首次创建被拒、无音频接口四种情况。重试和缺少接口是测试页中模拟的限制。它们不会持久修改浏览器，所有采样均来自游戏自己的输出。

骑行中的操控响应另用 `node scripts/response.mjs` 测试。它禁网打开本地单文件，用浏览器发键、鼠标和触屏手势通过正常输入处理程序，使用只读观察脚本记录事件、物理状态首次响应和渐进操控达到半幅的时刻。每种设备测三轮，结果写入 `qa/perf/response.json`。观察时不会调用消耗跳跃输入的读键函数，也不推进模拟时钟。

有需要时可执行 `node scripts/opening-trace.mjs`。它以十个独立 Chrome 进程观测正式单文件的开场，逐个启用 Chrome 的 Tracing，按键标记前后的时长采用渲染进程时钟。只写入当前游戏主线程事件的名称、时间与统计，不保存原始跟踪文件。跟踪本身会改变性能，无法反向推断无跟踪比赛的卡顿原因。

## 4. 连续性能采样

```sh
node scripts/benchmark.mjs gold 110 race
node scripts/benchmark.mjs publish 25 desktop,hd,retina,balanced,phone,economy
node scripts/benchmark.mjs coast 140 long
node scripts/frame-cost.mjs cost desktop,hd,balanced,phone,economy 40

node scripts/benchmark.mjs cross 110 race
node scripts/benchmark.mjs second 25 desktop,hd,retina,balanced,phone,economy
node scripts/benchmark.mjs endurance 110 race
node scripts/frame-cost.mjs expense desktop,hd,balanced,phone,economy 40
node scripts/presentation.mjs desktop
node scripts/canvas-aa.mjs
node scripts/cadence.mjs
```

`gold` 用键盘真实发键，在 1920 × 1080 高画质下跑到终点，110 秒为上限。`publish` 和 `coast` 分别为短测和完整路线滑行，无转向、踩踏和刹车输入。在保持同一构建的前提下，`cross` 与 `endurance` 各跑一轮相同条件的 1080p 全程，`second` 重复六组短测，`expense` 重复单帧成本实验。历史记录 `release`、`release-long`、`repeat`、`race`、`shipping`、`shipping-all`、`trim56`、`trim57`、`v58-*`、`v60-*`、`v61-*` 来自更早构建，仅供回看。若要保留本机交付数据，请先复制测试目录或在单独解压的源码下复验。

`qa/perf/publish.json` 等输出中 `stats` 去掉前 2 秒，`all` 保留所有帧。`*-frames.json` 的每个数组依次是距第一次 requestAnimationFrame 采样的毫秒数、本帧间隔毫秒、纵深参数 s、提交批次、三角形数、Three.js 已分配几何体数。`changes` 标出绘制缓冲区尺寸变化。全程采样到冲线即停，140 秒是测试上限。

在怀疑浏览器限制刷新率时，可以独立运行 `node scripts/refresh.mjs`。它在同样的无头浏览器配置和 1920 × 1080 视口中打开空白页，查看约 3.5 秒的浏览器动画回调间隔。供电和显示状态影响结果，无需刻意降低电量。

`node scripts/launches.mjs --cold` 使用八个新 Chrome 进程，复查开场前两秒是否掉帧。`node scripts/launches.mjs` 在单个进程另开九个浏览器上下文，复查前 25 米和 50–75 米的帧间隔。六次 1080p 高画质按 W 起步，三次方屏 Enter 后按 H 滑行。每个页面计时后才截图。操作系统与显卡驱动缓存未清空。

`scripts/variability.mjs` 由实测报告和对照页调用。它重新计算每份逐帧记录的 FPS、P95、P99 和长间隔数并与原始汇总核对。交互图的每个色块对应 25 米，按帧间隔结束时的 s 换算里程。图中的路段名称按区间中点选取。最后一段截到终点。旧赛道使用 `v61-distances.json` 中保存的中心线距离表插值，新赛道直接从 `course.js` 求值。

`frame-cost` 不与显示帧率合并。它在 8 个路线位置独立读取 CPU 提交时间、WebGL 时间查询和连续 18 帧后读回像素的批次用时。计时扩展受驱动与系统调度影响，驱动可能把等待和同步算在内。没有提供扩展时 GPU 列为空。

`restarts.mjs` 在同一页面依次跑竞速、无操作滑行、故意滑落再恢复三种路线，重复一轮。脚本使用 30、40 Hz 和交替步长渲染每一帧。每趟在 6 个位置读回原始像素，结束时记录几何体、纹理、着色器程序、页面元素数和回收后的 JS 堆读数。各脚本单独运行，开放 `?qa` 的测试页不写入个人纪录。

`phone-check.mjs` 在本机回环地址绑定临时端口，用 Chrome 和 WebKit 触屏模拟器验证正常游戏的进入、暂停、继续和返回起点。没有开放局域网监听。`cadence.mjs` 分析 13 种模拟刷新率，保留原先 6 秒的比较，并扩展到同时覆盖两次 119.88 Hz 与 120 Hz 采样错开的 17 秒。再用 59.94、90、119.88 和 144 Hz 指定步长实际渲染前 17 秒，按时间对照独立生成的 120 Hz 位置表。原始数组的字段依次是送帧间隔、相机纵深、物理纵深、相机时间增量、有效比赛计时、物理动画时间、显示动画时间、玩家离地高度和领骑员的转体进度。时间为秒，距离为米。

`presentation.mjs desktop` 对开发服务上的纯色测试页做 5 组清屏、显示和错误检查。`canvas-aa.mjs` 在静态预览服务中分别测试标准省电档和关闭画布抗锯齿的对照，两种手机画幅各对比 11 个时刻。实验只在测试浏览器中覆盖画布参数，不会改动游戏源文件。

### 分批生成与帧耗时

```sh
node scripts/terrain-cost.mjs terrain 3
node scripts/pace-audit.mjs pace 3
node scripts/streaming-report.mjs
```

第一项只测 Node.js 计算几何数据的开销。第二项连续跑三趟带额外计时的 1080p 高画质比赛，每趟独立开 Chrome。它会在临时页面给各个场景更新函数和绘制提交函数计时。请勿与常规基准同时运行。第三项与包内旧版数据比较，并从该次测量重建[分批生成报告](STREAMING.md)。历史构建没有打包。修改地形设计后，保真对照会主动提示与原有顶点数据不匹配。

### 移动系统模拟器

从已经构建好的目录执行以下命令。测试服务仅监听本机，将诊断脚本临时嵌入带 `?qa` 参数的首页。它会读出状态和帧间隔并发回本机。游戏包没有这个诊断服务，脚本也不会修改车速、起跳、画面或计分。

```sh
node scripts/mobile-lab.mjs trial 4189
```

在 iOS 模拟器 Safari 打开 <http://127.0.0.1:4189/?qa>。等待场景加载，点击出发和起跳，旋转至横屏，滑行到终点。在结算页点击重来，轻点画面，滑动摇杆，按刹车，再次完赛。可用 Xcode 自带模拟器的截图功能保留画面。横屏截图需按屏幕方向查看。

本机试验读取 `qa/perf/mobile-trial.json`，用 Ctrl+C 停止这次服务。使用相同标签启动新服务后，第一次采样会覆盖旧记录。另行分析自己的数据时可执行 `node scripts/mobile-analysis.mjs trial`，这条命令会重写 `qa/perf/mobile.json`。要恢复随包汇总，请运行 `node scripts/mobile-analysis.mjs ios android`，再运行 `node scripts/mobile-report.mjs`，后者使用两台设备的四趟数据与画布测试结果更新移动端文档中的数字。标签为 ios 时，还会核对横竖屏、控件位置、两次完赛和输入事件。截图包中的模拟器原图由外部工具采集，独立重建对照页时可省略。

Safari 踩踏短测独立于两趟完整骑行。在第二趟结算后停止原诊断服务，启动 `node scripts/mobile-lab.mjs trial-pedal 4189`。保持页面打开，转回正向竖屏，点击重来，在首跳后长按踩踏约 3 秒，暂停、继续，再长按踩踏约 4 秒后暂停。独立文件中会包含转屏后的结算状态、两次按压和两次暂停。验收脚本对包内 `mobile-ios-pedal.json` 的采样核对触点边界与暂停状态，用同版本 `Race` 按相同模拟步数与无输入滑行对照。触控时机不同会改变抵达的位置与速度。

Android 验证使用全新 Pixel 8 模拟器、Android 16 和 Chrome。用 `adb -s <serial> reverse tcp:4189 tcp:4189` 将本机诊断页映射到测试设备，在浏览器里访问同一个回环地址。只操作自己的测试设备。结束时使用 `adb -s <serial> reverse --remove tcp:4189`。Android 图形后端对照、触控顺序和不稳定现象见[移动平台检查](MOBILE.md)。

### Android 六项负载对照

只在独立测试设备上运行。按上节配置回环转发，使用同一个版本和画质，固定成横屏。下面的特殊标签与 `manual` 同时存在时，测试页会推进比赛，正式游戏中没有该测试脚本。保留普通 `?qa` 服务供手动触控时，请使用不以 `profile-` 开头的标签。

1. 启动 `node scripts/mobile-lab.mjs profile-sample 4189`，在测试浏览器访问 `http://127.0.0.1:4189/?qa&manual`。等待日志出现 `"kind":"complete"` 与 12 个测试结果，按 Ctrl+C 停止。结果为 `qa/perf/mobile-profile-sample.json`。
2. 切换到 `node scripts/mobile-lab.mjs profile-flip 4189`，访问 `http://127.0.0.1:4189/?qa&manual&flip`。这组测试交换了骑行及半分辨率骑行的顺序，同时调整了其余各项顺序。核对每段的视口、可见性、WebGL 错误、绘制尺寸和回调数。数据中 `deltas10` 的单位是十分之一毫秒，`submit` 为页面代码在当前回调内执行的毫秒数，包含可能发生的等待，不能代表 GPU 耗时。
3. 关闭转发。使用桌面 Chrome、5173 开发服务器或 4174 预览版时，可以单独运行 `node scripts/mobile-profile-shots.mjs` 重建对照图。默认使用 4174，`SITE` 可指定本机其他地址。该脚本只对缓冲区大小做图像比较，不用于测速。
4. 文档默认读取交付测试的 `mobile-profile-base.json` 与 `mobile-profile-repeat.json`。要用自己的结果替换，请在副本中重命名文件并运行 `node scripts/mobile-report.mjs`，手写的设备型号、设置和观察结论仍需按新结果修订。

## 5. 图像与录像

### 全程实时录屏

```sh
node scripts/live-ride.mjs
node scripts/verify-media.mjs live
```

录制时使用独立的 Chrome 标签页，禁网打开单文件。脚本按住 W，根据界面显示的里程转向。截取的是这个测试页合成后的图像，包含计时、旗门、提示与结算。透过 Web Audio 的输出节点另接一条 MediaRecorder 声音支路，不访问麦克风、整机桌面、其他网页或用户的浏览器配置。录屏脚本按浏览器提交时间选择图像，60 fps 编码的空缺时间保持前帧，不做运动补帧。录制和转码会占用 CPU、磁盘和内存，建议保留至少 4 GB 临时空间。录屏额外采样浏览器的音频时钟、状态变化与停止时刻。录得的音轨与整个录音窗口相差 200 ms 以上、与挂起前时长相差 90 ms 以上、与混音器推进的音频时长相差 55 ms 以上，或运行阶段采样到的墙钟与音频时钟相差达到 100 ms，都会停止导出。请在系统负载较低时复测。若只想做短测，在命令末加 `1440 900 6`，会在 work 下留下 6 秒左右的试片。

### 固定步长录像与逐帧验证

```sh
node scripts/capture-run.mjs final 1080 1080 deliverables/Cloudbreak-ride.mp4
node scripts/capture-course.mjs
node scripts/verify-media.mjs
python3 scripts/continuity.py
node scripts/course-review.mjs
node scripts/route-audit.mjs courseCheck
```

第一条命令记录 361 帧，在 `qa/shots/final-poses.json` 中保存 16 帧的相机、骨骼网格投影包围盒和离地高度。第二条生成 1920×1080、60 fps 完整路线录像，固定控制输入逐帧重放，验证浏览器与独立模拟结果是否偏离。第三条完整解码声音和画面，在 16 个方屏、76 个宽屏帧号处对比 WebGL 原始截图。第四条检查全程录像的连续性。第五条按帧号从成片抽取五组复查画面。第六条可以更快地取得同一路线的指定位置静帧。它们均使用实际游戏渲染器。逐帧录制是离线成片方法，不能用于评估实时帧率。

两次同名录制的数据会覆盖。若要直接检查两轮新录制的画面差别，可给 `capture-run.mjs` 的前两次运行分别传入 `left` 与 `right` 标签，保持画幅和选项一致，随后运行 `node scripts/visual-diff.mjs left right local-diff square`。同样可用两组 `route-audit.mjs` 输出，最后一个参数用 `wide`，再加 `.55` 可统计顶部 55% 的画面。报告中的 integrity、integrity-square 和 upper 为开发过程中跨构建的固定对照，原始旧构建未随包发布。

本次交付的同版本复测与早期加入预测时的跨版本对照分开保存。用下面的指令按原输入和分辨率重新渲染 16 张方屏、76 张宽屏并比对像素。交付数据只包含比较结果。要重跑需先有相应的原始 JPEG。

```sh
node scripts/capture-run.mjs smooth62 1080 1080
node scripts/visual-diff.mjs final smooth62 smooth-square square
MARKS="$(node -p "require('./qa/perf/course.json').stills.map(i=>i.mark).join(',')")"
node scripts/route-audit.mjs route62 "$MARKS" 1920 1080 high 60
node scripts/visual-diff.mjs course route62 smooth-wide wide
```

如有同一份本地参考片，将其放到根目录命名为 `reference.mp4`，再执行下列步骤。原片、引用帧、联网请求均非启动游戏的依赖。

```sh
node scripts/reference-frames.mjs
node scripts/line-trace.mjs
python3 scripts/image-motion.py
node scripts/reference-report.mjs
node scripts/review/build.mjs
node scripts/review/check.mjs
node scripts/review/check.mjs webkit
node scripts/review/check.mjs firefox
node scripts/review/motion-check.mjs
node scripts/review/road-check.mjs
node scripts/validation.mjs
```

`continuity.py` 和 `image-motion.py` 另需 Python 3、NumPy、OpenCV 和 FFmpeg。前者检查宽屏全程每帧的前车投影与红色像素。后者用已标注的色彩矩阵解码两段本地视频，测量亮度、RGB 通道极差与相邻帧的稀疏光流。仅生成数值记录。`reference-report.mjs` 从姿态与光流记录重建逐帧表、亮度和运动对照。早期的 11 份取景试验只保留测量数据和精选前后对比图，不附旧构建。

`analysis/reference/` 存放参考片缩略图和原尺寸 PNG。单独执行 `node scripts/validation.mjs` 即可用源码内的交付记录重建实测报告，无需参考视频或联网。该报告含开发机与历史版本说明，换机复验请以新输出的 JSON 为准。`qa/history/` 保存本作开发时的局部实机截图与 Android 图形路径检查图。构建对照页还需前面 2 至 5 节列出的测试、基准数据和实机图。`Review.html` 内嵌图片和分析数据，断网可看，进入游戏和播放录像的链接依赖同目录配套文件。「连续对照」按需打开本机项目根目录的 `reference.mp4` 和同目录的 `Cloudbreak-ride.mp4`。缺少任一录像仍可使用 16 对静帧和轨迹图。帧时间图下方可按区间中点定位同目录的 `Cloudbreak-course.mp4`，用录制时逐帧记录的三维里程换算，不按三趟实时测试的计时换算。`road-check.mjs` 在四种视口下检查解码后显示的帧号、拖动和逐帧定位、末尾重播与录像缺失时的回退。截图存放于 `deliverables/screenshots/`。

## 6. 文件分发

`node scripts/package.mjs` 使用系统 `zip`、`unzip` 生成并检查源码、静态站点两个 ZIP。如已生成实机图目录，也会打包截图。`deliverables/SHA256SUMS.txt` 记录成品校验值。源码含所有运行资源、生成工具、开发测试页、报告及关键验证数据。编译依赖、个人缓存、旧工程和视频均不进入源码 ZIP。静态站点 ZIP 可以解压到任意 HTTP 静态目录。双击游玩直接用 `Cloudbreak.html`。

在匹配的源码和成品目录中执行 `node scripts/verify-release.mjs`，会校验摘要和归档，解压到系统的独立临时目录，重新生成参考分析、实测报告、移动端表格、分批生成报告、走线攻略和高度图，执行安装、单元测试、构建、逐文件比对和离线起跳测试，再把静态站点放到本机随机端口的二级子目录验证启动。完成后移除该临时目录并停止测试 HTTP 服务。若 npm 缓存已齐全，可增加 `--cached`。增加 `--build-only` 可跳过浏览器阶段。逐字节一致性用于核对同一工具链和平台的产物，换用其他平台或构建工具版本可能影响文件哈希。

[本次独立重建记录](../qa/perf/rebuild.json)使用 macOS arm64、Node.js 22.22.1 与 npm 10.9.4 的离线缓存。解压后核对了 272 个本地导入关系、31 张交付截图、五份报告和高度图，29 项测试通过。重建的 25 份站点文件及单文件版与交付物的 SHA-256 一致。浏览器另测了禁网起跳、子目录部署、直接打开单文件和从源码根目录进入游戏。
