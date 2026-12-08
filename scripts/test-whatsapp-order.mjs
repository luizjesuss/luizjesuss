import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {cancelWhatsAppOrder,releaseExpiredWhatsAppOrders} from '../lib/server/whatsapp-order.ts';

const sqlite=new DatabaseSync(':memory:');
sqlite.exec(`CREATE TABLE orders(id TEXT PRIMARY KEY,payment_method TEXT,status TEXT,expires_at_ms INTEGER,reserved_items_json TEXT);
CREATE TABLE inventory(product_id INTEGER,size TEXT,color TEXT,quantity INTEGER,PRIMARY KEY(product_id,size,color));`);
function makeStatement(sql){
  let args=[];
  return {
    bind(...values){args=values;return this},
    first(){return sqlite.prepare(sql).get(...args)??null},
    all(){return {results:sqlite.prepare(sql).all(...args)}},
    run(){return {meta:{changes:sqlite.prepare(sql).run(...args).changes}}},
  };
}
const db={
  prepare:makeStatement,
  async batch(statements){
    sqlite.exec('BEGIN');
    try{const result=statements.map(statement=>statement.run());sqlite.exec('COMMIT');return result}
    catch(error){sqlite.exec('ROLLBACK');throw error}
  },
};
const item={id:1,size:'M',color:'Preto',quantity:1};
function seed(id,status,expiresAt){
  sqlite.prepare('INSERT INTO orders VALUES(?,?,?,?,?)').run(id,'whatsapp',status,expiresAt,JSON.stringify([item]));
}
function qty(){return sqlite.prepare("SELECT quantity FROM inventory WHERE product_id=1 AND size='M' AND color='Preto'").get().quantity}
function status(id){return sqlite.prepare('SELECT status FROM orders WHERE id=?').get(id).status}

sqlite.prepare('INSERT INTO inventory VALUES(?,?,?,?)').run(1,'M','Preto',2);
seed('cancel','aguardando_confirmacao',Date.now()+60_000);
const concurrent=await Promise.all([cancelWhatsAppOrder(db,'cancel','cancelado'),cancelWhatsAppOrder(db,'cancel','cancelado')]);
assert.equal(concurrent.filter(Boolean).length,1);
assert.equal(qty(),3);
assert.equal(status('cancel'),'cancelado');
assert.equal(await cancelWhatsAppOrder(db,'cancel','cancelado'),false);
assert.equal(qty(),3);

seed('expired','aguardando_confirmacao',Date.now()-1);
await releaseExpiredWhatsAppOrders(db);
assert.equal(status('expired'),'expirado');
assert.equal(qty(),4);
await releaseExpiredWhatsAppOrders(db);
assert.equal(qty(),4);

seed('confirmed','em_separacao',Date.now()-1);
await releaseExpiredWhatsAppOrders(db);
assert.equal(status('confirmed'),'em_separacao');
assert.equal(qty(),4);
assert.equal(await cancelWhatsAppOrder(db,'confirmed','cancelado'),true);
assert.equal(qty(),5);

seed('shipped','enviado',Date.now()-1);
assert.equal(await cancelWhatsAppOrder(db,'shipped','cancelado'),false);
await releaseExpiredWhatsAppOrders(db);
assert.equal(status('shipped'),'enviado');
assert.equal(qty(),5);
console.log('WhatsApp order cancellation and expiry restock: OK');
