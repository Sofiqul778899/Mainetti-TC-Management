import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { parseWorkbookRowsToPiData, sanitizePidData } from './excelParser';
import { mergeExcelDataWithDatabase } from './dataMerger';

test('imports Mainetti TC Master Records CSV accurately without doubling TC Cost or losing quantities', () => {
  const csvPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/Mainetti_TC_Master_Database_-_Live_Sync_-_TC_Master_Records_f1a507fd.csv'
  );
  const workbook = XLSX.read(fs.readFileSync(csvPath));
  const raw2D = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], {
    header: 1,
    defval: '',
  }) as any[][];

  const parsed = parseWorkbookRowsToPiData(raw2D, 'TC_Master_Records.csv', 55701);

  assert.equal(parsed.detectedHeaderRow, 1);
  assert.equal(parsed.validOrders.length, 149);
  assert.equal(parsed.fileInfo.totalCostUsd, 3115);

  const sanitized = sanitizePidData(parsed.validOrders);
  assert.equal(sanitized.length, 149);

  // Verify first record MPBL/00138/2026
  const first = sanitized.find((r) => r.piNumber === 'MPBL/00138/2026');
  assert.ok(first);
  assert.equal(first.orderDate, '2026-01-06');
  assert.equal(first.invoiceNumber, 'MPBL/CD/02245/2026');
  assert.equal(first.invoiceDate, '2026-08-01');
  assert.equal(first.lastChallanNumber, 'MPBL/DC/001974/2026');
  assert.equal(first.model, 'POLYBAGS');
  assert.equal(first.buyer, 'BRAX');
  assert.equal(first.customer, 'FAKIR APPARELS LTD');
  assert.equal(first.orderQuantity, 350);
  assert.equal(first.deliveryQuantity, 350);
  assert.equal(first.balanceQuantity, 0);
  assert.equal(first.deliveryStatus, 'Delivered');
  assert.equal(first.tcStatus, 'Draft TC Received');
  assert.equal(first.tcCost, 20);
  assert.equal(first.tcNumber, 'CUC-05343966');
  assert.equal(first.piAgeDays, 262);

  // Verify row with corrupted date string '1899-12-31' in Revision Qty
  const revRow = sanitized.find((r) => r.piNumber === 'MPBL/03117/2026');
  assert.ok(revRow);
  assert.equal(revRow.revisionQty, 0);

  // Verify row with 0 quantities and Pending Dispatch
  const zeroRow = sanitized.find((r) => r.piNumber === 'MPBL/06321/2026');
  assert.ok(zeroRow);
  assert.equal(zeroRow.orderQuantity, 0);
  assert.equal(zeroRow.deliveryQuantity, 0);
  assert.equal(zeroRow.balanceQuantity, 0);
  assert.equal(zeroRow.deliveryStatus, 'Pending Dispatch');
  assert.equal(zeroRow.tcCost, 20);

  // Verify partial delivery / In Transit record
  const inTransit = sanitized.find((r) => r.deliveryStatus === 'In Transit' && (r.balanceQuantity ?? 0) > 0);
  assert.ok(inTransit);
  assert.ok((inTransit.orderQuantity ?? 0) > 0);
  assert.ok((inTransit.deliveryQuantity ?? 0) > 0);
  assert.equal(
    inTransit.balanceQuantity,
    (inTransit.orderQuantity ?? 0) - (inTransit.deliveryQuantity ?? 0)
  );

  // Verify delta merge on empty DB and idempotent re-import
  const initialMerge = mergeExcelDataWithDatabase([], sanitized, 'Excel Upload');
  assert.equal(initialMerge.report.newAddedCount, 149);
  assert.equal(initialMerge.mergedData.length, 149);

  const reMerge = mergeExcelDataWithDatabase(initialMerge.mergedData, sanitized, 'Excel Upload');
  assert.equal(reMerge.report.newAddedCount, 0);
  assert.equal(reMerge.report.updatedCount, 0);
  assert.equal(reMerge.report.unchangedCount, 149);
});

test('still parses Master Production Report with separate TRANSACTION CERTIFICATE COST and product rows', () => {
  const sheetAoa = [
    ['MAINETTI GLOBAL SUPPLY CHAIN - PROFORMA INVOICE REPORT'],
    ['PI Number', 'Buyer', 'Customer / Factory', 'Order Date', 'Model', 'Description', 'Order Qty', 'Deliverd Qty', 'Amount (USD)', 'Delivery Status'],
    ['MPBL/90001/2026', 'H&M', 'Epic Group', '2026-08-10', 'M-100 POLYBAG', 'Recycled Polybag', 12000, 12000, 1500, 'Delivered'],
    ['MPBL/90001/2026', 'H&M', 'Epic Group', '2026-08-10', 'TRANSPORTATION COST', 'Transportation Charge', 1, 0, 50, 'Delivered'],
    ['MPBL/90001/2026', 'H&M', 'Epic Group', '2026-08-10', 'TRANSACTION CERTIFICATE COST', 'TC Fee', 1, 0, 25, 'Delivered'],
    ['MPBL/90002/2026', 'Zara', 'Ha-Meem', '2026-08-11', 'M-200 HANGER', 'Standard Hanger', 5000, 5000, 900, 'Delivered'],
  ];

  const parsed = parseWorkbookRowsToPiData(sheetAoa, 'Master_Report.xlsx', 1024);
  assert.equal(parsed.detectedHeaderRow, 2);
  assert.equal(parsed.validOrders.length, 1);
  assert.equal(parsed.fileInfo.filteredOutZeroCostRows, 1);

  const pi = parsed.validOrders[0];
  assert.equal(pi.piNumber, 'MPBL/90001/2026');
  assert.equal(pi.orderQuantity, 12000);
  assert.equal(pi.deliveryQuantity, 12000);
  assert.equal(pi.tcCost, 25);
  assert.equal(pi.model, 'M-100 POLYBAG');
});
