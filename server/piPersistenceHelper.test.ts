import test from 'node:test';
import assert from 'node:assert/strict';
import type { PIData } from '../src/types/tc';
import { preparePisForSqlPersistence, chunkArray } from './piPersistenceHelper';

function makePi(overrides: Partial<PIData>): PIData {
  return {
    id: 'pi-1',
    piNumber: 'MPBL/00001/2026',
    customer: 'Test Factory',
    buyer: 'PRIMARK',
    orderDate: '2026-12-01',
    piAgeDays: 10,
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

test('preparePisForSqlPersistence deduplicates case-insensitive duplicate piNumbers and merges data', () => {
  const input: PIData[] = [
    makePi({
      id: 'id-1',
      piNumber: 'MPBL/09218/2026',
      tcNumber: 'CUC-12345',
      productItems: [{ id: 'shared-item', styleNo: 'S1', modelProduct: 'M1', orderQty: 500, deliveryQty: 0 }],
    }),
    makePi({
      id: 'id-2',
      piNumber: 'mpbl/09218/2026 ',
      deliveryStatus: 'Delivered',
      productItems: [{ id: 'shared-item', styleNo: 'S2', modelProduct: 'M2', orderQty: 500, deliveryQty: 500 }],
    }),
    makePi({
      id: 'id-3',
      piNumber: '',
    }),
  ];

  const prepared = preparePisForSqlPersistence(input);
  assert.equal(prepared.pis.length, 1);
  assert.equal(prepared.skippedCount, 1);
  assert.equal(prepared.deduplicatedCount, 1);
  assert.equal(prepared.pis[0].tcNumber, 'CUC-12345');
  assert.equal(prepared.pis[0].deliveryStatus, 'Delivered');
  assert.equal(prepared.productItems.length, 2);
  assert.notEqual(prepared.productItems[0].id, prepared.productItems[1].id);
});

test('preparePisForSqlPersistence guarantees unique truncated IDs <= 100 / 120 chars across all PIs and product items', () => {
  const longPi = 'MPBL/' + 'X'.repeat(110);
  const longItemId = 'ITEM_' + 'Y'.repeat(130);
  const input: PIData[] = [
    makePi({
      id: 'same-id-very-long-' + 'A'.repeat(100),
      piNumber: `${longPi}-1`,
      productItems: [
        { id: longItemId, styleNo: 'S1', modelProduct: 'M1', orderQty: 100, deliveryQty: 0 },
        { id: longItemId, styleNo: 'S2', modelProduct: 'M2', orderQty: 200, deliveryQty: 0 },
      ],
    }),
    makePi({
      id: 'same-id-very-long-' + 'A'.repeat(100),
      piNumber: `${longPi}-2`,
      productItems: [
        { id: longItemId, styleNo: 'S3', modelProduct: 'M3', orderQty: 300, deliveryQty: 0 },
      ],
    }),
  ];

  // Adjust piNumbers so they don't collide after 100-char slice
  input[0].piNumber = 'PI-A-' + '1'.repeat(10);
  input[1].piNumber = 'PI-B-' + '2'.repeat(10);

  const prepared = preparePisForSqlPersistence(input);
  assert.equal(prepared.pis.length, 2);
  assert.notEqual(prepared.pis[0].id, prepared.pis[1].id);
  assert.ok(prepared.pis.every((p) => p.id.length <= 100));

  const itemIds = new Set(prepared.productItems.map((it) => it.id));
  assert.equal(itemIds.size, 3);
  assert.ok(prepared.productItems.every((it) => it.id.length <= 120));
});

test('chunkArray splits arrays cleanly under parameter bounds', () => {
  const chunks = chunkArray([1, 2, 3, 4, 5], 2);
  assert.deepEqual(chunks, [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunkArray([], 10), []);
});
