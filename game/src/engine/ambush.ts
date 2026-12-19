// 专属遭遇，不经旧版掉落、首战保护和随机技能。
export interface Fight {
  turn: number; hp: number; mana: number; snake: number; cd: number;
  hurt: boolean; bait: number; slope: number;
}
export const freshFight = (): Fight => ({
  turn:1, hp:80, mana:50, snake:60, cd:0, hurt:false, bait:0, slope:0,
});
export function moves(f: Fight, arrows: boolean, stone: boolean): string[][] {
  if (f.turn === 1) return [
    ['flash','金光偏首','法力 −15 · 厚鳞仅受 4 伤，保住村丁'],
    ['shield','掩护撤人','自身 −10 生机，村丁无伤'],
    ['rush','抢攻','厚鳞仅受 4 伤，村丁遇险'],
  ];
  if (!f.slope) return [
    ...(arrows ? [['volley','附箭齐射','伤 10 · 直接引到坡下']] : []),
    ['bait','贴身诱敌','自身 −12 · 伤 3 · 还需 '+(2-f.bait)+' 次'],
  ];
  return [
    ...(stone && f.slope===1 ? [['drop','斩绳落石','仅此回合 · 压住蛇身，村丁收尾']] : []),
    ...(!f.cd && f.mana>=15 ? [['jaw','金光击颚','法力 −15 · 伤 32']] : []),
    ['strike','合击','伤 16 · 它若未死，反击 16'],
  ];
}
export function resolve(f: Fight, action: string, armor: boolean): Fight {
  const n={...f,turn:f.turn+1,cd:Math.max(0,f.cd-1)};
  if(action==='flash'||action==='jaw'){ n.mana-=15; n.cd=1; }
  switch(action){
    case 'flash': n.snake-=4; break;
    case 'rush': n.snake-=4; n.hurt=!armor; break;
    case 'shield': n.hp-=10; break;
    case 'volley': n.snake-=10; n.slope=1; break;
    case 'bait': n.hp-=12; n.snake-=3; if(++n.bait===2) n.slope=1; break;
    case 'drop': n.snake=0; break;
    case 'jaw':
    case 'strike':
      n.slope++;
      n.snake-=action==='jaw'?32:16;
      if(n.snake>0) n.hp-=16;
      break;
  }
  return n;
}
