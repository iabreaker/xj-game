import { getKeChi } from '../data/daotong';
import { books, done, gate, meditate, speed, seasonsTo, type Player, type Plan } from './seasons';
import type { Journey } from './journey';

export type TrialState = {
  chart?:'bank'|'bridge'; cleared?:boolean;
  duel?:{hp:number; enemy:number; round:number; focus:boolean};
};
export interface Controls {
  add:(id:string,label:string,hint:string,run:()=>void,cost?:number,blocked?:boolean)=>void;
  chapter:(title:string,where:string,story:string)=>void;
  tell:(s:string)=>void;
  plan:(job:Plan['job'],left:number,target?:number,limit?:number)=>void;
}

export function training(p:Player,j:Journey,{add,chapter,tell,plan}:Controls){
  const book=books[j.path!];
  const sky=j.path==='sky';
  if(j.duel){
    const d=j.duel;
    const heavy=d.round%3===0;
    const power=heavy?44:d.round%3===1?6:18;
    const match=getKeChi(book.dao,'binghuo');
    const hurt=Math.round(power*(1-match.defenseBonus));
    const hit=Math.round((d.focus?64:20)*(1+match.attackBonus));
    chapter('伏流妖 · 第 '+(d.round+1)+' 回合','江口 · 芦汀',
      '自身 '+d.hp+'/60　妖物 '+d.enemy+'/60　'+match.desc+'。'+
      (heavy?'火浪蓄满，先护住船头。':d.round%3===1?'火势将尽，正好蓄力。':'妖物正露出腹部。')+' 若未击退，将受伤 '+hurt+'。');
    const turn=(move:'ward'|'counter'|'channel')=>{
      const dealt=move==='counter'?hit:0;
      d.enemy-=dealt;
      if(d.enemy<=0){
        j.cleared=true;delete j.duel;tell('伏流妖散为一团白汽，渡口解禁。');return;
      }
      const lost=move==='ward'?0:hurt;
      d.hp-=lost;d.round++;d.focus=move==='channel';
      j.report='造成 '+dealt+' 伤害，自身损失 '+lost+' 生机。';
      if(d.hp<=0){delete j.duel;tell('族人把你拉回渡头。挡住火浪后，趁余烬蓄力再出手。');}
    };
    add('ward','护住船头','免本回合伤害 · 失去蓄力',()=>turn('ward'));
    add('channel',sky?'纳风入袖':'引江蓄势','下回合攻击基础伤害提高至 64',()=>turn('channel'));
    add('counter',sky?'清风断焰':'回澜灭火','造成 '+hit+' 伤害，击杀免受反击',()=>turn('counter'));
    return;
  }
  if(p.minor===2&&!j.chart){
    chapter('夜渡辨潮','渡口 · 舆图','三层初成，族库托你送图过江。贴岸有芦苇遮掩，过桥则要先加固桥板。选定的路线将改变下一战。');
    add('chart','沿芦岸下行','芦苇蔽身，首回合来得及布防',()=>{j.chart='bank';tell('图上记下了回流与浅滩。');});
    add('bridge','绕行石桥','耗费一季搭桥，下一战开局蓄力',()=>{j.chart='bridge';tell('石桥架好，后队得以先布引气阵。');plan('rest',1);});
    return;
  }
  if(p.minor===5&&!j.cleared){
    chapter('火覆江心','江口 · 夜渡','六层初成，货船却停在江心。并火妖物伏在水下，先看它的火势。战败可回渡口整队。');
    add('raid','乘舟迎敌',j.chart==='bridge'?'桥上有引气阵，出手已蓄力':'借芦苇掩护，等火浪过后出手',()=>{j.duel={hp:60,enemy:60,round:0,focus:j.chart==='bridge'};j.report='';});
    return;
  }
  if(done(p)){
    chapter('九层圆满','李宅 · 族库','满卷的墨字都指向同一处缺页。把渡口带回的舆图和巡江记录交还，换取续篇的线索。');
    add('sealTrial','交还巡江记录','结束练气试炼，开启筑基准备',()=>{j.stage='forge';tell('巡江功簿已签，准入内库。');});
    return;
  }
  const target=!j.chart?2:!j.cleared?5:9;
  const hint=target===2?'三层 · 夜渡辨潮':target===5?'六层 · 火覆江心':'九层圆满 · 回族库';
  chapter('练气行舟','山院 · 静室','《'+book.name+'》练气篇。下个约定在'+hint+'。每季恢复 8 行动力，修行至约定时自动停下。');
  add('trainGate','修到下个约定',hint+' · '+seasonsTo(p,target)+' 季 · 每次 +'+speed(p),()=>plan('train',60,target));
  add('next','只修一层','小境界提升后停下',()=>plan('train',60,p.minor+1));
  add('practice','自行行气','修为 +'+Math.min(speed(p),gate(p)-p.xw),()=>{meditate(p);j.report='周天运转一次。';},0,!p.ap);
  add('season','修炼一季','最多行气 8 次',()=>plan('train',1,target));
}
