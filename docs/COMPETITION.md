# 四山竞速

## 第一场比赛

从营地点「开始生涯」进入初见云海。三盏灯亮完后踩踏，贴近前车约两到三个车身，可以看到「跟车破风」。右下角的黄色爆发条到达中线后按 B。手机点闪电，标准布局手柄按下左摇杆。

第一跳后沿左侧的金币避开倒木，抢过途中冲刺线，再到补给站选一条线。靠左补体力，居中补爆发，靠右拿金币。接下来的两道橙门先左后右。冲线前留 50 点爆发和至少 10 点体力。第一关只需安全完赛，星级与比赛名次分别计算。

## 比赛如何判定

| 项目 | 判定 |
| --- | --- |
| 八人竞速 | 七名电脑对手各自有配速、进攻区间、分岔和补给选择。途中位次按赛道进度更新，正式成绩包含罚时 |
| 途中冲刺 | 同一条线只结算一次。前三分别获得 25、15、8 金币。车王对决只奖第一名 |
| 淘汰赛 | 六道淘汰线依次淘汰落后者。每轮比较实际过线时间，最后两人以含罚时总成绩决胜 |
| 地区杯 | 每区四站，每站积分依次为 25、18、15、12、10、8、6、4。同分看累计用时。每站后可回营地并从竞速大厅续赛 |
| 成绩卡 | 使用本场回放中的腾空或骑行画面，在本地导出 1080 × 1350 PNG。均速用完成的三维路线长度除以比赛耗时，暂停和额外罚时不计入均速 |
| 收集与成长 | 16 条固定路线各有 3 枚山峰徽章。赛后金币可换 3 种车漆和 3 套服装。金币、积分、经验分别统计，外观不改变车辆性能 |

七名电脑骑手的竞赛时钟与玩家的位置独立。跟车、过门、跳跃和爆发会改变玩家自己的速度与体力。普通重试会变化对手的进攻节奏，同日每日赛和同一届杯赛保留种子。对手在近距离会横向错车，不模拟骑手互撞。

## 关键代码

| 文件 | 内容 |
| --- | --- |
| `src/sim/field.js`、`src/sim/rival.js` | 按实际地形试跑的配速表、跟车、体力、超车、途中冲刺、淘汰线和正式排名 |
| `src/sim/course-items.js` | 装配补给、金币、徽章与倒木，按前后两次位置判断是否跨过物件。三件站内物品共用一个领取标识 |
| `src/render/peloton.js`、`src/world/race-items.js`、`src/world/paddock.js` | 共用骨骼和几何体的参赛者、窄桥错车、实例化补给与赛道设施 |
| `src/game/league.js`、`src/game/profile.js` | 分站积分、任务、外观解锁、旧档迁移与本机成绩。合并存档保留已购品，累计收入取较大值，避免重复导入产生余额 |
| `src/game/replay.js`、`src/ui/playback.js` | 保留比赛种子、爆发强度、拾取和淘汰时刻，按超车、腾空、冲刺和终点选择集锦 |
| `src/ui/racing.js`、`src/ui/classification.js`、`src/render/podium.js` | 实时名次、前后差距、体力提示、成绩明细和前三名领奖台 |

## 复验

安装 Node.js 22.12 或更新的 22.x 版本。项目使用 Playwright 驱动浏览器。支持 WebGL 2 的桌面 Chrome 能运行所有检查。可用 `CHROMIUM_BIN` 指定可执行文件。验证安装状态时请用完整的 Chrome，精简的 Headless Shell 缺少安装相关接口。

```sh
npm ci
npm test
npm run build
npm run preview
```

在第二个终端运行以下检查。测试使用独立浏览器上下文，不访问个人档案。

```sh
SITE=http://127.0.0.1:4174/ GRADE=high npm run test:competition
SITE="file://$PWD/deliverables/Cloudbreak.html" TRACE_DIR=work/race/file npm run test:competition
npm run test:journey
npm run test:screens
npm run test:controls
npm run test:interface
npm run test:offline
npm run test:keyboard
npm run test:pwa
```

- 单元测试包含 16 条路线的发车与淘汰线检查、三选一补给、倒木、体力和冲刺、旧档、重复结算、跨日任务与同分排名。
- 竞速流程通过真实界面操作配合固定时间步输入，覆盖夺冠、购买、三种骑法、回放、成绩卡、车王、淘汰、普通竞速、四站杯赛与刷新续赛。
- 巡回检查共跑 130 场，包含 48 场生涯的 144 星、32 场专项、各 16 场计时和花式，以及练习、远征、不同天气与存档检查。画面检查覆盖 13 种尺寸的 273 个界面。
- 离线与键盘检查从普通入口按实时速度运行。键盘检查只根据可见里程表执行按键。触控与手柄使用浏览器模拟。此次验证环境为 Apple M3 Pro、Chrome 156 和 WebGL 2，未覆盖实体手机、实体手柄或 Safari。
- 游戏完全在本地结算。没有真人联机、远端经济系统、付费或广告。单文件按浏览器与路径分别存档，换入口前请从「档案」导出。

## 生成发行包

先运行上面的生产预览和高画质竞速检查，保留默认目录 `work/race/competition` 的结果。视频生成需要 FFmpeg，压缩包使用 zip 与 unzip。下面命令只写入本机文件。

```sh
npm run competition:stills
OUTPUT=deliverables/Competition npm run tour:guide
npm run competition:film
node scripts/tour-package.mjs --competition --media
OUTPUT=deliverables/Competition npm run test:guide
(cd deliverables/Competition && shasum -a 256 -c SHA256SUMS.txt)
```

成品目录为 `deliverables/Competition/`。试玩包包含单文件游戏、手册、说明与第三方许可。网页包保留整个静态站点，源码包独立提供。仅需重新构建并打包现有资料时可运行 `npm run competition:package`。

实机演示以 60 帧固定步长记录第一关全程，省略发车倒计时，骑行过程连续。脚本只控制转向、踩踏、爆发和视角，比赛成绩、画面和声音均由游戏生成。相册另一次试跑使用 30 帧输入，计时可能略有差别。
