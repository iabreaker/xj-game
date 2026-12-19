import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGame } from './lib/load-game.mjs';

const game = loadGame(`
  export { usePlayerStore } from './src/stores/player';
  export { useQuestStore } from './src/stores/quest';
  export { useWorldStore } from './src/stores/world';
  export { useEventStore } from './src/stores/event';
  export { getQuest, ALL_QUESTS } from './src/data/quests';
  export { setTrackRuntime } from './src/engine/track';
  export { useTimeStore } from './src/stores/time';
  export { runRetreat, remainingYears } from './src/engine/retreat';
  export { cultivate } from './src/engine/cultivation';
`);

function fixture(progress = {}) {
  game.setActivePinia(game.createPinia());
  game.setTrackRuntime('A');
  const p = game.usePlayerStore(), q = game.useQuestStore(), w = game.useWorldStore();
  q.init();
  p.initPlayer('试修', 'lijia', 2, 2);
  p.openLingQiao();
  p.lingshi = 100;
  p.questProgress = progress;
  return { p, q, w };
}

function full() {
  const {p,q,w} = fixture({q3_1: 0});
  p.minor = 5;
  p.xw = 180;
  q.notify('cultivate');
  assert.equal(p.questProgress.q3_1, 1);
  return {p,q,w};
}

test('Q02 李家开窍 → 祠堂 → 普通修炼 → 请求玉真，实修、奖励与记录一致', () => {
  const {p,q} = fixture();
  q.autoAcceptMain();
  q.notify('enter_scene', 'citang_wangyue');
  q.notify('interact_mirror', 'xuanjian');
  game.cultivate();
  q.notify('talk','li_chijing');
  assert.equal(p.questProgress.q1_2, 1);
  assert.equal(q.resolveStepChoice('q1_2','yuzhen'), true);
  assert.equal(p.dao,'yuzhen');
  assert.equal(p.gongfa,'gfa_yuzhen_y1');
  assert.ok(p.worldFlags.dao_yuzhen);
  assert.equal(game.getQuest('q1_2').rewards.spell, undefined);
  const earned = p.daoxing;
  assert.equal(q.resolveStepChoice('q1_2','yuzhen'), false);
  assert.equal(p.daoxing,earned);
  assert.equal(p.questProgress.q1_3,0);
});

test('Q02 不会玉真功法或道统已锁时不扣费、不承诺、不改修，阴阳只作请教', () => {
  const {p,q} = fixture({q1_2:1});
  p.gongfaLearned = p.gongfaLearned.filter(id => id !== 'gfa_yuzhen_y1');
  assert.equal(q.resolveStepChoice('q1_2','yuzhen'),false);
  assert.equal(p.questProgress.q1_2,1);
  assert.equal(p.worldFlags.dao_yuzhen,undefined);
  p.gongfaLearned.push('gfa_yuzhen_y1');
  p.realm=8;
  assert.equal(q.resolveStepChoice('q1_2','yuzhen'),false);
  const main = p.gongfa;
  assert.ok(q.resolveStepChoice('q1_2','yinyang'));
  assert.equal(p.gongfa,main);
  assert.equal(p.dao,'taiyin');
});

test('Q03 玄景普通修炼、伪造目标、灵初179均不能越过六轮，180才能过', () => {
  const {p,q} = fixture({q3_1:0});
  game.cultivate();
  assert.equal(p.questProgress.q3_1,0);
  q.notify('cultivate','taixi_full');
  assert.equal(p.questProgress.q3_1,0);
  p.minor = 5;
  p.xw = 179;
  q.notify('talk');
  assert.equal(p.questProgress.q3_1,0);
  assert.ok(p.autoCultivate().ok);
  assert.equal(p.questProgress.q3_1,1);
});

test('Q03 练气九层满、采气、服丹、突破和修镜都以真实状态判定', () => {
  const {p,q} = fixture();
  const steps = game.getQuest('q3_1').steps;
  for (const i of [1,2,3,4]) {
    const s = steps[i];
    assert.equal(q.stepDone(s,s.action,s.target),false);
  }
  assert.equal(q.stepDone({action:'mirror_restore',target:'full'},'mirror_restore','full'),false);
  p.realm = 7; p.minor = 8; p.xw = 359;
  assert.equal(q.stepDone(steps[3],'cultivate'),false);
  p.xw++;
  assert.ok(q.stepDone(steps[3]));
  p.realm=8;
  assert.ok(q.stepDone(steps[4]));
});

test('Q03 所有修炼目标必须明确分类，未知目标报错定位且不能被任意修炼跳过', () => {
  const {q} = fixture();
  const known = new Set(['taiyin_jue','taixi_full','lianqi_full','zhuji_peak','zifu_5','wangyue_fullmoon']);
  for (const quest of game.ALL_QUESTS) for (const s of quest.steps) {
    if (s.action === 'cultivate' && s.target) assert.ok(known.has(s.target),quest.id + '/' + s.id + ' ' + s.target);
  }
  for (const target of ['unregistered','wangyue_fullmoon','zifu_5','zhuji_peak']) {
    assert.equal(q.stepDone({action:'cultivate',target},'cultivate'),false);
  }
  assert.equal(q.stepDone({action:'cultivate',target:'unregistered'},'cultivate','unregistered'),false);
});

test('Q04 拒绝拜师不能使用青池静室，错误所在地与钱不足均无后果', () => {
  const {p,q,w} = full();
  w.currentScene='xiuyue_zong';
  p.worldFlags.stayed_lijia=true;
  assert.equal(q.resolveStepChoice('q3_1','in_sect'),false);
  assert.equal(q.resolveStepChoice('q3_1','at_home'),false);
  w.currentScene='wangyue_home';
  p.lingshi=44;
  assert.equal(q.resolveStepChoice('q3_1','at_home'),false);
  assert.equal(p.questProgress.q3_1,1);
  assert.equal(p.worldFlags.caiqi_home,undefined);
  assert.equal(p.lingshi,44);
});

test('Q04 提议不结算，执行时重新校验地点、功法和费用，成功通知只发一次奖励', () => {
  const {p,q,w} = full();
  const before = p.yuehua;
  assert.ok(q.resolveStepChoice('q3_1','at_home'));
  assert.equal(p.questProgress.q3_1,1);
  assert.equal(p.worldFlags.caiqi_home,undefined);
  assert.equal(p.yuehua,before);
  assert.equal(p.lingshi,100);
  assert.equal(q.resolveStepChoice('q3_1','at_home'),false);
  w.currentScene = 'xiuyue_zong';
  assert.equal(p.doCaiqi(),false);
  w.currentScene = 'wangyue_home';
  p.equipGongfa('gfa_taiyin_y1');
  assert.equal(p.doCaiqi(),false);
  p.equipGongfa('gfa_taiyin_y3');
  p.lingshi=44;
  assert.equal(p.doCaiqi(),false);
  assert.equal(p.lingshi,44);
  p.lingshi=45;
  assert.ok(p.doCaiqi());
  assert.equal(p.caiqi,true);
  assert.equal(p.lingshi,0);
  assert.equal(p.questProgress.q3_1,2);
  assert.equal(p.worldFlags.caiqi_home,true);
  assert.equal(p.doCaiqi(),false);
  q.notify('caiqi');
  assert.equal(p.yuehua,before+20);
  assert.equal(p.questProgress.q3_1,2);
});

test('Q04 采气计划既要有门人资格又要身在门内，换地点后可重新选', () => {
  const {p,q,w} = full();
  p.worldFlags.joined_qingchi=true;
  w.currentScene='xiuyue_zong';
  assert.ok(q.resolveStepChoice('q3_1','in_sect'));
  p.worldFlags.joined_qingchi=false;
  assert.equal(p.doCaiqi(),false);
  w.currentScene='dali_shan_foot';
  assert.ok(q.resolveStepChoice('q3_1','wild'));
  assert.ok(p.doCaiqi());
  assert.ok(p.worldFlags.caiqi_wild);
  assert.equal(p.worldFlags.caiqi_sect,undefined);
});

test('Q04 先采气或先破境再接主线均同步实际进度，不补收钱或地点奖励', () => {
  for (const [realm,done,idx] of [[1,true,2],[7,false,3]]) {
    const {p,q} = fixture();
    p.realm=realm; p.caiqi=done;
    if (realm===1) {p.minor=5; p.xw=180;}
    q.accept('q3_1');
    assert.equal(p.questProgress.q3_1,idx);
    assert.equal(p.lingshi,100);
    assert.equal(p.worldFlags.caiqi_home,undefined);
  }
});

test('Q04 真实推演遇到第 3 年危机，采气暂停时不扣费也不领地点奖励，续行只走余下年份', () => {
  const {p,q} = full();
  const t = game.useTimeStore(), e = game.useEventStore();
  assert.ok(q.resolveStepChoice('q3_1','at_home'));
  const start = p.lingshi;
  const result = game.runRetreat('caiqi');
  assert.equal(result.ok,false);
  assert.equal(t.year,2);
  assert.equal(game.remainingYears('caiqi'),1);
  assert.equal(p.caiqi,false);
  assert.equal(p.worldFlags.caiqi_home,undefined);
  assert.equal(p.questProgress.q3_1,1);
  assert.ok(p.lingshi >= start);
  assert.ok(e.pendingEvent);
  assert.equal(game.runRetreat('caiqi').ok,false);
  assert.equal(t.year,2);
  const event=e.pendingEvent;
  e.resolveEvent(event,event.options[0].id);
  const resumed = game.runRetreat('caiqi');
  assert.ok(resumed.ok, resumed.message);
  assert.equal(t.year,3);
  assert.equal(p.worldFlags.caiqi_home,true);
  assert.equal(p.questProgress.q3_1,2);
});

test('Q04 服丹后的提议不能预先铸基，实际成功只结算一次并接取下一章', () => {
  const {p,q} = fixture({q3_1:5});
  p.completedQuests=['q1_1','q1_2','q1_3','q1_5','q2_1'];
  p.realm=7; p.minor=8; p.xw=360; p.suiyuanUsed=true;
  assert.ok(q.resolveStepChoice('q3_1','steady'));
  assert.equal(p.questProgress.q3_1,5);
  assert.equal(p.worldFlags.zhuji_steady,undefined);
  assert.equal(game.remainingYears('zhuji'),3);
  assert.equal(q.resolveStepChoice('q3_1','steady'),false);
  p.realm=8; p.minor=0; p.xw=0; p.suiyuanUsed=false;
  q.notify('breakthrough','zhuji');
  assert.equal(p.worldFlags.zhuji_steady,true);
  assert.equal(p.questProgress.q4_1,0);
  const dx=p.daoxing;
  q.notify('breakthrough','zhuji');
  assert.equal(p.daoxing,dx);
});

test('架空轨道逐年推进也不会触发李家固定年表', () => {
  const {p,w} = fixture();
  w.track='B'; game.setTrackRuntime('B');
  p.year=3;
  const e=game.useEventStore();
  e.triggerYearlyEvent();
  assert.ok(!e.eventLog.some(row=>['m13','we_1'].includes(row.event.id)));
  assert.ok(!p.worldDeclsFired.includes('we_1'));
});
