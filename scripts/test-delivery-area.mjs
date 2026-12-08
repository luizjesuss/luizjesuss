import assert from 'node:assert/strict';
import {isManausPostalCode} from '../lib/delivery.ts';

assert.equal(isManausPostalCode('69005-010'),true);
assert.equal(isManausPostalCode('69099-999'),true);
assert.equal(isManausPostalCode('69415-000'),false);
assert.equal(isManausPostalCode('01001-000'),false);
assert.equal(isManausPostalCode('69000-000'),false);
console.log('Manaus delivery CEP range: OK');
