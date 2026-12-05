import {DEFAULT_HAIR_GRADIENT} from './hair-gradient.js?v=71d96082f86b';
import {compatibleWeapon} from './pose-weapons.js?v=bf5ada928323';

export function lookAction(state, poses) {
  const pose = poses.some(entry => entry.id === state.pose) ? state.pose : 'rest';
  return {pose, weapon: compatibleWeapon(pose, state.weapon)};
}

export function saveLookState(state, pose, weapon) {
  // The account API carries flat scalar values in state for every saved look.
  const snapshot = {...state};
  if (!snapshot.hairTipColor) delete snapshot.hairTipColor;
  for (const [key, value] of Object.entries(DEFAULT_HAIR_GRADIENT)) {
    if (!snapshot.hairTipColor || snapshot[key] === value) delete snapshot[key];
  }
  snapshot.pose = pose || 'rest';
  const equipped = compatibleWeapon(pose, weapon);
  if (equipped) snapshot.weapon = equipped;
  return snapshot;
}
