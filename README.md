# 桌游收藏馆｜网页版多人桌游

一个前后端一体的网页版桌游项目：注册登录、加好友、开房间，和朋友们在线玩五款桌游。前端 React + Vite，后端 Express + WebSocket，JSON 文件存档，Docker 一键部署。

## 游戏

| 游戏 | 玩点 |
|---|---|
| 斗地主 | 3 人，叫地主、出牌规则校验、炸弹与王炸 |
| UNO（原创兼容版） | 2-8 人，108 张牌，跳过/反转/+2/万能牌 |
| 阿瓦隆 | 5-10 人，组队提案与任务投票 |
| 谁是卧底 | 4-8 人，描述词投票淘汰 |
| 骗子酒馆 | 2-4 人，俄罗斯轮盘赌式质疑 |

每款游戏都有服务端引擎（出牌合法性、身份信息都在服务端判定），前端拿到的是按用户过滤后的状态——卧底看不到平民的词，就像线下发牌一样。

## 技术栈

- 前端：React 18 + TypeScript + Vite + Tailwind CSS + Zustand + GSAP 动画
- 后端：Express 4 + ws（WebSocket），Node 20，tsx 直跑（无需构建）
- 存储：不依赖数据库，内存状态 + JSON 文件落盘（原子写入、防中途断电写坏）
- 部署：多阶段 Dockerfile + docker-compose（Express 同时吐 API 和前端静态页）+ nginx 反代 + 一键部署脚本
- 视觉：夜行列车包厢设计系统（见 DESIGN.md）——全部场景与道具为代码绘制的 SVG，字体本地自托管，静态资源 1 年强缓存

## 快速开始

开发模式（前后端一起热更新，前端 5174 端口，自动代理 API 到 3001）：

```bash
npm install
cd server && npm install && cd ..
npm start
```

然后访问 http://localhost:5174。

预置演示账号（密码都是 123456）：`alice` `bob` `charlie` `diana` `eve` `frank` `grace` `henry`，已互加好友，登任何一个都能看到好友列表。

生产模式：

```bash
npm run build
cd server && npm start
```

访问 http://localhost:3001，Express 同时提供 API、WebSocket 和前端页面。

## 测试

```bash
npm run test:typecheck        # 前端类型检查
npm run test:unit             # 149 个单元测试（游戏逻辑 + 组件）
npm run test:typecheck:server # 服务端类型检查
npm run test:server           # 23 个 API 测试（含重启后数据保留）
npm run test:integration      # 26 个集成测试（WebSocket 重连、战争迷雾隐私、机器人对战）
npm run test:e2e              # Playwright 端到端（需要 3001 后端 + 5174 dev 服务同时在线）
npm run test:all              # 以上全部一把跑
```

## 部署（VPS）

```bash
bash deploy.sh your-domain.com
```

脚本会装 Docker、构建并启动容器、配置 HTTPS。不传域名则走 HTTP 模式，本机访问 http://localhost:3001。容器把用户数据挂在命名卷 `boardgame-data` 上，重启不丢账号。

## 目录脉络

```text
src/                 前端（页面、Zustand store、API 适配器、演出动画）
  components/TrainScenes.tsx   五节车厢车窗线稿（SVG，无位图照片）
  components/WagonProps.tsx    包厢道具线稿（SVG）
  assets/fonts/                自托管展示字体（ZCOOL XiaoWei 子集）
server/src/          后端（Express 路由、WebSocket、游戏引擎、机器人、JSON 存档）
tests/               单元 / 服务端 / 集成 / e2e 四层测试
scripts/gen-assets.mjs  程序化生成音效与桌纹资源
public/assets/       生成的音效、桌纹 SVG 与字体（无照片素材）
```

Mock 适配器（`src/game-runtime/mockAdapter.ts`）让前端不依赖后端也能单独跑，端口文件在 `src/game-runtime/ports.ts`——页面只认接口，不关心背后是 Mock 还是真服务器。