import {gearBrand, gearBrandLabels} from './gear-brand-data.js?v=fd14d2cbe278';

export function createGearBrandFilter(onChange) {
  const select = document.createElement('select');
  select.className = 'gear-brand-filter';
  select.setAttribute('aria-label', '按品牌筛选');
  select.hidden = true;
  const selectedBrands = new Map();
  let group;
  let previousOptions;

  select.addEventListener('change', () => {
    selectedBrands.set(group, select.value);
    onChange();
  });

  function filter(entries, category) {
    group = category;
    const available = new Set(entries.map(gearBrand));
    const options = [...gearBrandLabels.keys()].filter(code => available.has(code));
    const optionKey = options.join(',');
    if (optionKey !== previousOptions) {
      select.replaceChildren(
        new Option('全部品牌', ''),
        ...options.map(code => {
          const option = new Option(gearBrandLabels.get(code), code);
          const icon = code === 'None' ? 'NoBrand' : code;
          option.dataset.icon = new URL('./assets/gear-brands/' + icon + '.png', import.meta.url);
          return option;
        })
      );
      previousOptions = optionKey;
    }
    select.hidden = !options.length;
    const preferred = selectedBrands.get(category);
    const brand = available.has(preferred) && preferred ? preferred : '';
    select.value = brand;
    select.classList.toggle('has-brand', Boolean(brand));
    return brand ? entries.filter(item => gearBrand(item) === brand) : entries;
  }

  return {select, filter};
}
