// A component or a model held for review can still be referenced by a saved scene.
export function listedModel(row) {
  return Boolean(row && !row.assemblyPartOf && !row.catalogHold);
}

export function sceneModelIndex(rows) {
  const choices = [], byId = new Map();
  for (const row of rows) {
    const items = Array.isArray(row.variants)
      ? row.variants.map(variant => ({...row, ...variant, variants:undefined}))
      : [row];
    for (const item of items) {
      if (!item.id || !item.glb) continue;
      // Variant fields must not lift restrictions on the entire object.
      if (item !== row && row.assemblyPartOf) item.assemblyPartOf = row.assemblyPartOf;
      if (item !== row && row.catalogHold) item.catalogHold = row.catalogHold;
      if (!byId.has(item.id)) byId.set(item.id, item);
      if (listedModel(item)) choices.push(item);
    }
  }
  return {choices, byId};
}

// The first member of an assembly supplies the single card and its preview.
export function groupModels(complete) {
  const listed=[], grouped=new Map();
  for(const item of complete){
   const key=item.assemblyGroup;
   if(!key){listed.push(item);continue;}
   if(!grouped.has(key)){
    const group={...item,name:key,mapVariants:[],mapDefaultVariantId:item.id,variants:[]};
    grouped.set(key,group);
    listed.push(group);
   }
   const group=grouped.get(key);
   // An equipment entry can also contain its own pickup form.
   const forms=item.mapVariants||[{label:item.assemblyForm,item}];
   for(const form of forms){
    group.mapVariants.push(form);
    group.variants.push(form.item);
   }
  }
  return listed;
}
