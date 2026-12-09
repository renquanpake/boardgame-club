# 素材联系表

| 页面 | 素材 / 槽位 | 桌面裁切 | 平板 / 手机裁切 | 视觉层级 | 降级背景 |
| --- | --- | --- | --- | --- | --- |
| 登录 / 大厅 / 房间 | `scenes/club-lobby.webp`，全屏 | 16:9 center | 平板 center；手机 48% center | 远景 | `dark_wood` + 深褐遮罩 |
| 大厅五入口 | 五款场景缩略图，约 360×220 | 保留房间标志物 | 手机改横向入口列表 | 入口空间 | 对应游戏材质 |
| 斗地主 | `scenes/dou-teahouse.webp`，全屏 | 桌面中央留空 | 手机聚焦桌面下半部 | 远景 | `dark_planks` |
| 斗地主 | 木桌 / 牌堆 / 手牌 | UI 实体层 | 手机阶段式纵向 | 交互层 | `fine_grained_wood` |
| UNO | `scenes/uno-rec-room.webp`，全屏 | 圆桌中央留空 | 手机居中圆桌 | 远景 | 奶油墙 + 棋盘格材质 |
| UNO | 抽牌堆 / 弃牌堆 / 颜色灯环 | UI 实体层 | 手机按阶段重排 | 交互层 | 现有原创牌背 |
| 阿瓦隆 | `scenes/avalon-hall.webp`，全屏 | 圆桌仪式区留空 | 手机聚焦任务区 | 远景 | 石墙 + 绒布 |
| 谁是卧底 | `scenes/spy-room.webp`，全屏 | 环形座席与发言区 | 手机聚焦发言者 | 远景 | 声学墙板 |
| 骗子酒馆 | `scenes/liar-cellar.webp`，全屏 | 木桌与左轮区留空 | 手机聚焦声明与手牌 | 远景 | 暗木板 + 砖墙 |
| 快捷短语 | 已安装图标库图标 | 18–20px | 20–22px | 操作层 | 中文短语文本 |
| 斗地主 | `props/dou-landlord-plaque-v1.webp` | 132×48 槽位 | 手机随地主状态显示 | 道具层 | 文本地主标记 |
| UNO | `props/uno-color-ring-v1.webp` | 112–154px | 96–112px | 道具层 | 颜色文字与色值 |
| 阿瓦隆 | `props/avalon-crown-v1.webp`、`avalon-envelope-v1.webp` | 队长位与桌面右下 | 手机缩至 58–74px | 道具层 | 队长 Badge 与私密揭示按钮 |
| 谁是卧底 | `props/spy-ballot-box-v1.webp` | 发言台右下 | 手机 74px | 道具层 | 投票按钮 |
| 骗子酒馆 | `props/liar-cylinder-v1.webp` | 声明区左侧 82–112px | 手机 72px | 道具层 | 六槽风险刻度 |

所有主场景均不得承载真实牌面、玩家状态或按钮；这些必须留在响应式 UI 层中。
