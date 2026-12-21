'use strict';

if (typeof window === 'object') {
  import('./src/app/game-app.mjs').catch(error => {
    const notice = document.getElementById('notice');
    if (notice) {
      notice.hidden = false;
      notice.textContent = '游戏模块未能加载，请通过 npm run dev 启动项目。';
    }
    console.error(error);
  });
}
