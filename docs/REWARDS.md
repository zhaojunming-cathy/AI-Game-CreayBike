# 限定收藏与激励视频

普通网站、PWA、离线单文件和默认的 Vite 开发环境保持原来的游戏。限定收藏在抖音小游戏、微信小游戏和 CrazyGames 专用构建中开启。各端共用 `game.js` 的比赛流程和 `src/rewards/` 中的收藏、奖励和特效模块。

## 在手机上验收

1. 用抖音扫码打开预览包，横屏进入营地。点「限定收藏」，左右拖动车模，切换三款配色和轮圈。
2. 选「烈焰赤龙」或「极光幻影」，点「模拟广告 · 试骑一场」。先取消一次，确认没有扣次数。再点「模拟看完」，返回营地。营地按钮会显示待试骑车型。
3. 开始生涯比赛，加速后观察第一人称手套与两侧光效，再点右上角相机切到跟车，观察后轮光带。试骑在出发时消耗，下一次重开恢复原配置。开启「减弱晃动和拖影」或关闭「骑行特效」后不显示光效。
4. 选「雷霆闪电」，点「设为收集目标」。有效完赛一次获得一枚碎片，结算页可点奖励进入收藏。也可以选择「模拟广告 · 碎片 +2」。集齐后点「装备限定车」，重新进入游戏检查存档。点「恢复普通车」可取消当前限定装备及待试骑安排。
5. 正式包没有广告位 ID 时不显示广告入口，仍可通过完赛解锁全部车辆。

| 限定款 | 原车架 | 特效 | 解锁碎片 |
| --- | --- | --- | ---: |
| 雷霆闪电 | 速降 | 电弧 | 6 |
| 烈焰赤龙 | 自由骑 | 流火 | 12 |
| 极光幻影 | 耐力 | 极光 | 18 |

限定款继承对应车架的调校和赛事加成。装备、试骑不会改写普通车库选项。正式完赛按当前目标发一枚，已集齐时自动转到下一辆。中途退出、被淘汰、旗门练习、自由骑行、经典模式和录制回放不发完赛碎片。试骑和碎片奖励按设备本地日期各限三次，碎片按剩余缺口封顶。完整观看一次最多发一次奖励。取消、报错和超时不发奖励、不扣次数。

收藏档保存在当前宿主的本机存储。普通构建使用 `cloudbreak.collection.v1`，模拟预览使用 `cloudbreak.collection.preview.v1`。原来的生涯档案、导入导出和幽灵记录沿用原机制，档案导出不包含限定收藏。换设备或清除本机缓存可能丢失收藏。这里没有账号同步、服务端校验或跨设备限额。

## 构建与广告配置

| 构建命令 | 产物 | 入口与限制 |
| --- | --- | --- |
| `npm run dev`、`npm run build` | 开发服务器、`dist/` 和单文件版 | 普通 Web 不加载广告 SDK，无广告入口 |
| `npm run preview:douyin` | `dist-douyin-preview/` | 仅有模拟确认与取消，不请求真实广告、无收益 |
| `npm run package:douyin` | `dist-douyin/`、`deliverables/Cloudbreak-Douyin.zip` | 从 `DOUYIN_REWARDED_AD_ID` 读取广告位，未设置时关闭广告 |
| `npm run build:wechat` | `dist-wechat/` | 使用 `wx` 接口和六个资源分包，从 `WECHAT_REWARDED_AD_ID` 读取广告位，默认关闭 |
| `npm run build:crazygames` | `dist-crazygames/` | 专用入口使用 CrazyGames SDK v3，仅在 SDK 确认正式平台环境后显示广告选项 |

这些值在构建时读取。小游戏 App ID 和激励广告位 ID 分开配置。示例中变量的值来自各自平台，缺省时可先完成无广告联调。不要把 App Secret 交给客户端。

```sh
# 抖音扫码预览。预览构建会忽略真实广告位
DOUYIN_APP_ID="$DOUYIN_APP_ID" npm run preview:douyin

# 抖音发布候选包。打包命令不提交审核
DOUYIN_APP_ID="$DOUYIN_APP_ID" DOUYIN_REWARDED_AD_ID="$DOUYIN_REWARDED_AD_ID" npm run package:douyin

# 微信本地联调。未提供微信 App ID 时写入测试标识 touristappid
WECHAT_APP_ID="$WECHAT_APP_ID" WECHAT_REWARDED_AD_ID="$WECHAT_REWARDED_AD_ID" npm run build:wechat
```

抖音的广告位来自小游戏后台的「商业化 → 流量主 → 广告管理」。只在玩家主动点奖励后创建并展示视频。新版本回调有 `count` 时以它为准，否则检查 `isEnded`。流量主是否已开通、实际填充、分成及结算以平台后台为准。[抖音激励视频接口](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/ads/tt-create-rewarded-video-ad)

微信调用 `wx.createRewardedVideoAd`，首次展示失败时尝试加载后再展示一次。只在 `isEnded === true` 时发放。使用真实微信小游戏 App ID 导入项目后，还需在微信开发者工具和手机确认分包下载、视频与音频恢复。[微信小游戏接口类型](https://github.com/wechat-miniprogram/minigame-api-typings)

CrazyGames 仅在专用生产构建的 HTTPS 环境尝试初始化 SDK。本机、开发模式、常用局域网地址，以及带 `qa`、`debug`、`manual`、`test` 或 `dev` 参数的页面不初始化。SDK 不可用时仍可正常完赛。视频按钮仅在营地收藏页面提供，播放时静音，完成或失败后恢复原设置。SDK 的 `adFinished` 回调只发一份奖励。[SDK 初始化](https://docs.crazygames.com/sdk/intro/) · [视频广告](https://docs.crazygames.com/sdk/video-ads/)

## 本地检查

- `npm test` 包含广告回调、模拟与正式存档隔离、限额、试骑、解锁和原版比赛回归。
- `npm run test:rewards:web` 构建普通 Web 和 CrazyGames，再用浏览器隔离测试，所有外部 SDK 请求都由本地模拟响应接管。
- `npm run test:rewards:douyin` 用真实 WebGL 画布、模拟的抖音接口检查车模、试骑、两种视角、结算和重开。随后执行 `node scripts/test-douyin-layout.mjs` 可测试包含模拟广告的横屏布局。
- `npm run test:rewards:wechat` 用模拟的微信接口运行 WebGL，比对收藏目标和完赛奖励。执行前请保持测试广告位为空。测试构建有额外调试代码，开发者工具导入时使用正式构建目录。
- 这些测试不请求真实广告，也不验证平台后台权限、真实收益或真机兼容性。
