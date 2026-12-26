import { spawn } from 'node:child_process';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import puppeteer from 'file:///D:/Cache/npm_Data/npm_cache/_npx/052544e23f86e336/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';

const phase=process.argv[2];
if(!['before-complete','after'].includes(phase))throw new Error('Pass either before or after.');
const root='D:/Cache/Pycharm_Data/ai_fight';
const destination=resolve(root,'visual-comparison-cyberpunk',phase);
await mkdir(destination,{recursive:true});
const scenes=[
  {time:10.8,id:'impact',name:'冲锋 · 震荡冲击'},
  {time:21.5,id:'emp',name:'超频 · 电磁脉冲'},
  {time:23.9,id:'phase-shield',name:'相位跃迁 · 协同护盾'},
  {time:29.3,id:'ordnance',name:'战场道具 · 导弹与爆破'},
  {time:34.7,id:'terrain',name:'战场地形 · 熔火区域'},
];
for(const scene of scenes){
 const target=resolve(destination,scene.id+'-'+phase+'.png');
 try{await access(target);throw new Error('Refusing to overwrite an existing comparison frame: '+target)}catch(error){if(error.code!=='ENOENT')throw error}
}
const env={...process.env,PORT:'4173'};
const server=spawn(process.execPath,['scripts/dev-server.mjs'],{cwd:root,env,stdio:'ignore',windowsHide:true});
let browser;
try{
 let ready=false;
 for(let attempt=0;attempt<80;attempt++){
  try{const response=await fetch('http://127.0.0.1:4173');if(response.ok){ready=true;break}}catch{}
  if(server.exitCode!==null)throw new Error('Local dev server exited with code '+server.exitCode);
  await delay(100);
 }
 if(!ready)throw new Error('Could not start the local game preview.');
 browser=await puppeteer.launch({
  executablePath:process.env.HYPERFRAMES_BROWSER_PATH||'C:/Users/huang/AppData/Local/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe',
  headless:'shell',timeout:20000,
  args:['--disable-gpu','--disable-background-networking','--no-first-run','--disable-extensions'],
 });
 const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',message=>{if(message.type()==='error')errors.push(message.text())});
 await page.setRequestInterception(true);
 page.on('request',request=>{const url=new URL(request.url());if(url.pathname==='/promo/items.png')return request.continue({url:'http://127.0.0.1:4173/items.png'});return request.continue()});
 await page.goto('http://127.0.0.1:4173/promo/scene.html',{waitUntil:'load',timeout:20000});
 await page.waitForFunction(()=>typeof window.seek==='function',{timeout:20000});
 for(const scene of scenes){
  await page.evaluate(time=>window.seek(time),scene.time);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const target=resolve(destination,scene.id+'-'+phase+'.png');
  const image=await page.screenshot({type:'png',fullPage:false,omitBackground:false});
  await writeFile(target,image,{flag:'wx'});
 }
 if(errors.length)throw new Error('Preview reported browser errors: '+errors.slice(0,8).join(' | '));
 await writeFile(resolve(destination,'scenes.json'),JSON.stringify({phase,width:1920,height:1080,fps:24,seedFormula:'417 + shotIndex * 97',scenes},null,2),{flag:'wx'});
 process.stdout.write(phase+': captured '+scenes.length+' deterministic 1920x1080 comparison frames.\n');
}finally{
 if(browser)await browser.close();
 if(server.exitCode===null){server.kill();await new Promise(resolve=>{server.once('exit',resolve);setTimeout(resolve,5000).unref()})}
}
