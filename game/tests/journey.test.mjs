import test from 'node:test';
import assert from 'node:assert/strict';
import { loadGame } from './lib/load-game.mjs';

const g = loadGame(`
  export { usePlayerStore as player } from './src/stores/player';
  export { startNewGame as start } from './src/engine/new_game';
  export { actInPrologue as act } from './src/engine/wangyue';
  export { captureSnapshot as capture, applySnapshot as apply } from './src/engine/snapshot';
`);
const save = () => JSON.parse(JSON.stringify(g.capture()));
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
