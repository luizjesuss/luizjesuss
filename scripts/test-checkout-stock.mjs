import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {aggregateLineItems} from '../lib/server/checkout-stock.ts';

const sameVariant=[
  {id:29,size:'P/M',color:'Preto',quantity:1,unitCents:1000},
  {id:29,size:'P/M',color:'Preto',quantity:1,unitCents:1000},
];
assert.deepEqual(aggregateLineItems(sameVariant),[
  {id:29,size:'P/M',color:'Preto',quantity:2,unitCents:1000},
]);
assert.throws(()=>aggregateLineItems([{...sameVariant[0],quantity:6},{...sameVariant[1],quantity:5}]),/Revise tamanho/);

const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../drizzle/0001_store.sql',import.meta.url),'utf8'));
db.exec(readFileSync(new URL('../drizzle/0002_embedded_checkout.sql',import.meta.url),'utf8'));
db.prepare('INSERT INTO inventory(product_id,size,color,quantity) VALUES(?,?,?,?)').run(29,'P/M','Preto',1);

function reserve(id,quantity){
  db.exec('BEGIN IMMEDIATE');
  try{
    db.prepare("INSERT INTO orders(id,customer_name,customer_phone,street,address_number,neighborhood,items_json,subtotal_cents,delivery_cents,total_cents,payment_method,status) VALUES(?,'Cliente','92999999999','Rua','1','Centro',?,1000,1000,2000,'mercado_pago','aguardando_pagamento')")
      .run(id,JSON.stringify([{id:29,size:'P/M',color:'Preto',quantity}]));
    db.prepare('UPDATE inventory SET quantity=quantity-? WHERE product_id=? AND size=? AND color=?')
      .run(quantity,29,'P/M','Preto');
    db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error}
}

assert.throws(()=>reserve('too-many',2),/CHECK constraint failed/);
assert.equal(db.prepare('SELECT count(*) AS n FROM orders').get().n,0);
assert.equal(db.prepare('SELECT quantity FROM inventory').get().quantity,1);

// Both buyers could observe one unit before either submits the atomic batch.
const buyerAObserved=db.prepare('SELECT quantity FROM inventory').get().quantity;
const buyerBObserved=db.prepare('SELECT quantity FROM inventory').get().quantity;
assert.equal(buyerAObserved,1);
assert.equal(buyerBObserved,1);
reserve('first',1);
assert.throws(()=>reserve('second',1),/CHECK constraint failed/);
assert.equal(db.prepare('SELECT count(*) AS n FROM orders').get().n,1);
assert.equal(db.prepare('SELECT quantity FROM inventory').get().quantity,0);
db.close();
console.log('Checkout stock aggregation and atomic rollback passed.');
