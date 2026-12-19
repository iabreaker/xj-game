import type { PlayerState } from '../stores/types';
import type { Controls } from './trials';
import type { Journey } from './journey';
import { getKeChi } from '../data/daotong';
import { done, gate, meditate, seasonsTo, speed, type Player } from './seasons';

type Battle = { round:number; hp:number; enemy:number; focus:number; log:string[] };
export type Pass = {
  site?:'ridge'|'bank';
  anchored?:boolean;
  aid?:'rescue'|'repair';
  battle?:Battle;
  losses:number;
  won?:boolean;
  record?:string[];
  legacy?:'inscribe'|'beacon';
};
export const ranks=['初期','中期','后期','巅峰'];

export function readyForStudy(minor:number, pass:Pass){
  return !![pass.anchored,pass.aid,pass.won,pass.legacy][minor] && !pass.battle;
}

// V0.6 终档保留原节点，回访后由玩家显式入卷。拒绝跳过剧情或战斗的存档。
export function validPass(p:PlayerState,j:Journey){
  if(j.stage==='end')return !j.pass && !j.plan && p.minor===0 && p.xw===0;
  const v=j.pass;
  if(!v || !j.after || !['pass','summit'].includes(j.stage) || j.duel || j.fight)return false;
  if(!Number.isSafeInteger(v.losses)||v.losses<0)return false;
  if(v.site!==undefined && !['ridge','bank'].includes(v.site))return false;
  if(v.anchored && !v.site || p.minor>=1&&!v.anchored)return false;
  if(v.aid!==undefined && (!['rescue','repair'].includes(v.aid)||p.minor<1))return false;
  if(p.minor>=2&&!v.aid || p.minor<2&&(v.won||v.losses))return false;
  if(p.minor===3&&!v.won || v.legacy!==undefined && (p.minor!==3||!['inscribe','beacon'].includes(v.legacy)))return false;
  if(v.record!==undefined && (!Array.isArray(v.record)||!v.record.every(s=>typeof s==='string')))return false;
  if(v.battle){
    const b=v.battle;
    if(p.minor!==2||v.won||j.plan||j.event||!Number.isSafeInteger(b.round)||b.round<0
      ||!Number.isInteger(b.hp)||b.hp<1||b.hp>100||!Number.isInteger(b.enemy)||b.enemy<1||b.enemy>90
      ||![0,1,2].includes(b.focus)||!Array.isArray(b.log)||!b.log.every(s=>typeof s==='string')||b.log.length>8)return false;
  }
  if((p.xw || j.plan) && !readyForStudy(p.minor,v))return false;
  if(p.minor<3 && p.xw>=gate(p))return false;
  if(j.stage==='summit')return done(p)&&!!v.legacy&&!j.event&&!j.plan;
  return !j.plan || (!done(p)&&j.plan.job==='train'&&j.plan.target===p.minor+1);
}

function defend(p:Player, v:Pass, {chapter,add,tell}:Controls){
  const b=v.battle!;
  const wind=p.dao==='qingqi';
  const ridge=v.site==='ridge';
  const ratio=getKeChi(p.dao!,ridge?'wutu':'binghuo');
  const moment=b.round%3;
  const incoming=[58,12,46][moment];
  const wall=moment===0?26:0;
  const damage=Math.max(0,Math.round(incoming*(1-ratio.defenseBonus))-(v.aid==='repair'?8:0));
  const force=(base:number)=>Math.max(0,Math.round(base*(1+ratio.attackBonus))-wall);
  const art=force((b.focus===2?122:50)+(wind?8:0));
  const threat=['妖物结甲蓄势，守阵可以借力。','甲缝露出，正好聚势。','妖物扑向阵眼，宜抢先制住它。'][moment];
  chapter(ridge?'石魈叩关':'火鳞截渡', (ridge?'山脊':'江岸')+' · 第 '+(b.round+1)+' 回合',
    threat+' '+ratio.desc+'。本回合护甲 '+wall+'，若未挡下将失 '+damage+' 生机。');
  function move(label:string,dealt:number,loss:number,focus:number){
    const hit=Math.min(b.enemy,dealt);
    b.enemy-=hit;
    const cost=b.enemy?Math.min(b.hp,loss):0;
    b.hp-=cost;
    b.focus=focus;
    const line='第 '+(++b.round)+' 回合 · '+label+' · 敌 −'+hit+' · 自身 −'+cost+' · 蓄势 '+focus+'/2';
    b.log=[...b.log.slice(-7),line];
    if(!b.enemy || !b.hp){
      v.record=b.log;
      delete v.battle;
      if(!b.enemy){
        v.won=true;
        tell(line+'。关口已守住，族人收阵。');
      }else{
        v.losses++;
        tell('阵线失守，退回哨所。先护阵借力，再聚势，最后引动仙基。可重整再战。');
      }
    }else p.wangyue!.journey!.report=line;
  }
  add('brace','护阵借力',moment===0?'挡下本击，蓄势 +1':'本轮免伤，保留蓄势',()=>{
    move('护阵',0,0,Math.min(2,b.focus+(moment===0?1:0)));
  });
  add('drive','引气聚势','蓄势 +1 · 承受本轮攻击',()=>{
    move('聚势',0,damage,Math.min(2,b.focus+1));
  });
  add('slash','金光破甲','伤 '+force(38)+' · 保留蓄势',()=>move('金光术',force(38),damage,b.focus));
  add('releaseArt',wind?'清元风 · 卷石':'浩瀚海 · 回潮',
    b.focus?'伤 '+art+' · 消耗全部蓄势'+(wind?'':'，抵消 18 反击'):'至少蓄势一重，两重威力更强',
    ()=>move(p.xianji!,art,wind?damage:Math.max(0,damage-18),0),0,!b.focus);
}

export function guardPass(p:Player,j:Journey,ui:Controls){
  const {chapter,add,tell,plan}=ui;
  const v=j.pass!;
  const wind=j.path==='sky';
  const ridge=v.site==='ridge';
  const where=ridge?'后山 · 风口':'眉尺河 · 渡头';
  if(j.stage==='summit'){
    chapter('筑基巅峰 · 望月有守',where,
      (v.aid==='rescue'?'当年救下的船工认出了你，领着孩子来换值。':'旧阵桩还在，潮痕已爬上第二道铜箍。')+
      (v.legacy==='inscribe'?'族学弟子循图立旗，你终于能松开阵绳。':'远处的灯次第亮起，接过了你守过的这一段夜路。')+
      '本卷已完。可在存读档中导出 XJ1，保留筑基巅峰进度。');
    return;
  }
  if(!v.site){
    chapter('两处求援','李宅 · 议事堂','山风掀走哨旗，渡头也送来半截焦黑的船桨。族人只能分出一支人手随你驻守，另一处交给乡勇。');
    add('ridge','驻守后山','迎战戊土石魈 · 坎水受制'+(j.array?' · 旧阵可用':''),()=>{
      v.site='ridge';tell('你沿石阶拾级而上，脚下隐有闷响。');
    });
    add('bank','驻守渡头','迎战并火妖物 · 坎水占优'+(j.survey||j.boat?' · 水路已熟':''),()=>{
      v.site='bank';tell('潮水托起旧舟，桨片上留着灼痕。');
    });
    return;
  }
  if(!v.anchored){
    const familiar=ridge?j.array:j.survey||j.boat;
    chapter('借势安旗',where,
      (ridge?'风从两峰间穿过，阵旗被绷得笔直。':'回流绕着木桩打转，桩下的泥沙正在流失。')+
      (wind?'清元风可顺势卸力，硬拦只会扯断绳索。':'浩瀚海可定住下盘，任它冲刷只会拔掉阵脚。'));
    add(wind?'turnWind':'stillWater',wind?'顺风转旗':'沉水压桩',familiar?'沿用旧勘察，省去一季':'安阵需一季',()=>{
      v.anchored=true;
      tell(wind?'风贴着旗面滑开，绳索松下来。':'阵脚沉入坚土，水从桩旁分开。');
      if(!familiar)plan('rest',1);
    });
    add('inspect','察看阵眼','核对地势与仙基',()=>{j.report=wind?'旗角不可迎风，须侧转。':'阵脚下虚，须以水势压实。';});
    return;
  }
  if(p.minor===1&&!v.aid){
    chapter('一绳两端',where,'暴雨压弯了栈桥。绳的一端是被困的船工，另一端拴着阵桩。你先拉哪一端？另一头只能等援兵。');
    add('rescue','先救船工','船工为你引路，战斗开始时已有一重蓄势',()=>{v.aid='rescue';tell('船工脱险，递来一幅标着伏击点的水图。');});
    add('repair','先护阵桩','保留外阵，每次反击少受 8 点伤害',()=>{v.aid='repair';tell('阵脚未失。乡勇从下游接回了船工。');});
    return;
  }
  if(p.minor===2&&!v.won){
    if(v.battle)return defend(p,v,ui);
    chapter('阵外来客',where,ridge?'山石一块块离开地面，聚成高出哨楼的石魈。':'渔火已经熄了，河心却映出一片赤红。');
    add('siege',v.losses?'重整再战':'迎敌守阵',v.aid==='rescue'?'船工指路，开战蓄势 1/2':'外阵护持，受击减伤 8',()=>{
      v.battle={round:0,hp:100,enemy:90,focus:v.aid==='rescue'?1:0,log:[]};
    });
    return;
  }
  if(p.minor===3&&!v.legacy){
    chapter('交班之前',where,'守关的孩子已能独自掌旗。离开之前，要把这几年的经验留在哪里？');
    add('inscribe','将阵图传入族学','留给后来弟子，记录在小传',()=>{v.legacy='inscribe';tell('山川、水脉、阵脚，一笔笔落在纸上。');});
    add('beacon','沿途设立引路灯','留给夜行舟车，记录在小传',()=>{v.legacy='beacon';tell('第一盏灯亮起，远处传来应答的橹声。');});
    return;
  }
  if(done(p)){
    chapter('归还阵令',where,'仙基圆融，筑基四阶已满。值守簿上还空着最后一行。');
    add('sealPass','署名交令','收录守关小传 · 不消耗仙基，不进入紫府',()=>{
      j.stage='summit';
      tell(p.name+'以「'+p.xianji+'」守'+(ridge?'后山':'渡头')+'，'+(v.aid==='rescue'?'救船工':'稳外阵')+'，'+(v.legacy==='inscribe'?'传阵图':'点夜灯')+'。');
    });
    return;
  }
  const goal=['中期 · 一绳两端','后期 · 守关','巅峰 · 传承','巅峰圆满'][p.minor];
  const target=p.minor+1;
  chapter('守关修行',where,'下一站 · '+goal+'。每季恢复 12 点行动力，遇到家书会暂停。');
  add('tend','修至'+goal.split(' · ')[0],seasonsTo(p,target)+' 季 · 每次修为 +'+speed(p),()=>plan('train',60,target));
  add('tendOne','值守一季','本季修炼至多 12 次',()=>plan('train',1,target));
  add('tendNow','静修一次','修为 +'+Math.min(gate(p)-p.xw,speed(p)),()=>{
    meditate(p);j.report='静修一次 · 行动力 −1';
  },0,!p.ap);
}
