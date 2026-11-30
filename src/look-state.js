import {compatibleWeapon} from './pose-weapons.js?v=8a97cd933abd';

export function lookAction(state, poses) {
  const pose = poses.some(entry => entry.id === state.pose) ? state.pose : 'rest';
  return {pose, weapon: compatibleWeapon(pose, state.weapon)};
}

export function saveLookState(state, pose, weapon) {
  // The account API carries flat scalar values in state for every saved look.
  const snapshot = {...state};
  snapshot.pose = pose || 'rest';
  const equipped = compatibleWeapon(pose, weapon);
  if (equipped) snapshot.weapon = equipped;
  return snapshot;
}
