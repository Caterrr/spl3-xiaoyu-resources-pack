// Codes are printed on cards. Keep existing assignments stable.
export const cardStyles={
  arceus:{name:'Arceus',code:''},
  glaceon:{name:'Glaceon',code:'G'},
  mew:{name:'Mew VMAX',code:'M'},
  gholdengo:{name:'Gholdengo',code:'D'},
  sylveon:{name:'Sylveon VMAX',code:'S'},
  chiyu:{name:'Chi-Yu ex',code:'C'}
};

export function styleFromCode(code) {
  return Object.keys(cardStyles).find(key=>cardStyles[key].code===code);
}
