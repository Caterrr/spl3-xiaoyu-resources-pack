export const adjustmentModes = [
  {label: '移动', fields: [
    {label: '左右', unit: 'cm', min: -25, max: 25, step: 0.1, neutral: 0},
    {label: '上下', unit: 'cm', min: -25, max: 25, step: 0.1, neutral: 0},
    {label: '前后', unit: 'cm', min: -25, max: 25, step: 0.1, neutral: 0},
  ]},
  {label: '旋转', fields: [
    {label: '前后倾', unit: '°', min: -180, max: 180, step: 1, neutral: 0},
    {label: '左右转', unit: '°', min: -180, max: 180, step: 1, neutral: 0},
    {label: '左右倾', unit: '°', min: -180, max: 180, step: 1, neutral: 0},
  ]},
  {label: '缩放', fields: [
    {label: '大小', unit: '%', min: 65, max: 150, step: 1, neutral: 100},
  ]},
];

const fields = adjustmentModes.flatMap(mode => mode.fields);
export const hideEarsIndex = fields.length;
export const hideHairIndex = fields.length + 1;
export const defaultAdjustment = Object.freeze([...fields.map(field => field.neutral), 0, 0]);

function clampValue(value, field) {
  if (!Number.isFinite(value)) return field.neutral;
  const clamped = Math.max(field.min, Math.min(field.max, value));
  return Math.round(clamped / field.step) / (1 / field.step);
}

// Joining a hairstyle can reparent meshes onto the body rig.
export function hairVisibility(scene) {
  const parts = [];
  scene?.traverse(node => { if (node.isMesh && node.visible) parts.push(node); });
  return hidden => { for (const mesh of parts) mesh.visible = !hidden; };
}

// Saved looks accept scalar values. Qualify the offsets by the equipped item and wear style.
export function readHeadgearAdjustment(saved, key) {
  const prefix = key + '|';
  if (!key || typeof saved !== 'string' || !saved.startsWith(prefix) || saved.length > 160) return defaultAdjustment;
  const values = saved.slice(prefix.length).split(',').map(value => value.trim() ? Number(value) : NaN);
  if (values.length < fields.length || values.length > defaultAdjustment.length) return defaultAdjustment;
  return [...fields.map((field, index) => clampValue(values[index], field)), Number(values[hideEarsIndex] === 1), Number(values[hideHairIndex] === 1)];
}

export function saveHeadgearAdjustment(key, values) {
  if (!key) return '';
  const clean = fields.map((field, index) => clampValue(values[index], field));
  // Keep the seven-value placement and legacy ear-only saves byte compatible.
  if (values[hideHairIndex] === 1) clean.push(Number(values[hideEarsIndex] === 1), 1);
  else if (values[hideEarsIndex] === 1) clean.push(1);
  return clean.every((value, index) => value === defaultAdjustment[index]) ? '' : key + '|' + clean.join(',');
}
