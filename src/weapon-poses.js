const families = {Blst:'Blaster', Brsh:'Brush', Chrg:'Charger', Mnvr:'Maneuver', Rllr:'Roller',
  Sber:'Saber', Shlt:'Shelter', Shtr:'Shooter', Slsh:'Slosher', Spnr:'Spinner', Strn:'Stringer'};
const groups = ['武器入场', '武器店试拿', '武器动作', '武器姿势 尚兴广场', '武器姿势'];
export const currentWeapon = '当前武器';

export function poseClass(id) {
  const match = /^Emote_Win_([A-Z][a-z]{3})[A-Za-z]*\d+_EdWait$/.exec(id)
    || /^ToHumanStandby_([A-Z][a-z]{3})00$/.exec(id)
    || /^Shop_Wait_([A-Z][a-z]{3})$/.exec(id);
  return match ? families[match[1]] : undefined;
}
export function compatibleWeapon(pose, key) {
  return typeof key === 'string' && key.split('/')[0] === poseClass(pose) ? key : '';
}
export function weaponHand(pose) {
  return /^(?:Emote_Win_Strn0[23]_EdWait|ToHumanStandby_Strn00|Shop_Wait_Strn)$/.test(pose) ? 'L' : 'R';
}
export function poseGroups(poses) {
  const available = new Set(poses.map(p => p.group).filter(Boolean));
  const result = [];
  for (const group of available) {
    if (groups.includes(group)) {
      for (const name of groups) if (available.delete(name)) result.push(name);
    } else result.push(group);
  }
  return result;
}
export function groupPoses(poses, group, key) {
  if (group === currentWeapon) {
    return groups.flatMap(name => poses.filter(p => p.group === name && compatibleWeapon(p.id, key)));
  }
  return group ? poses.filter(p => p.group === group) : poses;
}
export function poseCaption(pose, group) {
  if (pose.id === 'win15') return '斜举手';
  if (group === currentWeapon && !/^Emote_Win_\w{4}[A-Za-z]/.test(pose.id)) {
    return pose.group === '武器动作' ? '胜利动作' : pose.group;
  }
  return pose.label;
}
