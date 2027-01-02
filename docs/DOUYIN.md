# 云脊速降 · 四山竞速 | 抖音小游戏

## 在开发者工具里运行

如果已有 `Cloudbreak-Douyin.zip`，解压后直接导入包含 `game.js`、`game.json` 和 `project.config.json` 的目录。项目类型选 **小游戏**，点「编译」。项目按横屏运行，首次启动需要解码素材、生成地形和编译着色器。看到「初见云海」或上次的生涯进度后即可骑行。

从源码构建时，在仓库根目录使用 Node.js 22.12 或更高版本和 npm。

```sh
npm ci
npm run build:douyin
```

在抖音开发者工具中选择「小游戏 → 导入」，选择 `dist-douyin/`。资源随包提供，可以直接编译，无需运行 Vite、部署网页或在 IDE 内构建 npm。源文件在 `src/douyin/` 及原游戏模块中，修改后重新执行构建。输出目录中的同名文件会被覆盖。网页版、PWA 和单文件版继续使用 `npm run build`。

需要拷贝到另一台电脑时，执行 `npm run package:douyin`。该命令重新构建并使用系统的 `zip` 和 `unzip` 生成、校验 `deliverables/Cloudbreak-Douyin.zip`，只包含这次构建的文件。

本地调试默认使用 `testappid`。绑定正式项目时，用已获授权的 **小游戏 App ID** 生成配置。以下命令适用于 macOS 和 Linux 的终端。

```sh
DOUYIN_APP_ID='替换为实际小游戏AppID' npm run build:douyin
```

构建仅写入本地文件，不会提交审核、上传或发布。客户端无需 App Secret。切换 App ID 时请检查当前导入的项目和存档。构建会在生成文件超过 20 MiB 时中止，正式包大小以开发者工具的统计为准。[小游戏代码包说明](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/subpackages/introduction)

## 限定收藏与扫码预览

运行 `DOUYIN_APP_ID='替换为实际小游戏AppID' npm run preview:douyin`，用抖音开发者工具打开 `dist-douyin-preview/` 并预览。营地的「限定收藏」可试骑一次、选择收集目标、装备限定车和关闭动态特效。模拟奖励独立存档。用于提交的包由 `npm run package:douyin` 生成，广告位留空时隐藏广告入口。详见[收藏规则、各平台广告配置与验证方法](REWARDS.md)。

## 游戏内容和平台操作

- 营地的「竞速大厅」提供八人竞速、淘汰赛、车王对决和地区杯。点击闪电键爆发，结算页向上滑动查看名次与奖励。「成绩卡」需要相册权限。
- 营地保留「生涯地图」「选道骑行」「挑战」「远征」「车库」「档案」。生涯有 4 个地区、16 条路线和 48 场赛事。另有 32 场专项挑战、每日赛道、计时、花式、六种天气下的自由骑行、经典风岬线及山野远征。
- 左手拖动转向，右手踩踏或刹车。从压车滑到起跳可以蓄力，腾空后滑动特技键。右上角切换第一人称和跟车。操作设置中的触控说明、辅助、自动踩踏、灵敏度、画幅、画质与镜头选项沿用原版。切后台时暂停，回到前台后手动继续。
- 地图和车库沿用原来的立体模型。拖动旋转，双指缩放或点放大镜，双击复位。每辆车独立保存性能、外观及骑手配置。结算可查看分段、练习旗门、控制回放或继续下一场。
- 进度、配置和幽灵保存在本机。档案页「导出存档」将原有 JSON 复制到剪贴板，可粘贴到文本文件保存。导入时先复制完整 JSON 内容，再点「合并存档」并确认。保留较高星数和更快成绩，采用导入的配车。幽灵留在原设备。剪贴板需要客户端支持和用户许可，存档不会自动跨设备同步。[本机存储](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/data-caching/local-data-caching) · [剪贴板接口](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/device/pasting-board/tt-set-clipboard-data)
- 小游戏由抖音管理启动和更新。营地右上角保留声音与设置，设置页直接显示骑行操控与镜头选项。PWA 安装、离线下载、添加桌面引导和浏览器全屏开关仅在网页版提供。
- 手机以多指触控为主。抖音 PC 端在提供相应接口时接收键盘、鼠标和滚轮。浏览器 Gamepad API 由网页版使用，小游戏中的外接手柄支持取决于宿主，未做实体手柄验证。振动使用 `tt.vibrateShort`。[抖音 PC 端小游戏](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/pc-game/game-tutorial)

## 界面与渲染

小游戏从原始 `index.html` 提取界面结构、SVG、标志和字形。打包时使用 LinkeDOM 的独立文档树承载原版选项、文本及事件，运行时由原生 Canvas 绘制界面。赛道、物理、判定、解锁、车库、回放和档案由原游戏代码驱动。系统胶囊、刘海和底部手势区会影响间距。中文由设备字体绘制，字号、字宽和抗锯齿可能与浏览器有细微差异。[小游戏运行环境](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/dev-guide/bytedance-mini-game)

支持 WebGL 2 时使用原 Three.js 场景、光照和模型。设备缺少 WebGL 2 或场景初始化失败时启用 Canvas 兼容绘制，沿用相同的比赛逻辑和立体展台模型，赛道景物、光照与天气效果会简化。省电画质本身仍可以使用 WebGL 2。

在营地打开「设置 → 画质 → 自动」。首次启动按 WebGL 2 纹理上限、浮点渲染与多重采样能力选择初始档位。高档使用与网页版同尺寸的 6144 像素宽天空贴图，小游戏内使用 JPEG。手动选择「高」「均衡」「省电」时保持所选档位。

自动模式只在实际骑行时采样，忽略启动、倒计时和后台中断。持续掉帧时分级调低 3D 分辨率、阴影、草地显示距离和多重采样，帧率稳定后逐步恢复。不会重建骑手、车辆或改变按钮尺寸。内存告警会优先缩减渲染缓冲区。持续高帧率或严重掉帧时在本机记录下次启动的建议档位，不改动手动设置。开发者工具控制台的 `[Cloudbreak]` 日志中，`setting` 是用户设置，`quality` 是场景初始档位，`scale` 是当前 3D 分辨率倍率，`pixels` 为渲染宽度，`shadow` 和 `samples` 分别是阴影贴图边长和多重采样数。

音效复用原版合成素材和事件调度，优先使用 `tt.getAudioContext`，部分客户端回退到 `tt.createInnerAudioContext` 播放包内 WAV。空间感、变速效果和振动强度受客户端能力影响。[小游戏音频上下文](https://developer.open-douyin.com/docs/resource/zh-cn/mini-game/develop/api/javascript-api/media/audio/tt-get-audio-context)

| 位置 | 作用 |
| --- | --- |
| `scripts/build-douyin.mjs`、`douyin-art.mjs`、`douyin-bundle.mjs` | 转码贴图和音频，生成原版图标、字形与授权声明，打包 ES2019 脚本 |
| `src/douyin/main.js`、`bridge.js`、`browser.js`、`compat.js` | 初始化显示画布和内部界面结构，再加载根目录 `game.js`，转接生命周期与平台能力 |
| `src/douyin/screen.js`、`light.js`、`software-showroom.js` | 合成场景和界面，适配画幅，在需要时启用兼容绘制 |
| `src/douyin/ui.js`、`paint.js` 及各页面模块 | 绘制菜单、设置、比赛、结算与回放，同时生成可见控件的触摸范围 |
| `src/douyin/touch.js`、`platform.js`、`audio.js` | 触控和键鼠、屏幕安全区、本机存储和音频 |

## 本地复验

```sh
npm test
npm run test:douyin
npm run test:douyin:layout
npm run test:douyin:webgl
```

1. 单元测试涵盖原游戏及小游戏适配，包括多指输入、暂停、存档、剪贴板确认、声音、键鼠和小屏滚动。
2. `test:douyin` 重新构建 `dist-douyin/`，在没有浏览器 DOM 和 WebGL 的环境中使用模拟的 `tt` 接口运行压缩产物，检查从营地到完赛、分段、回放和重启恢复的流程。
3. `test:douyin:layout` 用 10 种横屏尺寸和 3 组安全区与胶囊位置检查 1,110 个界面状态。模拟点按与滚动，检查触控区是否越界、被胶囊遮挡或彼此重叠超过 3 个逻辑像素。文字与景物需另看截图。
4. `test:douyin:webgl` 使用本地 Chrome 或 Playwright Chromium、真实 WebGL 2 和模拟的 `tt` 接口，在 `work/douyin-test/` 生成带测试时钟的独立版本。用原项目的自动骑手跑 125 场，并在途中抽帧渲染。可用 `SIZE=568x320 GRADE=low` 或 `SIZE=1024x768 GRADE=high` 指定视口与画质，`TRACE_DIR` 指定截图和结果目录。测试版不用于交付。
5. 使用 `CHECK_GRAPHICS=1 GRADE=auto npm run test:douyin:webgl` 在真实 WebGL 2 画布上模拟持续低帧率、高帧率恢复和内存告警，并核对触控区域。替换为 `GRADE=high`、`GRADE=medium` 或 `GRADE=low` 可检查手动档。

开发者工具控制台的 `[Cloudbreak]` 能看到当前页面、赛事、渲染器、帧数和存档状态。出现大于 500 KB 的文件跳过 ES5 转换提示时，可核对 `game.js` 已由 esbuild 按 ES2019 构建。界面测试和模拟器性能不能代替真机测试。

冷启动时，开发者工具可能分批恢复本地数据。小游戏在首次进入前台时初始化，在进入营地前再次读取生涯存档。复验时，先在同一 App ID 下完赛、获得星星并切换静音，关闭工程窗口后重新打开，核对营地的关卡、档案中的星数和静音图标。再切换一次声音并重复关闭、打开工程的过程。保留本地缓存，单点「编译」无法覆盖这个场景。

## 真机验收清单

- [ ] 在 iOS、Android 各用一台设备冷启动，确认能进入营地，控制台没有素材或着色器错误。
- [ ] 检查窄屏、刘海屏以及右上角系统胶囊。确认营地和暂停时打开的设置页都没有安装提示。纵向滑过灵敏度条时应滚动列表，横向拖动才调整数值。确认四个画质按钮、关闭按钮、底部特技按钮均可点。
- [ ] 同时转向、踩踏和起跳，单独松开一根手指，确认其他手指仍然生效。在车库拖动并双指缩放。
- [ ] 骑行时切后台或触发音频中断，确认计时与声音暂停。手动继续后检查音效、静音、振动和视角。
- [ ] 完赛、看分段及回放、重新进入，核对进度与幽灵。用测试存档检查剪贴板允许、拒绝、取消和无效 JSON。
- [ ] 用森林、峡谷和雪峰长时间骑行，观察发热、帧率及内存。检查自动、高、均衡和省电画质切换后仍保留进度。
