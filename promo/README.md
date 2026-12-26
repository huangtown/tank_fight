# 宣传片源文件

宣传片通过项目本身的 `simulation.mjs` 和 `canvas-renderer.mjs` 生成战斗画面，使用 1920×1080、24 fps、40.5 秒的横屏规格。电影感特效版以真实战斗技能、战场道具和地形机制为核心，并加上局部冲击推镜、横向闪光与电影遮幅。

电影感特效版使用本机 `D:\Thought_IO\WorkProject\自媒体\audio\manasha-original-preview.m4a`。按 Manasha 工程设置循环 0–7.2 秒片段，并为片尾淡出。`make-score.py` 保留为无需音乐文件时的原创合成配乐方案。

## 重新渲染

1. 在项目根目录启动本地服务器 `npm run dev`。
2. 运行 `node promo/start-browser.mjs`，启动独立的无窗口 Edge 渲染实例。
3. 使用本机 Manasha 文件将 0–7.2 秒片段循环到 40.5 秒，输出 WAV。若没有本机曲目，可运行 `python promo/make-score.py <输出配乐.wav>`。
4. 运行 `node promo/render-film.mjs <成片目录> <输出配乐.wav> [输出文件名.mp4]`。
5. 运行 `python promo/make-contact.py <成片.mp4> <成片目录>`，抽取关键帧并制作联系表。

停止独立 Edge 渲染实例时运行 `node promo/stop-browser.mjs`。

`scene.mjs` 保存镜头时间、地图、坦克和字幕配置。输出视频和联系表按次保存到独立成片目录。
