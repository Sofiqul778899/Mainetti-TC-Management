import test from 'node:test';
import assert from 'node:assert/strict';
import type { PIData } from '../types/tc';
import { mergeExcelDataWithDatabase } from './dataMerger';

function makePi(overrides: Partial<PIData>): PIData {
  return {
    id: 'pi-default',
    piNumber: 'MPBL/00001/2026',
    customer: 'Test Factory',
    buyer: 'PRIMARK',
    orderDate: '2026-12-01',
    piAgeDays: 5,
    tcStatus: 'Not Requested',
    tcCost: 15,
    paymentStatus: 'Pending',
    expectedTcDate: '',
    deliveryStatus: 'Pending Dispatch',
    standard: 'GRS',
    certBody: 'Control Union',
    quantityPcs: 1000,
    productDescription: 'POLYBAGS',
    factoryUnit: 'Unit 1',
    poReference: 'PO-1',
    season: 'SS26',
    ...overrides,
  };
}

test('mergeExcelDataWithDatabase merges new records, retains old records, and prevents duplicate piNumber inserts', () => {
  const existing: PIData[] = [
    makePi({ id: 'old-1', piNumber: 'MPBL/00001/2026', tcNumber: 'CUC-OLD-1', deliveryStatus: 'Pending Dispatch' }),
    makePi({ id: 'old-2', piNumber: 'MPBL/00002/2026', tcNumber: 'CUC-OLD-2' }),
  ];

  const incoming: PIData[] = [
    makePi({
      id: 'new-scan-0',
      piNumber: 'MPBL/00001/2026',
      deliveryStatus: 'Delivered',
      productItems: [{ id: 'item-a', styleNo: 'S1', modelProduct: 'M1', orderQty: 100, deliveryQty: 100 }],
    }),
    // Duplicate normalized PI row in same incoming file
    makePi({
      id: 'new-scan-1',
      piNumber: 'mpbl/00001/2026 ',
      deliveryStatus: 'Delivered',
      productItems: [{ id: 'item-b', styleNo: 'S2', modelProduct: 'M2', orderQty: 200, deliveryQty: 200 }],
    }),
    makePi({
      id: 'new-scan-2',
      piNumber: 'MPBL/00003/2026',
      tcCost: 25,
    }),
  ];

  const { mergedData, report } = mergeExcelDataWithDatabase(existing, incoming, 'Excel Upload');
  assert.equal(report.totalFinalRecords, 3);
  assert.equal(report.newAddedCount, 1);
  assert.equal(report.updatedCount, 1);
  assert.equal(report.retainedCount, 1);

  const pi1 = mergedData.find((p) => p.piNumber === 'MPBL/00001/2026');
  assert.ok(pi1);
  assert.equal(pi1.tcNumber, 'CUC-OLD-1'); // preserved!
  assert.equal(pi1.deliveryStatus, 'Delivered'); // updated!
  assert.equal(pi1.productItems?.length, 2); // consolidated!
});
