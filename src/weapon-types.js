const types = [
  ['Shooter', '射击枪', '00'],
  ['Blaster', '爆破枪', '01'],
  ['Maneuver', '双枪', '02'],
  ['Spinner', '旋转枪', '03'],
  ['Charger', '蓄力狙击枪', '04'],
  ['Roller', '滚筒', '05'],
  ['Brush', '笔刷', '06'],
  ['Slosher', '泼桶', '07'],
  ['Shelter', '伞', '08'],
  ['Stringer', '猎鱼弓', '09'],
  ['Saber', '刮水刀', '10']
];

export const weaponTypeLabels = new Map(types.map(([family, label]) => [family, label]));
const iconCodes = new Map(types.map(([family, , icon]) => [family, icon]));

export function weaponType(item) {
  if (weaponTypeLabels.has(item.weaponFamily)) return item.weaponFamily;
  const name = (item.source || item.name).replace(/^WmnG?_/, '');
  return name.startsWith('Roller_Brush') ? 'Brush' : name.split('_')[0];
}

export function weaponTypeIcon(family) {
  return new URL('./assets/weapon-types/' + iconCodes.get(family) + '.png', import.meta.url);
}
