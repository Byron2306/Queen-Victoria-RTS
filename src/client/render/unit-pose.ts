import { tileCenter, type BoardProjection } from '../board/projection';
import { topologyForWorld } from '../../sim/territory';
import type { UnitState } from '../../sim/types';
import type { OrderPlayback } from './order-playback';

export function unitPose(unit: UnitState, playback: OrderPlayback, projection: BoardProjection) {
  const shadow = unit.faction === 'obsidian';
  const heavy = unit.kind === 'king' || unit.kind === 'rook';
  const sheet = heavy ? 'heavy' : shadow ? 'shadow' : 'royal';
  const row = heavy ? Number(shadow) * 2 + Number(unit.kind === 'king')
    : ['pawn','knight','bishop','queen'].indexOf(unit.kind);
  const { cue, elapsed } = playback;
  const position = { x: 0, y: 0 };
  let column = 0, alpha = 1, facing = shadow ? -1 : 1;
  if (cue && (cue.actor === unit.id || cue.target === unit.id)) {
    const topology = topologyForWorld(cue.before).id;
    const from = tileCenter(cue.before.units[unit.id]!.position, projection, topology);
    const to = tileCenter(cue.after.units[unit.id]?.position ?? unit.position, projection, topology);
    const other = cue.actor === unit.id ? cue.target : cue.actor;
    const aim = other && cue.before.units[other];
    const dx = aim ? tileCenter(aim.position, projection, topology).x - from.x : to.x - from.x;
    if (Math.abs(dx) > 1) facing = Math.sign(dx);
    if (cue.target === unit.id && elapsed >= cue.impact) {
      const fallen = !cue.after.units[unit.id] && elapsed > cue.impact + 220;
      column = fallen ? 7 : elapsed < cue.impact + 380 ? 6 : 0;
      if (fallen) alpha = Math.min(1, (cue.duration - elapsed) / 320);
    } else if (cue.actor === unit.id) {
      const start = cue.damage ? cue.impact + 180 : 0;
      if ((to.x !== from.x || to.y !== from.y) && elapsed >= start) {
        const t = Math.min(1, (elapsed - start) / (cue.duration - start - 50));
        position.x = from.x + (to.x - from.x) * t;
        position.y = from.y + (to.y - from.y) * t;
        const stride = unit.kind==='knight' ? 3 : 4;
        const lift = unit.kind==='knight' ? 4 : heavy ? 1 : 2;
        position.y -= lift * Math.abs(Math.sin(t*Math.PI*stride));
        column = t < 1 ? Math.floor((elapsed - start) / 110) % 4 : 0;
        return { sheet, frame: row * 8 + column, alpha, facing, position };
      }
      if (cue.damage && aim && (unit.kind==='pawn' || unit.kind==='knight' || unit.kind==='king')) {
        const target = tileCenter(aim.position,projection,topology);
        const reach = unit.kind==='knight' ? .72 : .36;
        const phase = Math.max(0, Math.min(1, (elapsed-360)/(cue.impact-360)));
        const retreat = Math.max(0, 1-Math.max(0,elapsed-cue.impact)/180);
        const t = phase*phase*retreat;
        position.x = from.x + (target.x-from.x)*t*reach;
        position.y = from.y + (target.y-from.y)*t*reach - (unit.kind==='knight'?12:4)*Math.sin(t*Math.PI);
        return {sheet,frame:row*8+(elapsed<420?4:elapsed<1030?5:0),alpha,facing,position};
      }
      if (cue.damage) column = elapsed < 420 ? 4 : elapsed < 1030 ? 5 : elapsed < 1230 ? 4 : 0;
    }
  }
  return { sheet, frame: row * 8 + column, alpha, facing, position: null };
}
