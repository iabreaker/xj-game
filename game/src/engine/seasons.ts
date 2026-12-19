import { validPass, readyForStudy } from './guard_pass';
import type { PlayerState } from '../stores/types';
import type { usePlayerStore } from '../stores/player';
import { useTimeStore } from '../stores/time';
import { getNPCRuntimes } from './npc_ai';
import { cardMetaOf } from '../data/npc_cards';
import { CULT_GATES } from '../data/realms';
import { getGongfa } from '../data/gongfa';
import type { Journey } from './journey';

export type Player = ReturnType<typeof usePlayerStore>;
export const books={sky:getGongfa('gfa_xt_g84')!,river:getGongfa('gfa_kanshui_z1')!};
export const jobs={
  forge:'筑基闭关',steady:'温养',rest:'休整',train:'修炼',harvest:'等果熟',ripen:'等候第二批果熟',wait:'等候传法',escort:'古道护送',work:'补差',
  buySky:'托购小清灵气',buyRiver:'托购江中清气',boat:'备舟',gather:'候气',close:'闭关',
};
export type Plan={job:keyof typeof jobs; left:number; target?:number; elapsed?:number};
export interface SeasonState {
  event?:10|18|20|25; plan?:Plan; attendance?:string; riverBook?:boolean;
  task?:'trade'|'watch'; visited?:boolean; first?:number; second?:boolean;
  pill?:'kept'|'used'|'gift'; favor?:'boat'|'fruit'; opened?:boolean; account?:boolean;
  escorted?:boolean; worked?:boolean; boat?:boolean; bay?:boolean; dawn?:boolean;
  collected?:number; sky?:boolean; river?:boolean; path?:keyof typeof books;
  failed?:boolean; memory?:boolean; watch?:boolean; survey?:boolean; array?:boolean;
}

export function gate(p:PlayerState){ return CULT_GATES[p.realm]?.[p.minor]??0; }
export function done(p:PlayerState){
  return p.minor===CULT_GATES[p.realm]?.length-1 && p.xw===gate(p);
}
export const speed=(p:Player)=>Math.max(1,Math.floor(((p.realm===8?18:p.realm===7?12:6)+Math.min(2,Math.max(0,p.talent-2)))*p.injuryCultFactor()));
export function gain(p:Player,n:number) {
  if(done(p)) return;
  p.xw=Math.min(gate(p),p.xw+n);
  if(p.xw===gate(p) && !done(p)){p.minor++;p.xw=0;}
}
export function meditate(p:Player){
  if(!p.ap || done(p)) return;
  p.ap--;p.daoxing++;gain(p,speed(p));
}
export function chance(p:Player,j:Journey) {
  return j.failed?100:Math.min(95,50+5*books[j.path!].tier+5*p.talent);
}
export function bind(p:Player,j:Journey,path:'sky'|'river'){
  if(j.path || !done(p) || !j[path] || (path==='river'&&!j.riverBook))return;
  const book=books[path];
  j.path=path;j[path]=false;p.dao=book.dao;p.caiqi=true;
  // 只登记练气卷，取得筑基篇后才切换至完整功法。
  p.gongfa='wy_'+path;
  (p.gongfaLearned??=[]).push(p.gongfa);
  const r=Math.random();
  const fate=r<.001?'guo':r<.011?'man':r<.111?'po':r<.611?'lue':undefined;
  if(fate){p.mingshu=fate;p.mingshuDao=p.dao;}
}
export function nextSeason(p:Player,j:Journey) {
  const t=useTimeStore();
  j.turns++;
  t.season=j.turns%4;
  p.ap=Math.min(p.maxAp,p.ap+p.maxAp/2);
  if(t.season!==0)return;
  t.year=++p.year;p.age++;
  for(const rt of Object.values(getNPCRuntimes()!)){
    if(!rt.alive) continue;
    const meta=cardMetaOf(rt.id);
    rt.age=meta.birthYear===undefined?rt.age+1:Math.max(0,p.year-meta.birthYear);
    if(meta.deathYear===p.year) rt.alive=false;
  }
  const news:Record<number,[string,string]>={
    12:['we_3','远闻 · 族中已备礼，不另出钱。'],
    18:['we_18','黎泾山告急，族中传讯。'],
    19:['we_18b','战后清点舟车，山中急信渐少。'],
    20:['we_20','李木田故去。萧元思携江河一气诀与采气法来，抄本归入族库。'],
    25:['we_25','远闻 · 镜面自成一界。'],
  };
  const item=news[p.year];
  if(item && !(p.worldDeclsFired??=[]).includes(item[0])){
    p.worldDeclsFired.push(item[0]);j.history.push('第'+p.year+'年 · '+item[1]);
  }
  switch(p.year){
    case 10: if(j.first===undefined) j.event=10;break;
    case 18: j.event=18;break;
    case 20: j.riverBook=true;j.event=20;break;
    case 25: j.event=25;break;
  }
}

export function advance(p:Player,j:Journey,limit:number,tell:(s:string)=>void){
  const plan=j.plan;
  if(!plan||j.event)return;
  const {job,target}=plan;
  let used=0,cost=0,xw=0;
  while(plan.left>0 && used<limit && !j.event){
    nextSeason(p,j);
    used++;plan.left--;
    if(job==='train'){
      for(let i=0;i<p.maxAp/2 && !done(p) && p.minor<(target??99);i++){
        xw+=Math.min(gate(p)-p.xw,speed(p));
        meditate(p);cost++;
      }
      if(done(p)||p.minor>=(target??99)) plan.left=0;
    }
    if(job==='gather') j.collected=(j.collected??0)+1;
  }
  plan.elapsed=(plan.elapsed??0)+used;
  const log=jobs[job]+' · 本次 '+used+' 季'+(plan.elapsed>used?' · 累计 '+plan.elapsed+' 季':'')
    +(cost?' · 修为 +'+xw+' · 行动力 −'+cost:'');
  if(plan.left){tell(log+'，剩余 '+plan.left+' 季。');return;}
  delete j.plan;
  let result='';
  switch(job){
    case 'escort':p.lingshi+=10;j.escorted=true;result='护送完毕，收入 10 灵石。';break;
    case 'work':p.lingshi+=5;j.worked=true;result='补差入账 5 灵石。';break;
    case 'boat':j.boat=true;result='小舟已经系在渡口。';break;
    case 'buySky': case 'buyRiver':{
      const sky=job==='buySky';
      p.lingshi-=sky?30:50;j[sky?'sky':'river']=true;result='银货两讫，气已入袋。';break;
    }
    case 'gather':if(j.collected===20){j.river=true;result='十缕汇成一份江中清气。';}break;
    case 'steady':j.stability=Math.min(100,j.stability!+15);break;
    case 'close':
      if(!j.failed && Math.random()*100>=chance(p,j)){
        j.failed=true;result='行气岔开。已保留定气，下次闭关必成。';
      } else {
        p.realm=7;p.minor=p.xw=0;p.caiqi=false;p.updateMaxAp();
        result='气行周天，已入练气一层。';
      }
      break;
  }
  tell(log+'。'+result);
}

export function seasonsTo(p:Player,target:number){
  let actions=0;
  const gates=CULT_GATES[p.realm];
  for(let i=p.minor;i<Math.min(gates.length,target);i++){
    actions+=Math.ceil((gates[i]-(i===p.minor?p.xw:0))/speed(p));
  }
  return Math.ceil(actions/(p.maxAp/2));
}

function validPlan(p:PlayerState,j:Journey,plan:Plan){
  const {job,left,target}=plan;
  if(plan.elapsed!==undefined&&(!Number.isSafeInteger(plan.elapsed)||plan.elapsed<0))return false;
  if(typeof job!=='string'||!Number.isInteger(left)||left<1||left>180||j.duel)return false;
  const first=j.stage==='home' && p.realm===1;
  if(job==='train'){
    if(!Number.isInteger(target)||target! <= p.minor||done(p)||!!j.path&&first)return false;
    if(j.stage==='pass')return p.realm===8 && !!j.pass && readyForStudy(p.minor,j.pass) && target===p.minor+1;
    return first?target! <= 6:j.stage==='training' && target! <= (!j.chart?2:!j.cleared?5:9);
  }
  if(job==='forge')return j.stage==='forge'&&!!j.years&&left<=4*j.years&&j.step===0;
  if(job==='steady')return j.stage==='forge'&&!!j.years&&left===1&&j.step===3;
  if(!first)return false;
  if(job==='close')return !!j.path && done(p) && left<=4;
  if(j.path)return false;
  switch(job){
    case 'harvest': return j.first===undefined&&left+j.turns<=8;
    case 'ripen': return j.first!==undefined&&left+j.turns===j.first+20&&!j.second;
    case 'wait': return left+j.turns<=48 || j.first!==undefined&&left+j.turns<=j.first+20&&!j.second;
    case 'escort': return left<=2&&!j.escorted&&!!j.account;
    case 'work': return left<=4&&p.lingshi<30&&!!j.account;
    case 'buySky': return !j.sky&&left===1&&p.lingshi>=30&&!!j.account;
    case 'buyRiver': return !j.river&&left===1&&p.lingshi>=50&&!!j.account&&!!j.riverBook;
    case 'gather': return !!j.dawn&&!j.river&&left+(j.collected??0)<=20;
    default: return false;
  }
}

export function validProgress(p:PlayerState,j:Journey){
  if(![1,7,8].includes(p.realm)||!Number.isInteger(p.minor)||!gate(p)||!Number.isInteger(p.xw)||p.xw<0||p.xw>gate(p))return false;
  if(j.event!==undefined && (![10,18,20,25].includes(j.event)||j.event!==p.year))return false;
  if(j.plan && !validPlan(p,j,j.plan))return false;
  if(j.stage==='training'&&((p.minor>2&&!j.chart)||(p.minor>5&&!j.cleared)))return false;
  if(j.cleared && !j.chart || j.chart && !['bank','bridge'].includes(j.chart))return false;
  if(j.first!==undefined&&(!Number.isInteger(j.first)||j.first<8||j.first>j.turns||!j.pill))return false;
  if(j.account && (!j.opened||!j.pill) || j.favor && j.pill!=='gift')return false;
  if(j.riverBook && p.year<20 || j.boat&&!j.riverBook || j.bay&&!j.boat || j.dawn&&!j.bay)return false;
  if(j.collected!==undefined && (!Number.isInteger(j.collected)||j.collected<0||j.collected>20||!j.dawn))return false;
  if(j.path && (!j.account || j.path==='river'&&!j.riverBook || p.realm===1&&!done(p)))return false;
  if(j.plan?.job==='close' && (!j.path||p.realm!==1||!done(p)))return false;
  if(j.path && j.path!=='sky' && j.path!=='river')return false;
  if(j.path && (p.dao!==books[j.path].dao || !p.gongfaLearned?.includes('wy_'+j.path)))return false;
  if(!Number.isInteger(p.ap)||p.ap<0||p.ap>p.maxAp||p.maxAp!==({1:8,7:16,8:24} as Record<number,number>)[p.realm])return false;
  if(!Number.isInteger(p.lingshi)||p.lingshi<0)return false;
  if(p.gongfa!==(j.path?(j.book?books[j.path].id:'wy_'+j.path):'gfa_taiyin_y1')||!p.gongfaLearned?.includes(p.gongfa!))return false;
  if(p.realm!==8&&(j.pass||j.stage==='pass'||j.stage==='summit'))return false;
  if(j.book && !['forge','end','pass','summit'].includes(j.stage))return false;
  if(j.made && (!j.book||!j.dew))return false;
  if(p.suiyuanUsed && (!j.made || j.stage!=='forge'))return false;
  if(j.years && (![1,2,3].includes(j.years)||!j.made||(!p.suiyuanUsed && p.realm!==8)
    ||![0,1,2,3].includes(j.step??-1)||!Number.isInteger(j.stability)||j.stability!<0||j.stability!>100))return false;
  if(j.plan && ['forge','steady'].includes(j.plan.job) && !j.years)return false;
  if(p.realm===8)return !!j.path && !!j.years && !!j.book && j.stability===100 && j.step===3
    && p.xianji===books[j.path].target && p.xianjiSt===books[j.path].targetSt && validPass(p,j);
  if(p.xianji||p.xianjiSt)return false;
  if(p.realm===1)return !['training','forge','end'].includes(j.stage) && !!j.path===!!p.caiqi;
  if(j.duel && (j.stage!=='training'||j.cleared||p.minor!==5||!(j.duel.hp>0 && j.duel.hp<=60 && j.duel.enemy>0 && j.duel.enemy<=60)))return false;
  if(j.stage==='forge' && (!done(p)||!j.cleared))return false;
  return p.realm===7 && !!j.path && !p.caiqi && ['home','training','forge'].includes(j.stage);
}
