import assert from 'node:assert/strict';
import {normalizeCustomerPhone} from '../lib/server/customer-phone.ts';

assert.equal(normalizeCustomerPhone('(92) 98435-2884'),'92984352884');
assert.equal(normalizeCustomerPhone('+55 (92) 98435-2884'),'92984352884');
assert.equal(normalizeCustomerPhone('55 92 8435-2884'),'9284352884');
console.log('Customer phone normalization: OK');
