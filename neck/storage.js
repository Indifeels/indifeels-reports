import {rowKey} from './model.js';
export function storeFor(sb,owner){
  const key='ir-personal-check-ins-v1:'+owner;
  function read(){
    const rows=JSON.parse(localStorage.getItem(key)||'[]');
    if(!Array.isArray(rows))throw Error();
    return rows;
  }
  return {
    hint:'This browser only · use a personal device',
    async list(){return read()},
    async save(entry){
      const rows=read().filter(r=>rowKey(r)!==rowKey(entry));
      rows.push(entry);
      localStorage.setItem(key,JSON.stringify(rows));
    },
    async remove(entry){
      localStorage.setItem(key,JSON.stringify(read().filter(r=>rowKey(r)!==rowKey(entry))));
    }
  };
}
