# 桌游视觉素材来源

下载日期：2026-07-22。网页运行只引用 `optimized/`，`source/` 保留原始 2K Diffuse 便于重新裁切。

Poly Haven 明确将站内资产以 CC0 发布，可修改、再分发和用于商业项目：<https://polyhaven.com/license>。

| 优化文件 | 原始来源 | 处理 | 实际用途 |
| --- | --- | --- | --- |
| `optimized/fine_grained_wood-diffuse-2k.webp` | [Fine Grained Wood](https://polyhaven.com/a/fine_grained_wood)，CC0 | 2K JPG 转 WebP quality 82 | 斗地主木质桌沿、旧牌盒、房间木牌 |
| `optimized/velour_velvet-diffuse-2k.webp` | [Velour Velvet](https://polyhaven.com/a/velour_velvet)，CC0 | 2K JPG 转 WebP quality 82 | 阿瓦隆座椅与牌盒内衬，小面积使用 |
| `optimized/dark_wood-diffuse-2k.webp` | [Dark Wood](https://polyhaven.com/a/dark_wood)，CC0 | 2K JPG 转 WebP quality 82 | 公共会所展柜、桌沿、黄铜铭牌衬底 |
| `optimized/dark_planks-diffuse-2k.webp` | [Dark Planks](https://polyhaven.com/a/dark_planks)，CC0 | 2K JPG 转 WebP quality 82 | 茶楼和酒馆远景墙板，不用于牌面区域 |

## 摄影构图参考（不直接打包进前端）

- [复古游戏室](https://unsplash.com/photos/a-green-pool-table-in-a-room-with-pictures-on-the-wall-1pe1yggbxJw)
- [木质游戏室](https://unsplash.com/photos/pool-table-in-a-room-with-wood-ceiling-and-sofa-FtoTc6zKx2c)
- [暖光酒吧内景](https://unsplash.com/photos/wooden-table-and-chairs-with-patterned-floor-NOp89SAoEHk)
- [石砌修道院房间](https://www.pexels.com/photo/ascetic-monastery-room-with-arched-stone-walls-19976036/)
- [中世纪烛光石台](https://www.pexels.com/photo/medieval-stone-altar-with-lighted-candles-8720855/)

这些摄影图只用于构图、真实光源和材质尺度参考，避免把色温不同的照片拼在同一游戏场景中。

## GPT Image 原创场景

生成日期：2026-07-22。均为无文字、无 Logo、无人物的 16:9 场景，PNG 原稿与 WebP 运行版同时保留。

| 运行文件 | 用途 | 处理记录 |
| --- | --- | --- |
| `scenes/club-lobby-v1.webp` | 登录、大厅和赛前房间公共会所远景 | 生成后验看；五个入口均可辨识，中央与左下保留 UI 空间 |
| `scenes/dou-teahouse-v1.webp` | 斗地主雨夜茶楼 | 生成后验看；三人木桌与中央操作区完整 |
| `scenes/uno-rec-room-v1.webp` | UNO 复古娱乐室 | 初稿误生成空白牌堆和印刷色环，二次局部编辑移除后接入 |
| `scenes/avalon-hall-v1.webp` | 阿瓦隆圆桌议事厅 | 生成后验看；十座位与中央仪式区完整 |
| `scenes/spy-room-v1.webp` | 谁是卧底观察室 | 生成后验看；环形座席、发言台与实体票箱完整 |
| `scenes/liar-cellar-v1.webp` | 骗子酒馆地下室 | 生成后验看；声明区、牌堆区和左轮 UI 区域均留空 |

运行版由 PNG 原稿通过 FFmpeg `libwebp quality 86` 转换；长边不超过生成原图，不做拉伸。

## GPT Image 原创透明道具

生成日期：2026-07-22。原稿采用纯色 chroma 背景，使用项目外置的 `remove_chroma_key.py` 软边去底并经人工验看；运行版转换为带 alpha 的 WebP quality 88。原始 chroma 图保存在 `source/props/`，透明 PNG 与运行 WebP 保存在 `props/`。

| 运行文件 | 用途 |
| --- | --- |
| `props/dou-landlord-plaque-v1.webp` | 斗地主地主身份木牌 |
| `props/uno-color-ring-v1.webp` | UNO 当前颜色实体灯环 |
| `props/avalon-crown-v1.webp` | 阿瓦隆队长标记 |
| `props/avalon-envelope-v1.webp` | 阿瓦隆身份信封与仪式道具 |
| `props/spy-ballot-box-v1.webp` | 谁是卧底实体票箱 |
| `props/liar-cylinder-v1.webp` | 骗子酒馆六槽机械弹巢 |

全部为无 Logo、无商业牌面、无人物的原创资产。
