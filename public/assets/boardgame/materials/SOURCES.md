# 桌游材质素材清单

只接入本清单标明用途的文件；CatPaw 不负责重新检索或替换素材。

| 文件 | 用途 | 来源 / 许可 | 接入建议 |
| --- | --- | --- | --- |
| `dou-emerald-felt-generated-v1.png` | 斗地主中央绒面桌 | Codex ImageGen 原创，2026-07-19 | 用于 `.table-dou::before` 与 `.dou-play-area`；`background-size: 480px 480px`，叠加半透明深绿遮罩。 |
| `wood-table-worn-cc0-2k.jpg` | 骗子酒馆湿木桌、房间桌沿 | Poly Haven `wood_table_worn`，CC0：<https://polyhaven.com/a/wood_table_worn> | 用于 `.table-liar` 或桌沿伪元素；以深棕遮罩压暗，避免影响文字对比度。 |
| `rustic-stone-cc0-2k.jpg` | 阿瓦隆任务石板、圆桌外围石材 | Poly Haven `rustic_stone_wall_02`，CC0：<https://polyhaven.com/a/rustic_stone_wall_02> | 仅用于石质边框/任务板，不用于整页背景；加深灰蓝叠色。 |
| `dark-cherry-wood-cc0-2k.jpg` | 收藏馆展柜、房间桌沿、斗地主桌边 | Poly Haven `dark_wood`，CC0：<https://polyhaven.com/a/dark_wood> | 用于精致木质边框与桌沿，保持木纹水平，叠加轻微暗角。 |
| `deep-red-leather-cc0-2k.jpg` | 骗子酒馆座椅、风险区、收藏馆游戏盒内衬 | Poly Haven `leather_red_03`，CC0：<https://polyhaven.com/a/leather_red_03> | 用于小面积软皮表面；降低饱和度并确保文字对比度。 |
| `aged-parchment-generated-v1.png` | 登录邀请函、阿瓦隆私密信息、历史记录面板 | 用户在 GPT 网页生成，2026-07-19 | 用作内容卡内层，`background-size: 560px 560px`；叠加低透明白色以保证深色文字可读。 |
| `classic-card-back-generated-v1.png` | 斗地主与骗子酒馆的暗牌、牌堆背面 | 用户在 GPT 网页生成，2026-07-20 | 用于 `.playing-card.back`；卡片圆角裁切外侧深灰，`background-size: cover`，不拉伸。 |
| `uno-draw-pile-back-generated-v1.png` | UNO 抽牌堆、背面手牌 | 用户在 GPT 网页生成，2026-07-20 | 抽牌堆完整展示；手牌背面以 `background-position: center` 裁切中央四色旋涡，卡片圆角裁切浅灰外边。 |
| `dark-planks-cc0-2k.svg` | 斗地主茶楼墙面/桌沿细节 | 原创生成（CC0 等效），参照 Poly Haven `dark_planks`，2026-07-20 | 用于 `.scene-dou-bg` 远景墙面层与桌沿细节；512px 平铺，叠加暗色遮罩。 |
| `green-corduroy-cc0-2k.svg` | 斗地主绒面局部纹理补充 | 原创生成（CC0 等效），参照 Poly Haven `ribbed_corduroy`，2026-07-20 | 仅用于 `.table-dou::before` 局部叠加，不可替代主桌面可读性。 |
| `stone-brick-wall-cc0-2k.svg` | 阿瓦隆厅堂远景与石板边缘 | 原创生成（CC0 等效），参照 Poly Haven `stone_brick_wall_001`，2026-07-20 | 用于 `.scene-avalon-bg` 远景层与 `.table-avalon` 石质边缘。 |
| `dark-brick-wall-cc0-2k.svg` | 骗子酒馆远景渗水砖墙 | 原创生成（CC0 等效），参照 Poly Haven `dark_brick_wall`，2026-07-20 | 用于 `.scene-liar-bg` 远景砖墙层，以深棕遮罩压暗。 |
| `acoustic-panel-cc0-2k.svg` | 谁是卧底声学软包墙面 | 原创生成（CC0 等效），2026-07-20 | 用于 `.scene-spy-bg` 声学软包纹理层，512px 平铺。 |
| `checkerboard-floor-cc0-2k.svg` | UNO 复古娱乐室棋盘格地板 | 原创生成（CC0 等效），2026-07-20 | 用于 `.scene-uno-bg` 地板层，奶油白棋盘格作为低对比远景。 |

## 沉浸式视觉重构新增使用位置 (BG-FINAL-IMMERSIVE-VISUAL-20260720)

以下素材在沉浸式重构中被新增或扩展接入：

| 文件 | 新增使用位置 | 说明 |
| --- | --- | --- |
| `dark-planks-cc0-2k.svg` | `.scene-dou-bg` 增强远景层 | 增加细雨灯笼径向光、宣纸灯光环境光层 |
| `deep-red-leather-cc0-2k.jpg` | `.liar-seat-leather` 骗子酒馆红皮座椅 | 128px 平铺叠加暗红遮罩，用于全部座位背景 |
| `stone-brick-wall-cc0-2k.svg` | `.scene-avalon-bg` 增强远景 + `.table-avalon` 石质边缘 | 增加彩窗冷暖光（月光蓝+暖橙）与烛光径向光 |
| `dark-brick-wall-cc0-2k.svg` | `.scene-liar-bg` 增强远景 | 增加煤油灯光池、轻雾径向遮罩 |
| `acoustic-panel-cc0-2k.svg` | `.scene-spy-bg` 增强远景 | 增加暖白灯带顶部渐变、发言者聚光 |
| `checkerboard-floor-cc0-2k.svg` | `.scene-uno-bg` 增强远景 | 增加彩色派对灯、奶油白墙上半部 |
| `uno-draw-pile-back-generated-v1.png` | `.uno-opp-card` 对手暗牌 | `center 38%` 裁剪中心漩涡，当前玩家金色高亮 |
| `dou-emerald-felt-generated-v1.png` | `.table-dou::before` + `.dou-play-area` | 与 `green-corduroy-cc0-2k.svg` 叠加增强绒面质感 |

未新增素材文件；现有 14 份素材已覆盖全部五款游戏的远景、桌面、座位、牌背和私密信息需求。

## 质量规则

- 页面只加载 2K 以下的显示素材；不得将 PBR 的法线、粗糙度、8K 文件直接打入前端。
- 不适配当前游戏色彩或可读性的候选素材不保留；改由原创生成素材替代。
- 引用时使用绝对站点路径 `/assets/boardgame/materials/<文件名>`。
- 当前牌桌材质与两套牌背已齐；新增素材前先由 Codex 搜索、验图并登记。
- 所有新增 CSS 使用位置已在 `src/index.css` 末尾「沉浸式实体桌游视觉重构」区块中登记。
