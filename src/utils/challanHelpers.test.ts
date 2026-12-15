import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateChallanTotals,
  formatChallanQty,
  parseNumericCell,
  resolveItemBalanceQty,
} from './challanHelpers';

test('parseNumericCell handles numbers, commas, dashes, and blanks', () => {
  assert.equal(parseNumericCell(250000), 250000);
  assert.equal(parseNumericCell('250,000'), 250000);
  assert.equal(parseNumericCell('-'), 0);
  assert.equal(parseNumericCell(''), 0);
  assert.equal(parseNumericCell(undefined), 0);
});

test('resolveItemBalanceQty returns dash when fully delivered and remainder when partial', () => {
  assert.equal(resolveItemBalanceQty(250000, 250000), '-');
  assert.equal(resolveItemBalanceQty(250000, 180000), 70000);
  assert.equal(resolveItemBalanceQty(250000, 250000, 1200), 1200);
  assert.equal(resolveItemBalanceQty(0, 0), '-');
});

test('calculateChallanTotals aggregates order, delivery, pktBox, and balance columns', () => {
  const totals = calculateChallanTotals([
    { orderQty: 250000, deliveryQty: 250000, pktBox: 500, balanceQty: '-' },
    { orderQty: 10000, deliveryQty: 7500, pktBox: '15', balanceQty: 2500 },
  ]);

  assert.deepEqual(totals, {
    totalOrderQty: 260000,
    totalDeliveryQty: 257500,
    totalPktBoxes: 515,
    totalBalanceQty: 2500,
  });
});

test('formatChallanQty formats positive counts with commas and zero as dash', () => {
  assert.equal(formatChallanQty(250000), '250,000');
  assert.equal(formatChallanQty(0), '-');
  assert.equal(formatChallanQty('-'), '-');
});
