# 宣传片源文件

宣传片通过项目本身的 `simulation.mjs` 和 `canvas-renderer.mjs` 生成战斗画面，使用 1920×1080、24 fps、34 秒的横屏规格。配乐由 `make-score.py` 本地合成，没有引用外部音频素材。

## 重新渲染

1. 在项目根目录启动本地服务器 `npm run dev`。
2. 运行 `node promo/start-browser.mjs`，启动独立的无窗口 Edge 渲染实例。
3. 运行 `python promo/make-score.py <输出配乐.wav>`。
4. 运行 `node promo/render-film.mjs <成片目录> <输出配乐.wav> [输出文件名.mp4]`。
5. 运行 `python promo/make-contact.py <成片.mp4> <成片目录>`，抽取关键帧并制作联系表。

停止独立 Edge 渲染实例时运行 `node promo/stop-browser.mjs`。

`scene.mjs` 保存镜头时间、地图、坦克和字幕配置。输出视频和联系表按次保存到独立成片目录。
