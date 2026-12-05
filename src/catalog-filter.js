export function createCatalogFilter({label, all, labels, keyFor, iconFor}, onChange) {
  const select = document.createElement('select');
  select.className = 'catalog-filter';
  select.setAttribute('aria-label', label);
  select.hidden = true;
  const selected = new Map();
  let group;
  let previousOptions;

  select.addEventListener('change', () => {
    selected.set(group, select.value);
    onChange();
  });

  function filter(entries, category) {
    group = category;
    const available = new Set(entries.map(keyFor));
    const keys = [...labels.keys()].filter(key => available.has(key));
    const optionKey = keys.join(',');
    if (optionKey !== previousOptions) {
      select.replaceChildren(new Option(all, ''), ...keys.map(key => {
        const option = new Option(labels.get(key), key);
        const icon = iconFor?.(key);
        if (icon) option.dataset.icon = icon;
        return option;
      }));
      previousOptions = optionKey;
    }
    select.hidden = !keys.length;
    const preferred = selected.get(category) ?? '';
    const value = available.has(preferred) ? preferred : '';
    select.value = value;
    select.classList.toggle('is-filtered', Boolean(value));
    return value ? entries.filter(item => keyFor(item) === value) : entries;
  }

  return {select, filter};
}
