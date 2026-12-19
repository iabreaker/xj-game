import { guardPass, type Pass } from './guard_pass';
import { foundation, type FoundationState } from './foundation';
import { training, type TrialState } from './trials';
import type { Prologue } from './wangyue';
import { usePlayerStore } from '../stores/player';
import { freshFight, moves, resolve, type Fight } from './ambush';
import { advance, bind, books, chance, done, gain, gate, jobs, meditate, nextSeason, seasonsTo, speed, type Plan, type Player, type SeasonState } from './seasons';
export type Journey = SeasonState & TrialState & FoundationState & {
  stage:'ask'|'hill'|'battle'|'reward'|'home'|'training'|'forge'|'end'|'pass'|'summit';
  pass?:Pass;
  turns:number; report:string; failures:number; fight?:Fight;
  fruit?:boolean; trail?:boolean; arrows?:boolean; stone?:boolean; armor?:boolean;
  outcome?:'protected'|'hurt'|'delegate'|'guard';
  history:string[]; rounds?:string[];
};
export function beginJourney(): Journey {
  return {stage:'ask',turns:0,report:'',failures:0,history:[]};
}
export function validJourney(j:Journey,year:number) {
  const f=j.fight;
  return ['ask','hill','battle','reward','home','training','forge','end','pass','summit'].includes(j.stage)
    && Number.isSafeInteger(j.turns) && j.turns>=0 && year===8+Math.floor(j.turns/4)
    && Number.isSafeInteger(j.failures) && j.failures>=0
    && (!j.rounds || (Array.isArray(j.rounds) && j.rounds.every(s=>typeof s==='string')))
    && typeof j.report==='string' && Array.isArray(j.history) && j.history.every(s=>typeof s==='string')
    && (j.stage==='battle' ? !!f && (f.turn>1||(!f.slope&&!f.bait&&!f.cd&&!f.hurt&&f.hp===80&&f.snake===60&&f.mana===50)) && f.hp>0 && f.hp<=80 && f.snake>0 && f.snake<=60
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
  if(!j.event && !j.plan){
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
      add('fight','迎战长虫',j.stone?'引到坡下立即落石':'未备石 · 靠击破下颚取胜',()=>{j.stage='battle';j.rounds=[];j.fight=freshFight();j.report='';},1);
      if(!p.ap) add('rest','休整一季','行动力 +4',()=>{nextSeason(p,j);});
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
        const effect=' · 敌 −'+Math.min(f.snake,f.snake-n.snake)+' · 自身 −'+Math.min(f.hp,f.hp-n.hp);
        (j.rounds??=[]).push(report+effect+(n.snake<=0?' · 胜':n.hp<=0?' · 败退':''));
        if(n.snake<=0) finish(n.hurt?'hurt':'protected',report+(n.hurt?' · 村丁受伤':' · 村丁无伤，通崖交情 +5'));
        else if(n.hp<=0) retreat(report+' · 败退，松石设伏或留法力打下颚。');
        else { j.fight=n; j.report=label+effect+(n.slope===1 && j.stone?' · 落石窗口仅此一次':''); }
      });
      function retreat(msg:string){j.stage='hill';delete j.fight;j.failures++;tell(msg);}
      add('retreat','撤回整备','保留准备，下次出战重新扣点',()=>retreat('退出坡地，队伍重新集结。'));
    }
  }
  const plan=(job:Plan['job'],left:number,target?:number,limit=left)=>{
    if(job==='train' && target!==undefined)left=Math.min(left,seasonsTo(p,target));
    j.plan={job,left,target};
    if(limit) advance(p,j,limit,tell);
  };
  const chapter = (heading:string,where:string,body:string)=>{
    title=heading;place=where;story=body;
  };
  if(j.event){
    const year=j.event;
    const reply=(s:string)=>{if(year===18)j.attendance=s;delete j.event;tell(s);};
    chapter('家书抵达','李宅 · 年表',({
      10:'新院已围好。第一批果子可以交割了，去看看这一炉丹。',
      18:'黎泾山告急。一行人正等着渡河。亲自回村还是留在原地？',
      20:'先接丧报，又接来书。李木田故去，萧元思传下《江河一气诀》和采气法。族库已留抄本。',
      25:'镜面自成一界。族中将历年家书装订成册，留给守山人。',
    })[year]);
    add('attend',year===18?'回村护送':'接过家书','处理后可继续原计划',()=>reply(year===18?'回村护送了家眷。':story));
    if(year===18){
      add('aid','遥寄援物','留在原地支援',()=>reply('托人带回了救急的物资。'));
      add('absent','留在原地','记为缺席',()=>reply('未赴黎泾山。'));
      if(p.realm===7)add('ferry','从水路接应','练气修士可选',()=>reply('御舟接应了渡口的族人。'));
    }
  }else if(j.plan){
    const {job,left}=j.plan;
    const fee=job==='buySky'?30:job==='buyRiver'?50:0;
    chapter(jobs[job],job==='gather'?'江岸 · 菖蒲湾':'静室 · 行程',(j.plan.elapsed?'已走 '+j.plan.elapsed+' 季，':'')+'剩余 '+left+' 季。'+(fee?'已预留 '+fee+' 灵石，交付时一次扣除。':'家事会暂停行程，已经走过的时间会保留。'));
    add('resume','继续余下 '+left+' 季','遇到家事停下',()=>advance(p,j,left,tell));
    if(left>1)add('one','只走一季','保留余下行程',()=>advance(p,j,1,tell));
    if(job!=='close'&&job!=='forge') add('cancel','取消计划',fee?'解除预留':'已完成进度与花费保留',()=>{delete j.plan;j.report='已取消'+jobs[job]+'。';});
  }else if(j.stage==='reward'){
    chapter('山院初立','后山 · 村宴','桌上摊着一张粗纸地图。许文山点着古道，族里却还需要有人守着新围的院墙。');
    const deliver=(task:'trade'|'watch')=>{
      const pay=(task==='trade'?18:8)-(j.armor?5:0);
      p.lingshi+=pay;j.task=task;j.stage='home';
      tell((task==='trade'?'古道带货':'守山布防')+(j.armor?'，结清护具 5 灵石':'')+'，实得 '+pay+' 灵石。');
    };
    if(j.outcome==='hurt'&&!j.visited)add('visit','探望村丁','免费照料',()=>{j.visited=true;tell('伤者回工了。');});
    add('watch','守山布防','收入 8 灵石'+(j.outcome==='protected'?'，村丁代值':''),()=>deliver('watch'),j.outcome==='protected'?0:1);
    add('trade','古道带货','收入 18 灵石，含探路所得',()=>deliver('trade'),1);
    if(!p.ap)add('rest','休整一季','恢复行动力',()=>plan('rest',1));
  }else if(j.stage==='pass'||j.stage==='summit'){
    guardPass(p,j,{add,chapter,tell,plan});
  }else if(j.stage==='training'){
    training(p,j,{add,chapter,tell,plan});
  }else if(j.stage==='forge'||j.stage==='end'){
    foundation(p,j,{add,chapter,tell,plan});
  }else if(j.stage==='home'&&p.realm===7){
    const sky=j.path==='sky';
    chapter('一气初成',sky?'山院 · 阵门':'江口 · 渡船',sky?'清风穿堂，一盏油灯在阵旗旁忽明忽暗。':'涨水的江面上，归家的渡船逆流不动。');
    add('epilogue',sky?'引清风，稳住阵旗':'分水势，护送归舟','完成第一卷 · 进入练气修行',()=>{
      j.stage='training';tell((sky?'引清风稳阵':'分江水护舟')+'。'+(j.attendance??'')+(j.pill==='gift'&&!j.favor?'秋阳尚记此情。':''));
    });
  }else if(j.stage==='home'){
    const full=done(p);
    const first=j.first!==undefined;
    const eligible=!!j.account && p.minor===5;
    const ripe=first?j.first!+20-j.turns:8-j.turns;
    const credit=j.pill==='gift'&&!j.favor;
    chapter(j.path?'定气入关':full?'六轮圆满':'山院春秋',j.bay&&!j.river&&!j.path?'江岸 · 菖蒲湾':'李宅 · 静室',
      j.path?'主修《'+books[j.path].name+'》。气已入体，闭关期间不能改修。':
      !j.pill?'第十年春可交果分丹。修到玉京轮后，能用灵识打开储物袋。':
      !j.account?'凝成玉京轮，开袋交还账签，领最后一笔路资。':
      !eligible?'继续修到灵初轮，就能预订破境的气。':'天元可早成。等到第二十年，族库有江河传承，可托购或亲自采气。');
    if(j.path){
      add('close',j.failed?'调息再试':'闭关破境','4 季 · 成功率 '+chance(p,j)+'% · 失败保留定气',()=>plan('close',4,undefined,0));
    }else {
      if(!first && ripe>0)add('harvest','等到首批果熟',ripe+' 季 · 不自动修炼',()=>plan('harvest',ripe));
      if(!first && ripe<=0){
        const divide=(gift:boolean)=>{
          j.first=j.turns;j.pill=gift?'gift':'kept';p.lingshi+=8;
          if(!gift)p.addItem('sheyuan',1);
          tell('蛇元丹六枚，三枚随家书，两枚归族，一枚'+(gift?'让给秋阳。':'留在包裹。')+'护送收入 8 灵石。');
        };
        add('gift','交果 · 让丹给秋阳','人情可代交第二批果或免备舟 · 收入 8',()=>divide(true));
        add('keep','交果 · 留下蛇元丹','自用补本轮三成 · 收入 8',()=>divide(false));
      }
      if(p.minor>=4 && !j.opened)add('open','以灵识打开储物袋','袋中有一枚账签',()=>{j.opened=true;tell('夹层里藏着签了名的木片。');});
      if(j.opened && j.pill && !j.account)add('account','归还账签','入账 10 灵石',()=>{j.account=true;p.lingshi+=10;tell('账签已销，领回 10 灵石。');});
      if(eligible){
        for(const path of ['sky','river'] as const){
          const sky=path==='sky',fee=sky?30:50;
          if(!sky&&!j.riverBook){
            add('waitRiver','等候江河传法','至第 20 年 · '+(48-j.turns)+' 季，中途家事提醒',()=>plan('wait',48-j.turns));
          }else if(j[path]){
            add(sky?'bindSky':'bindRiver','定气 · '+books[path].name,full?'消耗一份匹配的气，锁定本次主修':'须灵初 180/180',()=>{bind(p,j,path);tell('已定气，命数已决。');},0,!full);
          }else{
            const job=sky?'buySky':'buyRiver';
            add(job,jobs[job],books[path].name+' · '+fee+' 灵石，1 季'+(p.lingshi<fee?'，还差 '+(fee-p.lingshi):''),()=>plan(job,1,undefined,0),0,p.lingshi<fee);
          }
        }
        if(!j.escorted)add('escort','古道护送','两季 · 收入 10 灵石，仅一次',()=>plan('escort',2));
        if(p.lingshi<30&&!j.sky&&!j.river){
          const time=c.duty==='book'&&!j.worked?2:4;
          add('work','接族中补差',time+' 季 · 收入 5 灵石',()=>plan('work',time));
        }
        if(j.riverBook&&!j.river){
          if(!j.boat){
            if(credit)add('favorBoat','托秋阳备舟','消耗人情 · 免一季与一点行动力',()=>{j.favor='boat';j.boat=true;tell('渡口已备小舟。');});
            add('boat','亲自备舟','一季 · 自采无需灵石',()=>plan('boat',1),1);
          }else if(!j.bay){
            add('shoal','浅滩','查看水色',()=>{j.report='水浅气散，去找长着菖蒲的背水湾。';});
            add('deep','深潭','察看草木',()=>{j.report='潭深无草，须找菖蒲密生处。';});
            add('bay','菖蒲密湾','沿蒲草寻水脉',()=>{j.bay=true;j.report='水气凝在蒲叶尖，晨昏最盛。';});
          }else if(!j.dawn){
            add('noon','正午试采','观察气息',()=>{j.report='烈日蒸散水气，等到晨昏再试。';});
            add('dawn','晨昏候气','半年一缕，十缕成一份',()=>{j.dawn=true;j.report='舟定湾中，可以采气了。';});
          }else{
            const left=20-(j.collected??0);
            add('gather','采足十缕','还需 '+left+' 季 · 不扣灵石',()=>plan('gather',left));
            add('gatherOne','采一季','保留半缕进度',()=>plan('gather',1));
            if(left>1)add('gather19','采至最后一季前','先采 '+(left-1)+' 季，留一季手动收气',()=>plan('gather',left-1));
          }
        }
      }
      if(!full){
        const amount=Math.min(gate(p)-p.xw,Math.floor(gate(p)*.3));
        if(j.pill==='kept')add('pill','服蛇元丹','实际补 '+amount+' 修为',()=>{if(p.removeItem('sheyuan',1)){gain(p,amount);j.pill='used';}});
        add('next','修至下一轮',seasonsTo(p,p.minor+1)+' 季 · 遇家事停下',()=>plan('train',180,p.minor+1));
        if(p.minor>=1)add('full','修至六轮圆满',seasonsTo(p,6)+' 季 · 每次 +'+speed(p),()=>plan('train',180,6));
        add('practice','自行吐纳','本次修为 +'+Math.min(speed(p),gate(p)-p.xw),()=>{meditate(p);j.report='吐纳一次，行动力 −1。';},0,!p.ap);
        add('season','修行一季','每季最多 4 次',()=>plan('train',1,6));
        add('year','修行一年','逐季结算，最多 4 季',()=>plan('train',4,6));
      }
      if(first&&!j.second){
        if(ripe>0)add('waitFruit','等第二批果熟',ripe+' 季 · 收成只有一份',()=>plan('ripen',ripe));
        else {
          const hand=(favor:boolean)=>{j.second=true;if(favor)j.favor='fruit';p.lingshi+=10;tell('第二批果已交，收入 10 灵石。');};
          add('second','亲自交果','收入 10 灵石',()=>hand(false),j.array?0:1);
          if(credit)add('favorFruit','托秋阳交果','消耗人情 · 收入 10 灵石',()=>hand(true));
        }
      }
      if(!j.memory)add('memory','回祠堂看石台','回想当年旧事',()=>{j.memory=true;tell('镜光挪了半寸。金光术可以传抄，养轮法却要守密。');});
      if(p.minor>=2&&!j.watch)add('post','看守外阵','认清阵旗的方位',()=>{j.watch=true;tell('青旗镇东，赤旗镇南。要用灵识才能拨动阵眼。');});
      if(p.minor>=3&&!j.survey)add('survey','勘看河段','在简图标出水脉',()=>{j.survey=true;tell('菖蒲密湾晨昏水气最盛。');});
      if(p.minor>=4&&!j.array)add('array','以灵识调阵','派阵旗看守山院',()=>{j.array=true;tell('四旗合围，第二次亲自交果免行动力。');});
      add('rest','休整一季','回复 4 行动力',()=>plan('rest',1));
    }
  }
  return {title,place,story,actions};
}

export function actJourney(p:Player,c:Prologue,action:string){
  if(!c.journey && !['fruit','tree','tracks'].includes(action)) return false;
  const j=c.journey??beginJourney();
  const choice=journeyView(p,c,j).actions.find(a=>a.id===action);
  if(!choice || choice.disabled) return false;
  j.report='';
  choice.run();
  if(!j.report && !j.fight && !j.duel && !j.pass?.battle && !j.plan && !j.event){
    j.report=choice.label+' · 已完成';
  }
  if(!c.journey) c.journey=j;
  return true;
}
