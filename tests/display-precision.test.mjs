import test from 'node:test';
import assert from 'node:assert/strict';
import { exactValue } from '../src/components/market/format.ts';

test('exact readings retain decimal precision, scale ratios without floats, and distinguish zero from missing', () => {
  const reading = { asset: 'btc', metric: 'price', unit: 'USD' };
  assert.equal(
    exactValue({ ...reading, value: '12345678901234567890.123456789' }),
    '12345678901234567890.123456789 USD',
  );
  assert.equal(exactValue({ ...reading, value: '0' }), '0 USD');
  assert.equal(exactValue({ ...reading, value: null }), null);
  assert.equal(
    exactValue({ ...reading, metric: 'change24h', unit: 'ratio', value: '0.000000000000000123' }),
    '+0.0000000000000123%',
  );
  assert.equal(
    exactValue({ ...reading, metric: 'change24h', unit: 'ratio', value: '-0.1234567890123456789' }),
    '-12.34567890123456789%',
  );
  assert.equal(exactValue({ ...reading, metric: 'change24h', unit: 'ratio', value: '0' }), '0%');
  assert.equal(exactValue({ ...reading, unit: 'ratio', value: '1.2' }), '120%');
  assert.equal(exactValue({ ...reading, unit: 'token', value: '21000000' }), '21000000 BTC');
});
