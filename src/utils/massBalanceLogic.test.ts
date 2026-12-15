import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PurchaseTCBatch,
  MassBalanceLedgerEntry,
  recalculateBatchAndLedger,
  reconcileAfterLedgerDelete,
  recalculateAfterLedgerEdit,
  deletePurchaseTcBatch,
} from './massBalanceLogic';

const samplePurchases: PurchaseTCBatch[] = [
  {
    tcNo: '03512485',
    standard: 'RCS',
    totalInward: 1000,
    currentBalance: 400,
    lotNo: 'LOT-A',
    supplierName: 'Alpha Mill',
  },
  {
    tcNo: '04529379',
    standard: 'GRS',
    totalInward: 500,
    currentBalance: 500,
    lotNo: 'LOT-B',
  },
];

const sampleLedger: MassBalanceLedgerEntry[] = [
  {
    id: 1,
    purchaseTc: '03512485',
    standard: 'RCS',
    lotNo: 'LOT-A',
    openingQty: 1000,
    outputQty: 376,
    inputQty: 400,
    lossQty: 24,
    remainingStock: 600,
    soldQty: 376,
    pendingSoldQty: 0,
    soldTc: 'CUC-1',
    status: 'Certified',
  },
  {
    id: 2,
    purchaseTc: '03512485',
    standard: 'RCS',
    lotNo: 'LOT-A',
    openingQty: 600,
    outputQty: 188,
    inputQty: 200,
    lossQty: 12,
    remainingStock: 400,
    soldQty: 188,
    pendingSoldQty: 0,
    soldTc: 'CUC-2',
    status: 'Certified',
  },
];

test('recalculateBatchAndLedger updates supplier, TC number, standard, weight, and cascades ledger balances', () => {
  const result = recalculateBatchAndLedger(samplePurchases, sampleLedger, '03512485', {
    tcNo: '03512485-REV',
    standard: 'GRS',
    lotNo: 'LOT-A-UPDATED',
    totalInward: 1500,
    supplierName: 'Updated Mill Ltd.',
    shipmentDate: '2026-04-20',
  });

  assert.equal(result.ok, true);
  if (!result.ok) return;

  const edited = result.purchases.find((p) => p.tcNo === '03512485-REV');
  assert.ok(edited);
  assert.equal(edited.supplierName, 'Updated Mill Ltd.');
  assert.equal(edited.shipmentDate, '2026-04-20');
  assert.equal(edited.standard, 'GRS');
  assert.equal(edited.lotNo, 'LOT-A-UPDATED');
  assert.equal(edited.totalInward, 1500);
  assert.equal(edited.currentBalance, 900); // 1500 - (400 + 200)

  assert.equal(result.ledger[0].purchaseTc, '03512485-REV');
  assert.equal(result.ledger[0].standard, 'GRS');
  assert.equal(result.ledger[0].openingQty, 1500);
  assert.equal(result.ledger[0].remainingStock, 1100);
  assert.equal(result.ledger[1].openingQty, 1100);
  assert.equal(result.ledger[1].remainingStock, 900);
});

test('recalculateBatchAndLedger rejects duplicate TC number or net weight below consumed input', () => {
  const dup = recalculateBatchAndLedger(samplePurchases, sampleLedger, '03512485', {
    tcNo: '04529379',
    standard: 'RCS',
    lotNo: 'LOT-A',
    totalInward: 1000,
  });
  assert.equal(dup.ok, false);

  const underWeight = recalculateBatchAndLedger(samplePurchases, sampleLedger, '03512485', {
    tcNo: '03512485',
    standard: 'RCS',
    lotNo: 'LOT-A',
    totalInward: 500, // less than 600 consumed
  });
  assert.equal(underWeight.ok, false);
});

test('reconcileAfterLedgerDelete restores stock and recalculates subsequent ledger balances', () => {
  const { purchases, ledger, deletedRow } = reconcileAfterLedgerDelete(
    samplePurchases,
    sampleLedger,
    1
  );

  assert.ok(deletedRow);
  assert.equal(ledger.length, 1);
  assert.equal(ledger[0].openingQty, 1000);
  assert.equal(ledger[0].remainingStock, 800);
  assert.equal(purchases[0].currentBalance, 800);
});

test('recalculateAfterLedgerEdit updates output qty, cascades balances, and toggles Pending/Certified status', () => {
  const res = recalculateAfterLedgerEdit(samplePurchases, sampleLedger, 1, {
    purchaseTc: '03512485',
    outputQty: 470, // at 6% loss => inputQty = 500, lossQty = 30
    soldTc: '',
    lotNo: 'LOT-A-REV',
    lossRate: 6,
  });

  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(res.updatedRow.outputQty, 470);
  assert.equal(res.updatedRow.inputQty, 500);
  assert.equal(res.updatedRow.lossQty, 30);
  assert.equal(res.updatedRow.openingQty, 1000);
  assert.equal(res.updatedRow.remainingStock, 500);
  assert.equal(res.updatedRow.status, 'Pending');
  assert.equal(res.updatedRow.soldQty, 0);
  assert.equal(res.updatedRow.pendingSoldQty, 470);
  assert.equal(res.updatedRow.lotNo, 'LOT-A-REV');

  // Row 2 cascades cleanly
  assert.equal(res.ledger[1].openingQty, 500);
  assert.equal(res.ledger[1].remainingStock, 300);
  assert.equal(res.purchases[0].currentBalance, 300);
});

test('recalculateAfterLedgerEdit supports moving transaction to another Purchase TC batch and rejects stock shortage', () => {
  const moved = recalculateAfterLedgerEdit(samplePurchases, sampleLedger, 2, {
    purchaseTc: '04529379',
    outputQty: 188, // 200 input
    soldTc: 'CUC-2-MOVED',
    lotNo: 'LOT-B-1',
    lossRate: 6,
  });

  assert.equal(moved.ok, true);
  if (!moved.ok) return;

  // Old batch 03512485 restored by 200 (400 -> 600)
  assert.equal(moved.purchases[0].currentBalance, 600);
  // New batch 04529379 deducted by 200 (500 -> 300)
  assert.equal(moved.purchases[1].currentBalance, 300);
  assert.equal(moved.ledger[1].standard, 'GRS');
  assert.equal(moved.ledger[1].openingQty, 500);
  assert.equal(moved.ledger[1].remainingStock, 300);

  const shortage = recalculateAfterLedgerEdit(samplePurchases, sampleLedger, 2, {
    purchaseTc: '04529379',
    outputQty: 600, // needs 638.30 input > 500 inward
    soldTc: 'CUC-2',
    lotNo: 'LOT-B',
    lossRate: 6,
  });
  assert.equal(shortage.ok, false);
});

test('deletePurchaseTcBatch blocks batches with ledger history and deletes unused batches', () => {
  const blocked = deletePurchaseTcBatch(samplePurchases, sampleLedger, '03512485');
  assert.equal(blocked.ok, false);

  const allowed = deletePurchaseTcBatch(samplePurchases, sampleLedger, '04529379');
  assert.equal(allowed.ok, true);
  if (allowed.ok) {
    assert.equal(allowed.purchases.length, 1);
  }
});
