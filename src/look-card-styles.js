// Codes are printed on cards. Keep existing assignments stable.
export const cardStyles={
  arceus:{name:'Arceus',code:''},
  glaceon:{name:'Glaceon',code:'G'},
  mew:{name:'Mew VMAX',code:'M'}
};

export function styleFromCode(code) {
  // Retired printed links still open the same outfit in the default frame.
  if (['D','S','C'].includes(code)) return 'arceus';
  return Object.keys(cardStyles).find(key=>cardStyles[key].code===code);
}
