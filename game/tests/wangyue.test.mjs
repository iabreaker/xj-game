import test from 'node:test';
import assert from 'node:assert/strict';
import { loadGame } from './lib/load-game.mjs';

const g = loadGame(`
  export { usePlayerStore as player } from './src/stores/player';
  export { useWorldStore as world } from './src/stores/world';
  export { useTimeStore as time } from './src/stores/time';
  export { useFactionStore as faction } from './src/stores/faction';
  export { useEventStore as events } from './src/stores/event';
  export { useQuestStore as quest } from './src/stores/quest';
  export { getNPCRuntimes as npcs, isNpcPresent } from './src/engine/npc_ai';
  export { getNPC } from './src/data/npcs';
  export { actInPrologue as act } from './src/engine/wangyue';
  export { startNewGame as start } from './src/engine/new_game';
  export { checkpoint, readChapter, chapterList, forgetChapter, hasReadPrologue } from './src/engine/chapter_saves';
  export { applySnapshot as apply, captureSnapshot as capture } from './src/engine/snapshot';
  export { exportSaveCode, importSaveCode } from './src/engine/save';
`);

function setup(mode = 'wangyue') {
  g.setActivePinia(g.createPinia());
  assert.ok(g.start('旁支', 'lijia', 'A', mode));
  return { p: g.player(), t: g.time(), w: g.world(), e: g.events(), q: g.quest() };
}
const roundtrip = snap => g.importSaveCode(g.exportSaveCode(snap));

test('Q05 旧高境 XJ1、旧裸档和中途主线保持原有进度', () => {
  const { p, t, w, q } = setup('classic');
  p.questProgress = { q3_1: 3 };
  p.realm = 7;
  p.gongfa = 'gfa_yuzhen_y1';
  p.dao = 'yuzhen';
  p.lingshi = 371;
  p.age = 54;
  p.year = t.year = 42;
  w.currentScene = 'xiuyue_zong';
  g.npcs().li_changhu.alive = false;
  const old = roundtrip(g.capture());
  assert.ok(!('wangyue' in old.player));
  for (const payload of [old, old.player]) {
    g.start('另一局','lijia','A','recap');
    g.act('path');
    assert.ok(g.apply(roundtrip(payload)).ok);
    assert.equal(p.wangyue, undefined);
    assert.equal(p.lingshi,371);
    assert.equal(t.year,42);
    assert.deepEqual([p.realm,p.dao,p.gongfa],[7,'yuzhen','gfa_yuzhen_y1']);
    assert.equal(q.mainLine.stepIdx,3);
    assert.deepEqual(p.questProgress,{q3_1:3});
    if (payload === old) {
      assert.equal(w.currentScene,'xiuyue_zong');
      assert.equal(g.npcs().li_changhu.alive,false);
    }
  }
});

test('Q05 旧存档缺部分可选字段时不继承另一角色的主修、境界道果或计划', () => {
  const {p} = setup('classic');
  const raw = roundtrip(g.capture()).player;
  p.gongfa = 'gfa_taiyin_y3';
  p.goldType = '正位';
  p.retreatProgress = { key:'old', remaining:2 };
  assert.ok(g.apply(raw).ok);
  assert.deepEqual([p.gongfa,p.goldType,p.retreatProgress],[undefined,undefined,undefined]);
});

test('Q05 缺主修的旧档须本人核对，采气与筑基锁定仍生效', () => {
  const {p}=setup('classic');
  p.realm=1;
  p.caiqi=true;
  p.dao='taiyin';
  p.gongfaLearned=['gfa_taiyin_y3','gfa_yuzhen_y1','gfa_taiyin_y1'];
  const old=roundtrip(g.capture());
  assert.ok(g.apply(old).ok);
  assert.equal(p.gongfa,undefined);
  assert.equal(p.equipGongfa('gfa_yuzhen_y1'),false);
  assert.equal(p.equipGongfa('gfa_taiyin_y1'),false);
  assert.ok(p.equipGongfa('gfa_taiyin_y3'));
  old.player.realm=8;
  old.player.caiqi=false;
  delete old.player.dao;
  assert.ok(g.apply(old).ok);
  assert.equal(p.dao,undefined);
  assert.ok(p.equipGongfa('gfa_yuzhen_y1'));
  assert.equal(p.dao,'yuzhen');
  assert.equal(p.equipGongfa('gfa_taiyin_y3'),false);
  assert.ok(g.apply(roundtrip(g.capture())).ok);
  assert.deepEqual([p.dao,p.gongfa],['yuzhen','gfa_yuzhen_y1']);
});

for (const mode of ['wangyue','recap']) {
  for (const river of ['cover','path']) for (const duty of ['men','book']) for (const question of ['seal','bag']) {
    test('Q06 ' + [mode,river,duty,question].join(' / ') + ' · 每步读档并重复提交', () => {
      const {p,t,e,w,q} = setup(mode);
      const act = id => {
        assert.equal(g.act(id),true);
        const snap = roundtrip(g.capture());
        assert.ok(g.apply(snap).ok);
        assert.equal(g.act(id),false);
        assert.deepEqual(p.wangyue,snap.player.wangyue);
      };
      assert.equal(w.currentSubScene,'luweidang');
      assert.equal(g.isNpcPresent('si_yuanbai'),false);
      assert.equal(g.act('book'),false);
      const relation=p.getNPCRelation('li_xiangping');
      act(river);
      assert.equal(p.getNPCRelation('li_xiangping'),relation+(river==='cover'?5:0));
      if (mode === 'wangyue') {
        assert.equal(t.year,1);
        act('years');
        assert.equal(g.npcs().li_changhu.alive,true);
        act('tie');
      }
      assert.deepEqual([t.year,p.year,p.age],[3,3,15]);
      assert.equal(g.npcs().li_changhu.alive,false);
      assert.equal(g.npcs().li_xuanxuan.age,0);
      assert.equal(p.npcSuccessor.li_changhu,'li_xiangping');
      assert.equal(p.log.filter(l=>l.text.includes('未结之事')).length,1);
      act(duty);
      assert.deepEqual([t.year,t.season,t.month,t.day,p.year,p.age],[8,0,1,1,8,20]);
      assert.equal(g.npcs().si_yuanbai.location,'wangyue_home');
      assert.equal(g.npcs().li_xuanxuan.age,5);
      assert.equal(g.npcs().li_mutian.age,72);
      act(question);
      assert.deepEqual([p.wangyue.river,p.wangyue.duty,p.wangyue.question],[river,duty,question]);
      assert.equal(p.wangyue.node,'M04');
      assert.equal(w.currentSubScene,'zhengyuan');
      assert.equal(g.npcs().li_chijing.location,'xiuyue_zong');
      assert.equal(g.npcs().si_yuanbai.location,'xiuyue_zong');
      assert.equal(p.log.filter(l=>l.text.includes('司元白到访')).length,1);
      act('ask');
      assert.equal(p.wangyue.question,question);
      assert.equal(p.wangyue.askedBoth,true);
      assert.deepEqual(p.worldDeclsFired,['we_1','we_2']);
      assert.deepEqual([p.lingshi,p.ap,p.realm,p.xw,p.yuehua],[0,8,0,0,0]);
      assert.deepEqual([p.inventory,p.gongfaLearned,p.spells,p.completedQuests],[[],[],[],[]]);
      assert.equal(e.pendingEvent,null);
      assert.equal(q.mainLine,null);
    });
  }
}

test('Q06 新章不允许旧主线、年表、俸禄、挂机或直接开窍', () => {
  const {p,t,q,w,e} = setup();
  q.autoAcceptMain();
  assert.equal(q.accept('q1_1'),false);
  assert.equal(q.accept('sq_hunt'),false);
  assert.equal(w.setTrack('B'),false);
  assert.equal(g.start('不合出身','qingchi','A','wangyue'),null);
  assert.equal(g.start('不合轨道','lijia','B','recap'),null);
  assert.equal(g.faction().quarterlyIncome(),0);
  assert.equal(g.faction().yearlyIncome(),0);
  t.startAuto('season');
  assert.equal(t.autoTimer,null);
  t.advanceSeason();
  t.advanceYear();
  assert.equal(t.advanceYears(8).yearsAdvanced,0);
  e.triggerYearlyEvent();
  p.openLingQiao();
  assert.equal(p.learnGongfa('gfa_taiyin_y3'),false);
  assert.deepEqual([t.year,p.year,p.realm,p.lingshi,e.pendingEvent],[1,1,0,0,null]);
  assert.deepEqual([p.questProgress,p.completedQuests,q.availableList],[{},[],[]]);
});

test('Q07 新旧局交替清空定时器、事件、动态人物和前局计划', () => {
  const {p,t,e,w,q}=setup('classic');
  assert.equal(e.pendingEvent.id,'m1');
  p.retreatProgress={key:'old',remaining:1};
  const old=roundtrip(g.capture());
  t.startAuto('year');
  assert.ok(t.autoTimer);
  g.start('乙','lijia','A','recap');
  assert.equal(t.autoTimer,null);
  assert.equal(e.pendingEvent,null);
  assert.equal(p.retreatProgress,undefined);
  g.act('cover');
  const chapter=roundtrip(g.capture());
  assert.ok(g.getNPC('li_xuanxuan'));
  assert.ok(g.apply(old).ok);
  assert.equal(g.getNPC('li_xuanxuan'),undefined);
  assert.equal(q.mainLine.quest.id,'q1_1');
  assert.equal(p.retreatProgress.remaining,1);
  assert.ok(g.apply(chapter).ok);
  assert.ok(g.getNPC('li_xuanxuan'));
  assert.equal(q.mainLine,null);
  g.start('丙','sanxiu','B');
  assert.equal(w.track,'B');
  assert.equal(p.wangyue,undefined);
  assert.equal(g.getNPC('li_xuanxuan'),undefined);
  assert.deepEqual([t.year,p.age,e.pendingEvent.id,e.eventLog.length],[1,13,'m1',1]);
  assert.equal(q.mainLine,null);
});

test('Q07 章节版本或时间矛盾时拒绝导入，当前档不变', () => {
  const {p}=setup();
  const future=g.capture();
  future.player.wangyue.version=2;
  assert.equal(g.apply(future).ok,false);
  future.player.wangyue.version=1;
  future.time.year=8;
  assert.equal(g.apply(future).ok,false);
  assert.equal(p.wangyue.node,'M01');
  assert.equal(p.year,1);
});

test('Q07 每局独立保存，回顾解锁，旧自动档保持原样', t=>{
  const db=new Map([['xj_autosave_v1','之前的自动档']]);
  const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    get length(){return db.size;}, key:i=>[...db.keys()][i], getItem:k=>db.get(k),
    setItem:(k,v)=>db.set(k,v), removeItem:k=>db.delete(k),
  }});
  t.after(()=>{if(prior) Object.defineProperty(globalThis,'localStorage',prior); else delete globalThis.localStorage;});
  setup();
  const key=g.checkpoint();
  assert.ok(key);
  assert.equal(g.hasReadPrologue(),false);
  for(const id of ['path','years','tie','book','bag']) {
    assert.ok(g.act(id));
    assert.equal(g.checkpoint(key),key);
  }
  assert.equal(g.hasReadPrologue(),true);
  g.start('第二局','lijia','A','recap');
  const other=g.checkpoint();
  assert.notEqual(key,other);
  assert.equal(g.chapterList().length,2);
  assert.equal(g.readChapter(key).player.wangyue.node,'M04');
  assert.equal(g.readChapter(other).player.wangyue.node,'M01');
  g.forgetChapter(other);
  assert.equal(g.chapterList().length,1);
  assert.equal(db.get('xj_autosave_v1'),'之前的自动档');
});

function beforeInitiation() {
  const state=setup('recap');
  for (const id of ['cover','men','seal']) assert.ok(g.act(id));
  return state;
}

test('Q08 测窍、守密与领法独立结算，旧版开窍无效',()=>{
  const {p}=beforeInitiation();
  assert.equal(g.act('promise'),false);
  assert.equal(g.act('learn'),false);
  assert.ok(g.act('test'));
  p.openLingQiao();
  assert.deepEqual(p.gongfaLearned,[]);
  assert.ok(g.act('promise'));
  assert.equal(g.act('promise'),false);
  assert.equal(p.gongfa,'gfa_taiyin_y1');
  assert.deepEqual(p.gongfaLearned,['gfa_taiyin_y1']);
  assert.deepEqual([p.zhong,p.lingshi,p.realm,p.spells,p.inventory],[false,4,0,[],[]]);
  assert.equal(g.act('finish'),false);
  assert.equal(g.act('arrow'),false);
});

for(const auto of [true,false]) for(const demo of ['arrow','target']) {
  test('Q09～10 中途读档 · '+(auto?'修至凝轮':'逐次吐纳')+' · '+demo,()=>{
    const {p,w}=beforeInitiation();
    const step=id=>{
      assert.ok(g.act(id),id);
      const snap=roundtrip(g.capture());
      assert.ok(g.apply(snap).ok);
    };
    for(const id of ['test','promise','breathe']) step(id);
    assert.deepEqual([p.ap,p.wangyue.breath,p.realm],[7,27,0]);
    if(auto) step('finish');
    else {
      step('breathe');
      assert.equal(p.wangyue.breath,54);
      step('breathe');
    }
    assert.deepEqual([p.realm,p.minor,p.xw,p.ap,p.wangyue.breath],[1,0,0,5,81]);
    assert.equal(g.act('breathe'),false);
    assert.equal(g.act('finish'),false);
    assert.deepEqual(p.spells,[]);
    step('yard');
    assert.equal(w.currentSubScene,'yanwu');
    assert.equal(g.act(demo),false);
    step('learn');
    assert.equal(g.act('learn'),false);
    step(demo);
    assert.equal(g.act(demo),false);
    assert.equal(p.wangyue.node,'M07');
    assert.equal(w.currentSubScene,'zhengyuan');
    step('review');
    assert.equal(g.act('review'),false);
    assert.equal(p.wangyue.demo,demo);
    assert.deepEqual([p.ap,p.lingshi,p.spells],[4,4,['jinguang']]);
  });
}

test('Q09 余力不足不推进也不透支',()=>{
  const {p}=beforeInitiation();
  for(const id of ['test','promise','breathe']) assert.ok(g.act(id));
  p.ap=1;
  assert.equal(g.act('finish'),false);
  assert.deepEqual([p.ap,p.wangyue.breath],[1,27]);
});
