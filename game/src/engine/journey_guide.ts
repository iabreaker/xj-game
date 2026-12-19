import type { Journey } from './journey';
import { done, type Player } from './seasons';

const homeActions: Record<string,string[]> = {
  修行: ['practice','season','year','next','full','rest','pill'],
  山院: ['harvest','gift','keep','open','account','second','favorFruit','waitFruit','escort','work'],
  采气: ['buySky','buyRiver','bindSky','bindRiver','waitRiver','boat','favorBoat','shoal','deep','bay','noon','dawn','gather','gatherOne','gather19'],
  探访: ['memory','array','post','survey'],
};
export function actionArea(id:string) {
  return Object.keys(homeActions).find(key=>homeActions[key].includes(id)) ?? '当前';
}

export function guide(p:Player,j:Journey) {
  if(j.event||j.plan||j.stage!=='home'||p.realm!==1||j.path)return;
  if(j.first===undefined)return j.turns<8?['山院','等到第十年交果，也可先去修行。']:['山院','果子熟了。分丹后可领 8 灵石。'];
  if(p.minor>=4&&!j.account)return ['山院',j.opened?'交回账签，领 10 灵石。':'已成玉京轮，用灵识查看储物袋。'];
  if(!done(p))return ['修行',p.minor<4?'修至玉京开袋，家事来信会暂停行程。':'灵初修满 180 后就能定气。'];
  if(j.sky||j.river)return ['采气','气已备齐，核对法门后定气。'];
  if(j.boat)return ['采气',j.dawn?'晨昏候气，采满十缕。':'沿江寻一处蒲草密生的水湾。'];
  if(p.lingshi<30&&!j.riverBook)return ['山院','路资不足，可补差，或去采气页等江河传法。'];
  return ['采气',j.riverBook?'可托购两种气，或亲自备舟自采。':'天元可早成，江河须等第二十年传法。'];
}
export const confirmText: Record<string,string>={
  ridge:'后山的戊土石魈会压制坎水。选定驻地后，本卷不能搬迁。',
  bank:'渡头将迎战并火妖物。选定驻地后，本卷不能搬迁。',
  rescue:'救回船工后，守关时将从一重蓄势开始，无法再加固外阵。',
  repair:'守关时每次受击减伤 8，不能获得船工的开战蓄势。',
  inscribe:'阵图会留在族学，记入本卷小传。',
  beacon:'夜灯会留在关口，记入本卷小传。',
  guard:'留守将跳过亲自伏击，无法再领取保人战功。',
  delegate:'交由族人收尾，之后不能重打这场伏击。',
  armor:'交差时会扣 5 灵石。保护村丁不再额外消耗资源。',
  gift:'秋阳收下最后一枚丹。人情只能用于代交果或备舟其中一件事。',
  keep:'自留后不能改为让丹。蛇元丹可以在修行页使用。',
  favorFruit:'交果后，备舟需自己花一季。',
  favorBoat:'备舟后，第二批果须亲自交。',
  bindSky:'消耗小清灵气，锁定天元练气诀。后续仙基为清元风。',
  bindRiver:'消耗江中清气，锁定江河一气诀。后续仙基为浩瀚海。',
  forge:'铸基后不能换道统。此前的手动存档仍然可以读取。',
  cancel:'尚未使用的预留款将释放。已经过去的季节不会退回。',
};
