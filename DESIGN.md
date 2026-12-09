---
world: nightline-compartment
seededFrom: concept-seed direction roll (operate mode), assigned candidate 7
---

# 设计系统 · 夜行列车包厢 Nightline Compartment

本文件记录 boardgame-club 俱乐部界面（`/auth`、`/lobby`、`/friends`、`/join`、`/room/*`、`/play/*`）当前的视觉世界。落地页 `/`（封面：熔岩影像 + 衬线大标题）由产品方钉住保留，不在本系统内；系统从登录后开始接管。

## 世界

深夜，一列行驶中的绿皮夜车。每局牌是包厢里的一桌：车窗、黄铜台灯、酒红坐垫、印朱封蜡。界面里没有一处照片——所有"场景"由 SVG 线稿与 CSS 绘制：墨线勾形、SVG pattern 排线做灰调、颜色半透明地落在线内。

签名动作两枚：
- **席位灯**：每个参与者是一盏铺位灯。未准备 = 熄着的灯座；已准备 = 逐个点亮的暖光；对局中 = 稳定亮灯。房间座位、对局座位、好友状态共用这套语言。
- **车次号牌**：房间码永远以单个字符的展示字体宽字距呈现（`HRCJUT`），像老火车的车次牌。查询入口同样制成车次号牌 + 箭头按钮。

## 色彩

由夜蓝墨拥有画面，黄铜台灯是唯一暖光源，印朱只做语义强调（房主/叫庄/危险）。深色来自使用场景：夜局、车内、一盏灯。

| 角色 | 值 | 用途 |
|---|---|---|
| `ink` / `ink-deep` | `#0D151F` / `#080E15` | 地面、页底 |
| `walnut` / `walnut-light` | `#16222F` / `#1F2E3D` | 面板、桌面、票面 |
| `stone` / `stone-dark` | `#3A4E63` / `#111C28` | 边框、弱面 |
| `brass` / `brass-bright` / `brass-dim` | `#D8A944` / `#F2CB6B` / `#966F2A` | 台灯、强调、主操作 |
| `parchment` / `parchment-dim` | `#F0E7D4` / `#A9B4C2` | 正文 / 次级文字 |
| `candle` | `#FFE9B8` | 灯光芯、亮文字 |
| `vermilion` | `#B4372B` | 房主、叫庄、危险、封蜡 |
| `glass` | `#2E4A3D` | 次级面、玻璃绿 |

五款游戏沿用同一节车厢，只换灯的色温和桌巾：斗地主=茶楼车厢（黄铜）、UNO=派对车厢（暖黄）、阿瓦隆=议事车厢（月蓝）、谁是卧底=观察车厢（纸白）、骗子酒馆=酒馆车厢（琥珀）。

## 字体

- 展示字：`ZCOOL XiaoWei`（自托管子集，660 字形，`public/assets/fonts/display-zh.woff2`，142KB），用于大标题、游戏名、车次号、票头。子集化自 Google Fonts 全量 TTF，字形表见 `.retired/font-subset-chars.txt`（若文案新增展示字需重新子集化）。
- 正文：系统中文栈 `PingFang SC / Microsoft YaHei / Noto Sans SC`。
- 拉丁副标：封面沿用 Playfair Display；界面内不用拉丁装饰字。

## 组件语言

- 面板：4px 小圆角、1px 黄铜细边、顶上一盏台灯的径向暖光，无毛玻璃、无渐变文字。
- 牌桌：椭圆/大圆角桌巾（`#24374E→#14202D`）+ 黄铜压边双线 + 内阴影，全部 CSS。
- 图标：`lucide-react` 统一 1.8 描边，无 emoji、无 Unicode 符号顶替图标。
- 动效：一次编排好的入场（`gsap` stagger，`prefers-reduced-motion` 避开）；悬停只改边框与阴影。

## 资源与出处

全部场景、道具、纹理为代码绘制或本仓库脚本确定性生成：
- `scripts/gen-assets.mjs` 生成的 SVG 桌纹（`public/assets/generated/textures/**`，清单见 `public/assets/generated/ASSET-MANIFEST.json`，原创许可 `original-generated`）；音效为 WebAudio 实时合成，不发行 WAV 文件
- `src/components/TrainScenes.tsx` 五节车厢车窗线稿、`src/components/WagonProps.tsx` 六个包厢道具，均为手写 SVG
- CSS 纹理为内联 SVG data-URI（木纹/桌巾/石砖/排线四枚）
- 字体为 Google Fonts 开源字体（SIL OFL），本地子集化后自托管

退役资产（不再部署，留存在 `.retired-assets/` 与 git 历史）：AI 生成的场景照片、props 位图、2k PBR 贴图、旧皮革世界 CSS、未被引用的 materials SVG。 retiring 使 `public/` 从 6.9MB 降到 336KB，`dist/` 从 7.5MB 降到 1.1MB。

## 构建分包

`vite.config.ts` 将第三方拆为 `vendor-react`（框架）、`vendor-state`（zustand）、`vendor-motion`（gsap，仅游戏路径加载）、`vendor`（其余），应用代码变动不再冲刷框架缓存。静态资源由服务端 `express.static` 带 `maxAge=1y, immutable`，`index.html` 走 `no-cache`。

## 质量基线

- 正文对比度 ≥4.5:1（`parchment-dim` 提亮到 `#A9B4C2`，移除 30/40% 透明度文字层）
- 触达区域 ≥44px（`touch-target`）
- `prefers-reduced-motion` 下 gsap 编排整体跳过
- 键盘焦点：全局 2px 黄铜 `focus-visible` 描边