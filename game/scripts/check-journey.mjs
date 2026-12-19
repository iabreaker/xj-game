// 在独立临时副本里使用界面按钮，不注入玩家数据，不复用桌面浏览器。
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, cpSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const chrome=[process.env.XJ_CHROME,'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome',
  '/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(x=>x&&existsSync(x));
if(!chrome)throw Error('请设置 XJ_CHROME');
async function play(route){
  const pause=()=>new Promise(r=>setTimeout(r,60));
  const byText=s=>[...document.querySelectorAll('button')].find(b=>b.innerText.trim().startsWith(s));
  const byId=id=>document.querySelector('[data-action="'+id+'"]');
  let last='',count=0;
  async function click(id){
    last=id;
    const area=document.querySelector('[data-offers~="'+id+'"]');
    if(!byId(id)&&area){area.click();await pause();}
    const b=byId(id)??byText(id);
    if(!b||b.disabled)throw Error('缺按钮 '+id);
    b.scrollIntoView({block:'center'});
    const r=b.getBoundingClientRect();
    if(!r.width||!r.height||r.left<0||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1)
      throw Error('按钮越界 '+JSON.stringify(r.toJSON()));
    if(!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))throw Error('按钮遮挡 '+id);
    b.click();count++;await pause();
    if(document.querySelector('dialog[open]')){
      if(id==='gift'||id==='forge'){
        document.querySelector('[data-back]').click();await pause();
        if(!byId(id)||document.querySelector('dialog[open]'))throw Error('取消未生效 '+id);
        byId(id).click();await pause();
      }
      const ok=document.querySelector('dialog[open] [data-confirm]');
      const box=ok.getBoundingClientRect();
      if(!ok.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)))throw Error('确认窗口遮挡');
      ok.click();count++;await pause();
    }
  }
  const sequence=async s=>{for(const id of s.split(' '))await click(id);};
  const settle=async()=>{
    for(let i=0;i<16;i++){
      if(byId('attend'))await click('attend');
      else if(byId('resume'))await click('resume');
      else return;
    }
    throw Error('行程未结束');
  };
  const finish=msg=>{parent.postMessage(msg,'*');};
  try{
    await pause();
    await click('开始修仙');
    const name=document.querySelector('input');
    name.value='问舟';name.dispatchEvent(new Event('input',{bubbles:true}));
    await click('踏入仙途');
    if(byText('确认推演'))await click('确认推演');
    await sequence('cover years tie men seal test promise breathe finish yard learn arrow fruit tracks arrows scout stone fight flash volley');
    await sequence('标题 继续修仙 drop trade harvest');await settle();
    await sequence('gift next');await settle();await click('full');await settle();
    await sequence('open account');
    if(document.querySelectorAll('.choices > button').length>7)throw Error('分区行动过多');
    if(route==='sky')await sequence('buySky resume');
    else {
      await click('waitRiver');await settle();
      if(route==='buy'){await click('escort');await settle();await sequence('buyRiver resume');}
      else {await sequence('favorBoat bay dawn gather');await settle();}
    }
    await settle();await click(route==='sky'?'bindSky':'bindRiver');
    for(let i=0;i<2&&byId('close');i++){await click('close');await settle();}
    await click('epilogue');
    for(const step of ['chart','raid ward channel counter','sealTrial']){
      await click('trainGate');await settle();await sequence(step);
    }
    await sequence('book dew');await settle();await sequence('fire usePill short one 标题 继续修仙');await settle();
    await sequence(route==='sky'?'release gatherQi release':'gatherQi release gatherQi');
    await sequence('forge after 标题 继续修仙');
    const expected=route==='sky'?'清元风':'浩瀚海';
    if(!document.body.innerText.includes('仙基初成 · '+expected)||byId('forge')||byId('after'))throw Error('终档不符');
    await sequence('enterPass '+(route==='gather'?'bank':'ridge'));
    await click(route==='sky'?'turnWind':'stillWater');await settle();
    await click('tend');await settle();
    await click(route==='sky'?'rescue':'repair');
    await click('tend');await settle();
    await sequence('siege brace drive 标题 继续修仙 releaseArt');
    if(byId('siege')||byId('drive'))throw Error('战斗结算异常');
    await click('tend');await settle();
    await click(route==='buy'?'beacon':'inscribe');
    await click('tendOne');await settle();
    await click('tend');await settle();
    await sequence('sealPass 标题 继续修仙');
    if(!document.body.innerText.includes('筑基巅峰 · 望月有守')||byId('sealPass')||byId('tend'))throw Error('筑基巅峰未保留');
    finish('PASS 筑基巅峰 '+innerWidth+'px '+route+' '+count+' clicks '+expected);
  }catch(e){finish('FAIL '+last+' '+e.message+' '+document.body.innerText.slice(0,380));}
}
for(const [route,width,height] of [['sky',390,844],['gather',1366,850],['buy',360,740]]){
  const dir=mkdtempSync(join(process.cwd(),'.e2e-journey-'));
  try{
    cpSync('dist-offline',join(dir,'build'),{recursive:true});
    const file=join(dir,'build','index.html');
    const data=readFileSync(file,'utf8');
    writeFileSync(file,data+'<script>window.addEventListener("load",()=>('+play.toString()+')("'+route+'"))</script>');
    // 桌面 Chrome 会强制设置窗口最小宽度。用固定视口检查实际布局尺寸。
    const frame=join(dir,'viewport.html');
    writeFileSync(frame,'<body style="margin:0"><script>window.onmessage=e=>document.body.textContent="RESULT["+e.data+"]END"</script><iframe style="border:none" width="'+width+'" height="'+height+'" src="build/index.html"></iframe>');
    const output=execFileSync(chrome,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
      '--user-data-dir='+join(dir,'profile'),'--window-size=1560,1100','--virtual-time-budget=18000','--dump-dom',
      pathToFileURL(frame).href],{windowsHide:true,encoding:'utf8',maxBuffer:32*1024*1024,timeout:60000,stdio:['ignore','pipe','ignore']});
    const result=output.match(/RESULT\[((?:PASS|FAIL)[\s\S]*?)\]END/)?.[1];
    console.log(result||'页面探针没有返回');
    if(!result?.startsWith('PASS')||!result.includes(' '+width+'px '))process.exitCode=1;
  }finally{rmSync(dir,{recursive:true,force:true,maxRetries:3});}
}
