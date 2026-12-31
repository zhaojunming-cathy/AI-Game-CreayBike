# 资源来源和许可

## 运行时依赖

- [three.js r180](https://github.com/mrdoob/three.js/tree/r180) 与其附带的几何、HDR 加载工具，MIT License，© 2010–2025 three.js authors。
- [Barlow、Barlow Condensed](https://github.com/jpt/barlow) 的英数子集，SIL Open Font License 1.1，© 2017 The Barlow Project Authors。通过 Fontsource 安装。中文使用系统字体。
- 仅手机预览脚本使用 [qrcode-generator 2.0.4](https://github.com/kazuhikoarase/qrcode-generator)，MIT License，© 2009 Kazuhiko Arase。它由 npm 安装，在终端生成本机链接的二维码，不进入游戏。
- 离线文件内嵌许可文本。静态站点和源码的 `THIRD_PARTY_LICENSES.txt` 保存原文。开发和测试工具的版本由 `package-lock.json` 固定。

## 扫描地表与环境光

采用 [Poly Haven 的 CC0 资产](https://polyhaven.com/license)。原始资产按 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 提供。具体作者依据 [公开元数据](https://api.polyhaven.com/assets?type=textures) 记录。游戏运行时仅访问本地文件。

| 原始资产 | 作者 | 游戏内用途 |
| --- | --- | --- |
| [Grass Ground](https://polyhaven.com/a/grass_ground) | Charlotte Baglioni | turf.webp，近地草皮 |
| [Leafy Grass](https://polyhaven.com/a/leafy_grass) | Charlotte Baglioni | herb.webp，草丛中尺度纹理 |
| [Grass Path 3](https://polyhaven.com/a/grass_path_3) | Rob Tuytel | trail.webp，轮迹、土层 |
| [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock) | Rob Tuytel | cover.webp，大地色差 |
| [Cliff Side](https://polyhaven.com/a/cliff_side) | James Ray Cock、Dario Barresi 摄影，Jenelle van Heerden 处理 | shale.webp，崖壁岩层 |
| [Rock Face 04](https://polyhaven.com/a/rock_face_04) | Dimitrios Savva | basalt.webp，崖壁与碎石 |
| [Mossy Rock](https://polyhaven.com/a/mossy_rock) | Rob Tuytel | lichen.webp，苔石 |
| [Quarry Cloudy](https://polyhaven.com/a/quarry_cloudy) | Dimitrios Savva 摄影，Jarod Guest 处理 | 高层云和金属环境反射，详见[天空说明](sky-credits.md) |

地表原图各取 1K 的法线、漫反射和环境遮蔽通道，经亮度归一和重打包，写入 `public/assets/ground`。着色器以三平面和多比例投影组合这些通道，颜色、光照遮挡、湿润度和植被分布均在游戏中计算。重建指令为 `node scripts/pack-terrain.mjs`，需要网络及 curl。启动、测试游戏和正常构建均不需要重新生成贴图。

## 项目自制资源

- 启动画面和主屏幕头盔图标由本项目使用生成式绘图工具制作。网页端图标、中文标题轮廓、功能图标与徽章使用项目绘制的 SVG。安装页的四张预览和地区选择的山景取自游戏渲染画面。
- 山脊、海蚀柱、石拱、岩石、[林冠与枝叶](canopy.md)、花草、[水面、瀑布和飞沫](ocean-credits.md)、低云、谷雾与旗门由程序化几何、材质和采样数据生成。
- 前车车架、骑手骨骼、服饰、[玩家手臂和车把](../qa/art/cockpit-notes.md) 按本项目尺寸建模。项目包含离线烘焙的手模、接触遮蔽、树叶图集和噪声数据及相应生成工具。
- 四山巡回的路线控制点、分岔、木桥、巡林瞭望塔、灯塔、井架、缆车、终点门架与天气由项目代码生成。车库的 5 种车架、配件、服饰、车漆、跟车动作、地形预览和地区徽章为项目自制。
- 四山骑行手册直接读取本版关卡与赛事数据。截图和影片来自本游戏的正式构建，影片按实际物理步进录制并剪辑，不使用外部实拍画面。手册中内嵌 Barlow 子集及许可。
- 风、轮胎、棘轮、刹车、飞跃落地、碰撞、瀑布和过门等声音使用 Web Audio 实时合成。无配乐，无视频录音采样。
- [参考片 BV1dSSEzsEe6](https://www.bilibili.com/video/BV1dSSEzsEe6/?p=1) 的画面只用于分析与私下对照。引用帧保留原有画面标记，权利归原权利人。可玩版本和源码压缩包均排除参考片和参考帧。
