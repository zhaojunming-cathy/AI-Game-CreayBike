# 天空、云层与海雾

## 来源与许可

高层云和环境反射用到的原始摄影素材是 Poly Haven 的 [Quarry Cloudy](https://polyhaven.com/a/quarry_cloudy)。摄影为 Dimitrios Savva，处理为 Jarod Guest。其资产按 [Poly Haven 许可说明](https://polyhaven.com/license) 采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 发布。

使用的文件为 [8K Radiance HDR](https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/8k/quarry_cloudy_8k.hdr)，大小 98,529,747 字节。可通过 [资产文件接口](https://api.polyhaven.com/files/quarry_cloudy) 核对。原文件的 SHA-256 为 `60238da6a9a28093a06cbf3df0048262ef34ef59fd0e1874ee9385d8168a6d66`。

游戏运行时只加载随包资源。天空采样从原图约 23° 仰角以上开始，避开采石场地面。反射贴图的下半球按本场景的岩岸和海面色彩程序化生成。低云、谷雾与远山均由项目代码生成。参考视频用于镜头、色彩和动态对照，画面没有作为游戏背景贴图使用。

## 实现与边界

| 图层 | 主要文件 | 做法 |
| --- | --- | --- |
| 高层云 | `stratus*.webp`、`valley.hdr` | 对数编码上半球 HDR 辐射亮度。在片元着色器内解码为线性颜色，按日光方向调制。低分辨率 HDR 贴图经 Three.js PMREM 用于车体、骑手等表面的环境反射。 |
| 低层积云 | `bank*.webp`、`scripts/atmosphere-cloudbank.cpp` | 在 768 × 768 × 116 体素内建立带细胞噪声侵蚀的密度场。离线沿太阳方向和三个天光方向估计遮蔽，再沿观察射线积分。RGB 分别存不透明度、预乘日光和预乘天光。运行时按 8.8 km 半径的近似圆柱求交，产生与上层天空不同的视差和风移。 |
| 峡谷薄雾 | `src/world/atmosphere-mist.js` | 每团椭球雾由面向观察方向的多层截面组成。在三维噪声场取样，以太阳方向上的密度差近似自遮蔽。各截面通过场景深度测试，岩壁可遮住雾团的后半段。由一个实例批次绘制可见雾团。 |
| 远山 | `src/world/atmosphere-headlands.js` | 两重独立网格位于起点半径约 3.46 km 和 4.06 km 处，分别用坡向、海拔和视距控制光照与雾。右侧留出面海视线。 |

低云的光学积分预先完成，运行时云形随风平移，云内不会实时演化出新的对流结构。谷雾只在有限截面取样，低画质下与近距离岩壁相交时过渡更粗。海天线的俯角和云岸颜色经过艺术调整。

| 画质 | 高云分辨率 | 低云分辨率 | 每团雾截面 | 天空静态资源传输前字节数 |
| --- | --- | --- | --- | ---: |
| 高 | 6144 × 1536 | 6144 × 512 | 10 | 2,363,135 |
| 中 | 3072 × 768 | 3072 × 256 | 7 | 1,159,291 |
| 低 | 3072 × 768 | 3072 × 256 | 4 | 1,159,291 |

字节数包含共享的 512 × 256 环境反射 HDR，未包含 GPU 解码占用和材质程序。缺少浮点颜色缓冲的设备会改用 384 × 512、117,504 字节的 `valley-ldr.webp`。它保留相同的 CubeUV 预过滤层级，亮度除以 6 后以 sRGB 写入无损 WebP，采样时由 GPU 还原线性颜色，环境光强度补偿 6 倍。单文件离线版同时携带两份贴图。

## 重建资源

已提供可直接运行的贴图。重新烘焙时，在项目根目录安装 npm 依赖并准备 C++17 编译器、libwebp 的 `cwebp` 及 Bash。默认命令会下载上述 CC0 源文件并核对校验值。

```bash
bash scripts/atmosphere-rebuild.sh
```

指定已有的 HDR 路径和输出目录即可离线重建并比较差异。

```bash
bash scripts/atmosphere-rebuild.sh /path/to/quarry_cloudy_8k.hdr /tmp/sky-test
diff -qr -x valley-ldr.webp public/assets/sky /tmp/sky-test
```

本机用 Apple Clang 17、Node 22 和 cwebp 1.6.0 重建后，上述五个文件逐字节相同。不同编译器的快速浮点运算或压缩器版本可能产生少量差异。

若更换了 `public/assets/sky/valley.hdr`，在支持 `EXT_color_buffer_float` 的设备上启动开发服务并运行 `node scripts/atmosphere-prefilter.mjs`。这个独立步骤使用 Three.js r180 的 PMREMGenerator 烘焙第六个文件 `valley-ldr.webp`。脚本检查峰值、纹理尺寸和压缩后逐字节回读，生成时需要 Playwright 和启用 WebGL 2 的浏览器。若改用更亮的源图，需要同时调整缩放因子和游戏中的补偿倍数。

## 分层检查

运行开发服务后可打开 [独立气氛场景](http://127.0.0.1:5173/qa/art/atmosphere.html)，通过查询参数 `s`、`t`、`pitch`、`yaw` 与 `quality` 改变沿途位置、时间、相机角度与画质。加上 `clear` 可去掉局部薄雾，`isolated` 可去掉海面，便于查看远山和天际线。

```bash
node scripts/atmosphere-check.mjs
```

脚本检查推进时间后云景变化、回到同一时间的确定性、WebGL 错误、绘制调用与资源释放。性能测试使用独立场景，包含天空、两层山体与 32 组局部雾，不包含骑行地形、海面、角色、游戏逻辑与全套后处理。在一次预热后测量 7 批各 20 帧，包含半浮点渲染目标、输出色调映射和每批末尾一次像素回读。统计值为各批次的平均每帧毫秒数的中位数，只适合模块内比较。完整游戏帧率和真机移动端性能应单独测试。

Apple M3 Pro 上用 Chrome 无头模式和 ANGLE Metal 做了两次独立测试。三档均为 3 次场景绘制调用，色调映射单独计算。WebGL 报错为 0，释放后场景中剩余对象为 0。

| 画质和视口 | 场景三角形 | 首次测试每帧耗时 | 复测每帧耗时 |
| --- | ---: | ---: | ---: |
| 高，1440 × 900 | 44,432 | 0.855 ms | 0.990 ms |
| 中，1280 × 720 | 32,224 | 0.755 ms | 0.620 ms |
| 低，430 × 932 | 14,290 | 0.475 ms | 0.585 ms |

用 `node scripts/atmosphere-check.mjs --capture` 可在测试结束后对集成场景追加截图。截图将写入 `qa/art/atmosphere-{final,wide,portrait}-*.png`，分别使用 900 × 900 高画质、1280 × 720 中画质及 430 × 932 低画质，以 0、151、820、1270 米四处视点检查云底逆光、海天线、雾与山体的遮挡关系。截图使用固定测试镜头，未模拟玩家输入。
