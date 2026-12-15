import {createCatalogFilter} from './catalog-filter.js?v=02862b94c2a1';
import {gearBrand, gearBrandLabels} from './gear-brand-data.js?v=fd14d2cbe278';

export function createGearBrandFilter(onChange) {
  return createCatalogFilter({
    label: '按品牌筛选',
    all: '全部品牌',
    labels: gearBrandLabels,
    keyFor: item => item.id?.startsWith('spl2:') ? item.brand : gearBrand(item),
    iconFor: code => new URL('./assets/gear-brands/' + (code === 'None' ? 'NoBrand' : code) + '.png', import.meta.url)
  }, onChange);
}
