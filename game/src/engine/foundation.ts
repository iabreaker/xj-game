import { books, done, type Player } from './seasons';
import type { Controls } from './trials';
import type { Journey } from './journey';

export type FoundationState = {
  book?:boolean; dew?:boolean; made?:boolean; years?:1|2|3;
  step?:number; stability?:number; after?:boolean;
};

export function foundation(p:Player,j:Journey,{add,chapter,tell,plan}:Controls){
  const book=books[j.path!];
  const wind=j.path==='sky';
  const target=book.target!;
  if(j.stage==='end'){
    chapter('仙基初成 · '+target,'山院 · 归来',
      '第'+p.year+'年，'+p.name+'以《'+book.name+'》铸就'+book.daoCn+'仙基。行动力上限 24，道统已定。仙基所系神通尚未显化。');
    if(j.after)add('enterPass','前往议事堂','开启筑基篇 · 旧有仙基和回访记录保留',()=>{
      j.stage='pass';
      j.pass={losses:0};
      tell('族中送来两封急信，请你主持一处防务。');
    });
    if(!j.after)add('after',wind?'引风拂阵':'回潮护岸','回访旧地 · 留下筑基后第一笔记录',()=>{
      j.after=true;tell(wind?'阵旗无风自转。昔日要四人把守的阵门，今日你独自便能开合。':'江潮在石阶前分开，运送新果的小船稳稳靠岸。');
    });
    return;
  }
  if(!done(p)||p.realm!==7||!j.cleared) return;
  if(!j.book){
    chapter('残页合卷','李宅 · 族库','守库人将两枚竹签并在一处。练气抄本到此为止，接下来要以族中功簿取回同道的筑基正篇。');
    add('book','请领《'+book.name+'》筑基篇',book.daoCn+'道 · 可铸「'+target+'」',()=>{
      if(!p.gongfaLearned?.includes(book.id))p.gongfaLearned.push(book.id);
      p.gongfa=book.id;j.book=true;tell('功簿核验无误，主修已换为筑基篇。');
    });
    return;
  }
  if(!p.suiyuanUsed){
    chapter('一炉遂元','后山 · 丹房',j.dew?'丹房的炭火只剩一圈暗红。露水要缓缓收尽，猛火会烧干药底。':'丹师把净瓶搁在窗下。「阵旗上第一滴露，你替我接来。剩下的药，族库已出了。」');
    if(!j.dew)add('dew','晨起接露',j.array?'调阵引露，无须等候':'守候一季',()=>{
      j.dew=true;tell('露满一瓶，师傅把炉前的位置让给了你。');if(!j.array)plan('rest',1);
    });
    else if(!j.made){
      add('fire','文火温养','丹师合药 · 领一枚遂元丹',()=>{j.made=true;p.addItem('suiyuan',1);tell('炉盖揭开，遂元丹已收进包裹。');});
      add('flame','鼓风催火','试探炉温',()=>{j.report='丹师压下风箱，药底险些焦了。试试文火。';});
    }else add('usePill','服下遂元丹','消耗一枚 · 下一步选择闭关年限',()=>{
      if(p.fuSuiyuan()) tell('药力游遍六轮。已服丹，闭关不再扣药。');
    });
    return;
  }
  if(!j.years){
    chapter('择期凝基','山院 · 静室','药力未散。闭关越久，起始稳固度越高。出关前须调息三次，每次顺势 +15，逆势 −10。稳固度 100 方可铸基，失手可用时间弥补。');
    for(const years of [1,2,3] as const){
      const value=40+15*years;
      add(['short','medium','long'][years-1],'闭关 '+years+' 年',years*4+' 季 · 起始稳固度 '+value+' · 可分季续行',()=>{
        j.years=years;j.step=0;j.stability=value;plan('forge',years*4,undefined,0);
      });
    }
    return;
  }
  if(j.step! < 3){
    const spreading=(j.step===1)===wind;
    chapter(['玄景归寂','六轮相合','一气归根'][j.step!],'静室 · 第 '+(j.step!+1)+' 息',
      (spreading?'气机散向四肢，丹田一片空虚。须收回逸气。':'气机堵在胸口，经脉发紧。须先导出郁气。')+' 稳固度 '+j.stability+'/100。');
    const breathe=(inward:boolean)=>{
      const good=inward===spreading;
      j.step=j.step!+1;
      j.stability=Math.min(100,j.stability!+(good?15:-10));
      tell((good?'顺势行气。':'气机相冲。')+'稳固度 '+j.stability+'/100。');
    };
    add('gatherQi',wind?'收风归窍':'引潮回流','收 · 聚拢逸气',()=>breathe(true));
    add('release',wind?'开窍散风':'开闸泄流','放 · 疏通郁结',()=>breathe(false));
    return;
  }
  chapter('六轮兵解','山院 · 静室','稳固度 '+j.stability+'/100。'+(j.stability===100?'一旦铸成，终身不能改修异道。':'气机仍有缺口。每多温养一季，稳固度增加 15。'));
  if(j.stability! < 100)add('steady','温养一季','无需再服丹',()=>plan('steady',1));
  else add('forge','铸就仙基 · '+target,'确认锁定'+book.daoCn+'道统 · 筑基初期',()=>{
    p.realm=8;p.minor=p.xw=0;p.suiyuanUsed=false;
    p.dao=book.dao;p.xianji=target;p.xianjiSt=book.targetSt;p.updateMaxAp();
    j.stage='end';tell('六轮兵解，仙基「'+target+'」初成。');
  });
}
