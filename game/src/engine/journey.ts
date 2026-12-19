import type { Prologue } from './wangyue';
import { usePlayerStore } from '../stores/player';
import { useTimeStore } from '../stores/time';
import { freshFight, moves, resolve, type Fight } from './ambush';
import { getNPCRuntimes } from './npc_ai';
import { cardMetaOf } from '../data/npc_cards';
import { CULT_GATES } from '../data/realms';

type Player = ReturnType<typeof usePlayerStore>;
export type Journey = {
  stage:'ask'|'hill'|'battle'|'reward'|'home'|'training'|'forge'|'end';
  turns:number; report:string; failures:number; fight?:Fight;
  fruit?:boolean; trail?:boolean; arrows?:boolean; stone?:boolean; armor?:boolean;
  outcome?:'protected'|'hurt'|'delegate'|'guard';
  history:string[];
};
export function beginJourney(): Journey {
  return {stage:'ask',turns:0,report:'',failures:0,history:[]};
}
export function validJourney(j:Journey,year:number) {
  const f=j.fight;
  return ['ask','hill','battle','reward','home','training','forge','end'].includes(j.stage)
    && Number.isSafeInteger(j.turns) && j.turns>=0 && year===8+Math.floor(j.turns/4)
    && Number.isSafeInteger(j.failures) && j.failures>=0
    && typeof j.report==='string' && Array.isArray(j.history) && j.history.every(s=>typeof s==='string')
    && (j.stage==='battle' ? !!f && f.hp>0 && f.hp<=80 && f.snake>0 && f.snake<=60
       && f.mana>=0 && f.mana<=50 && [0,1].includes(f.cd) && [0,1,2].includes(f.bait)
       && Number.isInteger(f.turn) && f.turn>0 && Number.isInteger(f.slope) && f.slope>=0 : !f)
    && (['ask','hill','battle'].includes(j.stage) ? !j.outcome : ['protected','hurt','delegate','guard'].includes(j.outcome||''));
}

type Action = {id:string; label:string; hint:string; run:()=>void; disabled:boolean};
export function journeyView(p:Player, c:Prologue, j:Journey) {
  const actions:Action[]=[];
  const add=(id:string,label:string,hint:string,run:()=>void,cost=0,blocked=false)=>{
    actions.push({id,label,hint:(cost?'行动力 −'+cost+' · ':'')+hint,disabled:p.ap<cost||blocked,
      run:()=>{ p.ap-=cost; run(); }});
  };
  const tell=(s:string)=>{j.report=s; j.history.push('第'+p.year+'年 · '+s);p.addLog(s,'main');};
  let title='',place='',story='';
  const finish=(result:Journey['outcome'],report:string)=>{
    j.outcome=result;
    delete j.fight;
    j.stage='reward';
    if(result==='protected') p.adjustNPCRelation('li_tongya',5);
    tell(report);
  };
  if(j.stage==='ask'){
    title='三日长梦'; place='李宅 · 正院';
    story=j.fruit?'「我只摘了一颗。醒来时，娘说我足足睡了三天。」':'秋阳摊开手，红汁已经干在指缝里。';
    if(!j.fruit) add('fruit','上山后吃过什么？','问清异状的来历',()=>{j.fruit=true;});
    if(!j.trail) add('tree','还记得是哪棵树吗？','打听伏击位置',()=>{j.trail=true;tell('榕树背靠坡壁，荆棘后有青石。');});
    add('tracks',j.fruit||j.trail?'循迹上山':'请项平问路，带队上山','秋阳留在家中',()=>{j.stage='hill';});
  }
  if(j.stage==='hill'){
    title='榕下黑雾'; place='后山 · 石坡';
    story='金光把蛇头打偏，树皮焦黑一片。长虫退回根下，鳞片只掉了几块。先把它引出树根，再压住蛇身或击破下颚。';
    if(!j.arrows) add('arrows','把金光附在箭上', (c.duty==='men'?'村丁搭手，免费 · ':'')+(c.demo==='arrow'?'试过的招式':'通崖示范')+' · 齐射可直接引离',()=>{j.arrows=true;},c.duty==='men'?0:1);
    if(!j.trail && c.river!=='path') add('scout','察看坡壁','枯叶下似有空洞',()=>{j.trail=true;});
    else if(!j.stone) add('stone','挖坑松石',(c.river==='path'?'识得小径，免费 · ':'')+'坡下首回合可落石',()=>{j.stone=true;},c.river==='path'?0:1);
    if(!j.armor) add('armor','赊一套护具','抵消村丁受伤 · 交差扣 5，保底收入降至 25，可接补差',()=>{j.armor=true;});
    add('fight','迎战长虫',j.stone?'引到坡下立即落石':'未备石 · 靠击破下颚取胜',()=>{j.stage='battle';j.fight=freshFight();j.report='';},1);
    if(!p.ap) add('rest','休整一季','行动力 +4',()=>{j.turns++;useTimeStore().season=j.turns%4;p.ap=4;});
    if(j.failures>=2) add('delegate','请通崖指挥','保全村丁，无个人战功',()=>finish('delegate','通崖命人松开绳索，青石封住蛇身。'));
    add('guard','留守山口','由族人迎敌，无个人战功',()=>finish('guard','你守住了山口，族人合力拿下长虫。'));
  }
  if(j.stage==='battle' && j.fight){
    const f=j.fight;
    title=f.turn===1?'昂首吐雾':!f.slope?'守住树根':j.stone&&f.slope===1?'此刻放石！':'下颚暴露';
    place='后山 · 第 '+f.turn+' 回合';
    story=f.turn===1?'黑雾正对村丁，厚鳞挡住了剑光。':!f.slope?'长虫盘在树上，得先把它诱下来。':'蛇尾横扫。还活着就会反击 16。';
    for(const [id,label,hint] of moves(f,!!j.arrows,!!j.stone)) add(id,label,hint,()=>{
      const n=resolve(f,id,!!j.armor);
      const report=f.turn+' 回合 · '+label+' · 生机 '+Math.max(0,n.hp)+' · 法力 '+n.mana;
      if(n.snake<=0) finish(n.hurt?'hurt':'protected',report+(n.hurt?' · 村丁受伤':' · 村丁无伤，通崖交情 +5'));
      else if(n.hp<=0) retreat(report+' · 败退，松石设伏或留法力打下颚。');
      else { j.fight=n; j.report=report; }
    });
    function retreat(msg:string){j.stage='hill';delete j.fight;j.failures++;tell(msg);}
    add('retreat','撤回整备','保留准备，下次出战重新扣点',()=>retreat('退出坡地，队伍重新集结。'));
  }
  if(j.stage==='reward'){
    title='山院初立'; place='后山 · 村宴';
    story='桌上摊着一张粗纸地图。许文山点着古道，族里却还需要有人守着新围的院墙。';
  }
  return {title,place,story,actions};
}

export function actJourney(p:Player,c:Prologue,action:string){
  if(!c.journey && !['fruit','tree','tracks'].includes(action)) return false;
  const j=c.journey??beginJourney();
  const choice=journeyView(p,c,j).actions.find(a=>a.id===action);
  if(!choice || choice.disabled) return false;
  choice.run();
  if(!c.journey) c.journey=j;
  return true;
}
