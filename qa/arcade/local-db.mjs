import {DatabaseSync} from 'node:sqlite';

export function memoryDB(){
  const db=new DatabaseSync(':memory:');
  return {
    prepare(sql){
      const query=()=>db.prepare(sql);
      let values=[];
      return {
        bind(...args){values=args;return this},
        first(){return query().get(...values)},
        all(){return {results:query().all(...values)}}
      };
    },
    batch(queries){return Promise.resolve(queries.map(q=>q.all()))}
  };
}
