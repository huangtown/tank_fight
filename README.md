# 走位吧，坦克！

这是一个面向 Steam 桌面发行逐步整理的 Canvas 2D 坦克竞技游戏项目。游戏代码按模拟、内容、渲染、音频、车库界面和主应用拆分，暂时不依赖第三方 npm 包。

## 当前玩法

- 8 种坦克，各自有独立血量、弹仓、移速、弹速、射速和伤害
- E 为坦克本命技能，Q 和 R 可从技能库中选择
- 反弹炮弹、战场道具、限时无限弹药、弹仓恢复、AI 队友和 15 台敌军
- 小型街巷、中型枢纽和大型峡谷三种地图，包含传送门、水路、草丛、减速带、火坑、毒池、泥地、冰面和风场
- 传送门支持坦克、普通炮弹、特殊炮弹、激光和电磁射线
- 草丛遮挡视线，命中反馈显示伤害数字，部署配置会自动保存在浏览器中
- 得分、击杀反馈和结果战绩，支持键盘、鼠标、标准手柄和触屏布局

## 开发环境

- Windows x64
- Node.js 20.19 或更新版本
- npm

启动内置的本地开发服务器

```powershell
npm run dev
```

然后在浏览器打开 `http://127.0.0.1:4173`。`index.html` 使用原生 ES modules，需要通过本地 HTTP 服务加载。

## 模块结构

- `src/core/game-engine.mjs` 提供确定性战斗模拟
- `src/core/simulation.mjs` 提供创建对局、逐帧模拟和结果摘要接口
- `src/content/catalog.mjs` 导出坦克、技能、道具和常量数据
- `src/render/canvas-renderer.mjs` 负责 Canvas 2D 渲染
- `src/audio/web-audio.mjs` 负责音效
- `src/ui/tank-garage.mjs` 负责选车、技能和部署界面
- `src/app/game-app.mjs` 负责页面状态、输入、HUD 和帧循环
- `src/main.mjs` 组装并启动浏览器应用
- `src/platform/save.mjs` 定义带版本号的存档数据结构
- 根目录的 `engine.js`、`renderer.js`、`sound.js` 和 `garage.js` 保留 Node CommonJS 兼容入口

## 检查

```powershell
npm run check
npm test
npm run stress
npm run verify
```

## 桌面发行进度

当前模块不依赖 DOM 的战斗核心。后续桌面化会增加 Electron 主进程和受限的 preload 接口，再实现用户目录存档、手柄支持、Windows 构建和 Steamworks 集成。
# tank_fight
