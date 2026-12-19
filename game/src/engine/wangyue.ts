import { usePlayerStore } from '../stores/player';
import { useWorldStore } from '../stores/world';
import { useTimeStore } from '../stores/time';
import { getNPCRuntimes } from './npc_ai';
import { settleChanghu } from '../stores/event';
import { cardMetaOf } from '../data/npc_cards';

export type Prologue = {
  version: 1;
  node: 'M01' | 'home' | 'gate' | 'M02' | 'M03' | 'M04';
  recap: boolean;
  river?: 'cover' | 'path';
  duty?: 'book' | 'men';
  question?: 'seal' | 'bag';
  askedBoth?: boolean;
};

export const pages = {
  M01: {
    title: '鱼篓里的光', place: '眉尺河 · 芦苇荡',
    story: '篓底忽然透出一线青光。项平把湿漉漉的蓑衣盖上去，攥住你的袖口。苇丛里，几根芦秆朝岸边倒了下来。',
    voice: '「有人来了。你替我瞧一眼？」',
    short: '项平在河里捞到一面鉴子。有人穿过芦苇朝你们走来。',
    options: [
      ['cover', '迎上去，挡住来人', '让项平先走 · 与项平交情 +5'],
      ['path', '猫腰钻进苇荡', '跟一段路 · 记下水边小径'],
    ],
  },
  home: {
    title: '门缝里的月光', place: '黎泾村 · 李宅正院',
    story: '木田公叫你把院门关好。那夜起，门里的人偶尔提到镜上浮出的字。到夏至，尺泾受了符种，接引八十一缕月华。你在门外，只见一道白光从脚下漫过。',
    voice: '天亮时，手里那根顶门的木棍已经被汗浸透了。', short: '',
    options: [['years', '把木棍放回门后', '转至第三年 · 再回李宅']],
  },
  gate: {
    title: '院门前', place: '黎泾村 · 李宅门前',
    story: '长湖蹲在门槛上，用牙咬断麻绳。散在脚边的秤砣、账册、竹尺，样样都要收进那只竹箱里。他腾出一只手，朝你招了招。',
    voice: '「帮我按住箱盖。绳结留活的，过几日还用得着。」', short: '',
    options: [['tie', '替他系个活结', '把竹箱收进屋里']],
  },
  M02: {
    title: '空下来的座位', place: '黎泾村 · 李宅正院',
    story: '白幡挂上了门楣。你解开竹箱上的活结，把东西一件件摆好。长湖的椅子还在原处，桌边却少了一双筷子。',
    voice: '项平接了外务。通崖在院里数人手，两边都缺人。',
    short: '门前与长湖最后一面之后，院里办了白事。项平接掌外务，家里还有两件急事。',
    options: [
      ['book', '接过长湖的旧账册', '记下往来商户，日后可循账找差事'],
      ['men', '替通崖点齐村丁', '认熟人手，日后备箭有人搭手'],
    ],
  },
  M03: {
    title: '青衣客来', place: '黎泾村 · 李宅正院',
    story: '春雨落在檐前，偏偏绕开了青衣客的肩头。尺泾凝成周行轮，今日要随青穗峰的司元白远行。通崖捧着玉印，项平怀里多了三卷木简。廊下的镜光悄悄暗了。',
    voice: '客人临行前回过头来。「还有什么想问的？」',
    short: '尺泾将随司元白离家。临行前，你有机会问客人一句话。',
    options: [
      ['seal', '问玉印上的村落', '记住古黎道的方向'],
      ['bag', '问打不开的袋子', '记下启袋的窍门'],
    ],
  },
  M04: {
    title: '檐下送别', place: '黎泾村 · 李宅正院',
    story: '雨一停，院里只剩下一行淡淡的脚印。尺泾已随司元白去了青穗峰，往后便靠家书往来。项平收起木简，唤你到正院等候测窍。',
    voice: '序章完 · 下回「旁支测窍」', short: '', options: [],
  },
} as const;

// 选择本身就是对应节点的结算凭据。回顾只跳过两段无分支的过场。
export function validPrologue(c: Prologue, year: number): boolean {
  const i = ['M01', 'home', 'gate', 'M02', 'M03', 'M04'].indexOf(c.node);
  return c.version === 1 && typeof c.recap === 'boolean' && i >= 0
    && (c.askedBoth === undefined || (i === 5 && c.askedBoth === true))
    && !(c.recap && (i === 1 || i === 2)) && year === [1, 1, 3, 3, 8, 8][i]
    && (i > 0 ? c.river === 'cover' || c.river === 'path' : c.river === undefined)
    && (i > 3 ? c.duty === 'book' || c.duty === 'men' : c.duty === undefined)
    && (i > 4 ? c.question === 'seal' || c.question === 'bag' : c.question === undefined);
}

function cutTo(year: 3 | 8) {
  const t = useTimeStore(), p = usePlayerStore();
  const elapsed = year - t.year;
  t.year = p.year = year;
  t.season = 0;
  t.month = t.day = 1;
  p.age = 12 + year;
  // 只校准纪年，生卒与出场窗口沿用人物卡。此处不调用季度/年度推演。
  for (const rt of Object.values(getNPCRuntimes()!)) {
    if (!rt.alive) continue;
    const birth = cardMetaOf(rt.id).birthYear;
    rt.age = birth === undefined ? rt.age + elapsed : Math.max(0, year - birth);
  }
}

function funeral() {
  const p = usePlayerStore();
  settleChanghu();
  (p.npcSuccessor ??= {}).li_changhu = 'li_xiangping';
  p.addLog('李长湖 · 未结之事。外务交予李项平。', 'death');
  p.wangyue!.node = 'M02';
}

export function actInPrologue(action: string): boolean {
  const p = usePlayerStore(), c = p.wangyue;
  if (!c || !validPrologue(c, p.year) || !getNPCRuntimes()) return false;
  const rt = getNPCRuntimes()!;
  if (c.node === 'M04' && action === 'ask' && !c.askedBoth) {
    c.askedBoth = true;
    p.addLog('在正院补问了送别那日的另一件事。', 'main');
    return true;
  }
  if (!pages[c.node].options.some(row => row[0] === action)) return false;
  switch (c.node) {
    case 'M01':
      c.river = action === 'cover' ? 'cover' : 'path';
      if (c.river === 'cover') p.adjustNPCRelation('li_xiangping', 5);
      p.addLog(c.river === 'cover' ? '替项平遮掩，交情 +5。' : '循苇荡认出了水边小径。', 'main');
      useWorldStore().currentSubScene = 'zhengyuan';
      c.node = 'home';
      if (!c.recap) break;
      // 快速回顾也执行门外值守和第三年的交接。
    case 'home':
      p.addLog('夏至门外值守，尺泾受符接引。', 'main');
      cutTo(3);
      p.worldDeclsFired!.push('we_1');
      c.node = 'gate';
      if (!c.recap) break;
    case 'gate':
      funeral();
      break;
    case 'M02':
      c.duty = action === 'book' ? 'book' : 'men';
      p.addLog(c.duty === 'book' ? '接过长湖的旧账。' : '替通崖点齐村丁。', 'main');
      cutTo(8);
      p.worldDeclsFired!.push('we_2');
      rt.si_yuanbai.location = 'wangyue_home';
      p.addLog('第八年春，司元白到访。', 'main');
      c.node = 'M03';
      break;
    case 'M03':
      c.question = action === 'seal' ? 'seal' : 'bag';
      rt.li_chijing.location = rt.si_yuanbai.location = 'xiuyue_zong';
      rt.li_chijing.locationUntil = 25;
      p.addLog('尺泾随司元白离家。玉印、储物袋与三卷木简留在正院。', 'main');
      c.node = 'M04';
      break;
    default: return false;
  }
  return true;
}
