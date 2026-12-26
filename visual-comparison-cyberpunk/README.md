# 游戏视觉 A/B 对照

本轮对照把原有 Canvas 渲染器与机械纪元渲染器同时应用于**同一个内存里的战斗状态**。每张图固定地图、随机种子、模拟帧、裁切位置和画幅。战斗机制没有因渲染升级而改变。

## 对比图

- [三种地图全景与机甲](contact-sheets/maps.png)
- [冲锋、震荡、镜面与维修](contact-sheets/skills-1.png)
- [快速装填、时光回溯、超频与齐射](contact-sheets/skills-2.png)
- [电磁脉冲、贯穿、跃迁与护盾](contact-sheets/skills-3.png)
- [冰霜领域与奥术爆裂](contact-sheets/skills-4.png)
- [激光、弹幕、导弹、弹片与传送弹道](contact-sheets/ordnance.png)
- [地图甲板、熔火与腐蚀区域](contact-sheets/terrain.png)
- [实际游戏运行画面](final/game.png)

每场景的独立 1920 × 1080 前后 PNG、对照帧信息和采集脚本位于 [完整逐帧资料](final/scenes.json)、[逐帧采集器](frames.mjs) 与本目录。六张联系图便于快速浏览。独立 PNG 保留大画幅细节。

## 改动位置

- [机械甲板、墙体、地形材质及环境动效](../src/render/arena.mjs)
- [技能冲击、EMP、电磁、护盾、跃迁、爆炸和弹片效果](../src/render/effects.mjs)
- [通用矢量绘制原语](../src/render/paint.mjs)
- [机甲、火炮、弹道、激光、补给及整合渲染](../src/render/canvas-renderer.mjs)

通过 `npm run verify`，18 项现有测试通过。另通过 `npm run stress` 的 72 组确定性战斗检查。
