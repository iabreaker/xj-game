import test from 'node:test';
import assert from 'node:assert/strict';
import { loadGame } from './lib/load-game.mjs';

const g = loadGame(`
  export { exportSaveCode, importSaveCode } from './src/engine/save';
  export { usePlayerStore as player } from './src/stores/player';
  export { startNewGame as start } from './src/engine/new_game';
  export { actInPrologue as act } from './src/engine/wangyue';
  export { captureSnapshot as capture, applySnapshot as apply } from './src/engine/snapshot';
`);
const save = () => g.importSaveCode(g.exportSaveCode(g.capture()));
function play(...actions) {
  for (const a of actions) {
    assert.ok(g.act(a), a+' @ '+JSON.stringify(g.player().wangyue.journey));
    const s = save();
    assert.ok(g.apply(s).ok, '读档 '+a);
  }
}
function start(river='path', duty='men') {
  g.setActivePinia(g.createPinia());
  assert.ok(g.start('试剑','lijia','A','recap'));
  play(river,duty,'seal','test','promise','breathe','finish','yard','learn','arrow','fruit','tracks');
  return g.player();
}

test('坡下只可当回合落石，战果不重复',()=>{
  const p=start();
  play('arrows','stone','fight','flash','volley');
  const s=save();
  play('jaw');
  assert.equal(g.act('drop'),false);
  assert.ok(g.apply(s).ok);
  play('drop');
  assert.equal(g.act('drop'),false);
  assert.equal(p.wangyue.journey.outcome,'protected');
  assert.equal(p.ap,3);
});
test('空手胜利与败退求援',()=>{
  const p=start('cover','book');
  play('fight','flash','bait','bait','jaw','strike','jaw');
  assert.match(p.wangyue.journey.report,/24.*5/);
  const b=start();
  for(let i=0;i<2;i++) play('fight','shield','bait','bait','strike','strike','strike');
  play('delegate');
  assert.equal(b.wangyue.journey.outcome,'delegate');
});

function settle(){
  for(let i=0;i<20;i++){
    const j=g.player().wangyue.journey;
    if(j.event) play('attend');
    else if(j.plan) play('resume');
    else return;
  }
  assert.fail('计划未能结清');
}
function home(){
  const p=start();
  play('guard','trade','harvest');
  settle();
  play('gift','next');
  settle();
  play('full');
  settle();
  play('open','account');
  assert.deepEqual([p.minor,p.xw,p.lingshi],[5,180,40]);
  return p;
}
function practice(route){
  const p=home();
  if(route!=='sky'){
    play('waitRiver'); settle();
    if(route==='buy'){play('escort');settle();}
    if(route==='gather'){
      play('favorBoat','bay','dawn','gather19');settle();
      assert.equal(p.wangyue.journey.collected,19);
      assert.equal(g.act('bindRiver'),false);
      play('gather');settle();
    } else {play('buyRiver','resume');settle();}
    play('bindRiver');
  } else {
    play('buySky','cancel','buySky','resume');settle();
    play('bindSky');
  }
  for(let i=0;i<2 && p.realm===1;i++){play('close');settle();}
  assert.deepEqual([p.realm,p.minor,p.maxAp],[7,0,16]);
  assert.equal(g.act('close'),false);
  play('epilogue');
  return p;
}
for(const route of ['sky','buy','gather']) test(route+' 路线从新局到练气，每步恢复',()=>{
  const p=practice(route);
  assert.equal(p.lingshi,route==='sky'?10:route==='buy'?0:40);
  assert.equal(p.dao,route==='sky'?'qingqi':'kanshui');
  assert.ok(!p.xianji);
});

function trained(route){
  const p=practice(route);
  for(const id of ['chart','raid','sealTrial']){
    play('trainGate');settle();
    play(id);
    if(id==='raid')play('ward','channel','counter');
  }
  assert.deepEqual([p.realm,p.minor,p.xw],[7,8,360]);
  assert.equal(g.act('trainGate'),false);
  assert.equal(g.act('sealTrial'),false);
  return p;
}
test('练气九层 · 三道关口与伏流妖，保留九层圆满',()=>{
  const p=trained('sky');
  assert.equal(p.maxAp,16);
  assert.equal(p.suiyuanUsed,false);
  assert.equal(g.act('forge'),false);
});

for(const route of ['sky','gather','buy']) test(route+' 筑基 · 服丹、行功与仙基读回',()=>{
  const p=trained(route);
  assert.equal(g.act('usePill'),false);
  play('book','dew','fire','usePill');
  assert.equal(g.act('usePill'),false);
  assert.equal(p.suiyuanUsed,true);
  play(route==='buy'?'long':'short');settle();
  if(route==='sky')play('release','gatherQi','release');
  else if(route==='buy')play('release','release','release');
  else play('gatherQi','release','gatherQi');
  if(route==='buy'){
    assert.equal(g.act('forge'),false);
    while(p.wangyue.journey.stability<100){play('steady');settle();}
  }
  play('forge');
  const sky=route==='sky';
  assert.deepEqual([p.realm,p.minor,p.maxAp,p.xianji,p.xianjiSt,p.suiyuanUsed],
    [8,0,24,sky?'清元风':'浩瀚海',sky?'st_qingqi_1':'st_kanshui_3',false]);
  assert.equal(g.act('forge'),false);
  assert.equal(p.learnGongfa(sky?'gfa_kanshui_z1':'gfa_xt_g84'),false);
  const bad=save();
  bad.player.xianji='伪造';
  assert.equal(g.apply(bad).ok,false);
  assert.equal(p.realm,8);
  play('after');
});

test('自用丹药只补本轮差额，交果记账和阵旗收益不重复',()=>{
  const p=start('cover','book');
  play('armor','fight','rush','bait','bait','jaw','strike','jaw','watch','harvest');
  settle();
  assert.equal(p.wangyue.journey.outcome,'protected');
  assert.equal(p.lingshi,7);
  play('keep');
  p.xw=29;
  play('pill');
  assert.deepEqual([p.minor,p.xw,p.lingshi],[1,0,15]);
  assert.equal(g.act('pill'),false);
  play('full');settle();play('open','account','array');
  assert.equal(p.lingshi,25);
  assert.equal(g.act('buySky'),false);
  play('work');settle();
  assert.equal(p.lingshi,30);
  assert.equal(g.act('work'),false);
  if(p.wangyue.journey.turns-p.wangyue.journey.first<20){play('waitFruit');settle();}
  play('second');
  assert.equal(g.act('second'),false);
  assert.equal(p.lingshi,40);
});
test('预留托购的损坏档、错配及已交割两次扣款都要拒绝',()=>{
  const p=home();
  play('buySky');
  const raw=save();raw.player.lingshi=29;
  assert.equal(g.apply(raw).ok,false);
  assert.equal(p.lingshi,40);
  play('resume');settle();
  assert.equal(g.act('bindRiver'),false);
  assert.equal(g.act('buySky'),false);
  play('bindSky','close');
  for(let i=0;i<3;i++){
    if(p.wangyue.journey.event)play('attend');
    play('one');
  }
  assert.equal(p.wangyue.journey.plan.left,1);
  assert.equal(p.realm,1);
  settle();
  assert.ok(p.realm===7||p.wangyue.journey.failed);
});
test('九层前不接收伪造闭关、错误行动力和跳过伏流妖的档案',()=>{
  const p=practice('sky');
  const raw=save();
  raw.player.wangyue.journey.plan={job:'close',left:1};
  assert.equal(g.apply(raw).ok,false);
  const bad=save();bad.player.ap=-1;assert.equal(g.apply(bad).ok,false);
  const late=save();late.player.minor=7;
  assert.equal(g.apply(late).ok,false);
  assert.equal(p.minor,0);
});
test('战斗回合和未完成的采气计划都受节点约束',()=>{
  start();
  play('fight');
  const raw=save();raw.player.wangyue.journey.plan={job:'gather',left:9};
  assert.equal(g.apply(raw).ok,false);
  const forged=save();forged.player.wangyue.journey.fight.slope=1;
  assert.equal(g.apply(forged).ok,false);
});

test('交果等待不误标为传法；行程和家书均可回看实际季数',()=>{
  const p=start();
  play('guard','trade','harvest');settle();play('keep','waitFruit');
  settle();
  const j=p.wangyue.journey;
  assert.equal(j.turns-j.first,20);
  assert.match(j.report,/果熟/);
  assert.ok(j.history.some(line=>line.includes('果熟')&&line.includes('20 季')));
});
test('长虫战可复盘偏首与诱敌，读档后显示逐回合损益',()=>{
  const p=start();
  play('fight','flash','bait','bait','jaw','strike','jaw');
  const log=p.wangyue.journey.rounds;
  assert.equal(log.length,6);
  assert.match(log[0],/金光偏首.*法力/);
  assert.match(log[5],/胜/);
});
test('错过传法现场也能从山院查看抄本，只有灵初圆满可定气',()=>{
  const p=home();play('waitRiver');settle();
  assert.equal(p.wangyue.journey.riverBook,true);
  assert.equal(g.act('bindRiver'),false);
});

function oldEnding(route){
  const p=trained(route);
  play('book','dew');settle();
  play('fire','usePill','short');settle();
  if(route==='sky')play('release','gatherQi','release');
  else play('gatherQi','release','gatherQi');
  play('forge');
  assert.equal(g.act('enterPass'),false);
  play('after');
  return p;
}
function toSiege(route){
  const p=oldEnding(route);
  play('enterPass',route==='sky'?'ridge':'bank');
  assert.equal(g.act('tend'),false);
  play(route==='sky'?'turnWind':'stillWater','tend');settle();
  assert.equal(p.minor,1);
  play(route==='sky'?'rescue':'repair','tend');settle();
  assert.equal(p.minor,2);
  play('siege');
  return p;
}
for(const route of ['sky','gather','buy'])test('筑基四阶 · '+route+' · 保留旧档并从中断恢复',()=>{
  const p=toSiege(route);
  assert.equal(g.act('tend'),false);
  assert.equal(g.act('sealPass'),false);
  play('brace','drive','releaseArt');
  assert.equal(p.wangyue.journey.pass.won,true);
  assert.equal(g.act('siege'),false);
  play('tend');settle();
  assert.equal(p.minor,3);
  assert.equal(g.act('sealPass'),false);
  play('inscribe','tendOne');settle();
  const stored=save();
  play('tend');settle();
  assert.equal(p.xw,720);
  assert.ok(g.apply(stored).ok);
  assert.ok(p.xw<720);
  play('tend');settle();play('sealPass');
  assert.deepEqual([p.realm,p.minor,p.xw,p.maxAp],[8,3,720,24]);
  assert.equal(p.wangyue.journey.stage,'summit');
  assert.equal(g.act('sealPass'),false);
  assert.equal(g.act('tend'),false);
  assert.equal(g.act('enterPass'),false);
  const bad=save();
  bad.player.wangyue.journey.pass.won=false;
  assert.equal(g.apply(bad).ok,false);
});
test('筑基守关 · 败退保留前两阶选择，战中读档不补血，不接受越阶进度',()=>{
  const p=toSiege('sky');
  const bad=save();bad.player.minor=3;
  assert.equal(g.apply(bad).ok,false);
  const badHp=save();badHp.player.wangyue.journey.pass.battle.hp=999;
  assert.equal(g.apply(badHp).ok,false);
  play('drive');
  assert.ok(p.wangyue.journey.pass.battle.hp<100);
  for(let i=0;i<6 && p.wangyue.journey.pass.battle;i++) play('drive');
  assert.equal(p.wangyue.journey.pass.losses,1);
  assert.equal(p.wangyue.journey.pass.site,'ridge');
  play('siege','brace','drive','releaseArt');
  assert.equal(p.wangyue.journey.pass.won,true);
});
