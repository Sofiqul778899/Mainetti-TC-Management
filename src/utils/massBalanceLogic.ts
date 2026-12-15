export interface PurchaseTCBatch {
  tcNo: string;
  standard: 'RCS' | 'GRS';
  totalInward: number;
  currentBalance: number;
  lotNo: string;
  supplierName?: string;
  shipmentDate?: string;
}

export interface MassBalanceLedgerEntry {
  id: number | string;
  purchaseTc: string;
  standard: 'RCS' | 'GRS';
  lotNo: string;
  openingQty: number;
  outputQty: number;
  inputQty: number;
  lossQty: number;
  remainingStock: number;
  soldQty: number;
  pendingSoldQty: number;
  soldTc: string;
  soldStandard?: 'RCS' | 'GRS';
  buyer?: string;
  status: 'Certified' | 'Pending';
}

export interface PurchaseBatchEditInput {
  tcNo: string;
  standard: 'RCS' | 'GRS';
  lotNo: string;
  totalInward: number;
  supplierName?: string;
  shipmentDate?: string;
}

export function roundMassKg(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getConsumedInputForPurchaseTc(
  ledger: MassBalanceLedgerEntry[],
  tcNo: string
): number {
  const sum = ledger
    .filter((row) => row.purchaseTc === tcNo)
    .reduce((acc, row) => acc + (Number(row.inputQty) || 0), 0);
  return roundMassKg(sum);
}

export function getLedgerCountForPurchaseTc(
  ledger: MassBalanceLedgerEntry[],
  tcNo: string
): number {
  return ledger.filter((row) => row.purchaseTc === tcNo).length;
}

/**
 * Updates a Purchase TC batch (including Supplier, TC Number, Standard, Lot No,
 * and Certified Net Weight) while preserving stock integrity and recalculating
 * cascading opening/remaining balances across linked ledger transactions.
 */
export function recalculateBatchAndLedger(
  purchases: PurchaseTCBatch[],
  ledger: MassBalanceLedgerEntry[],
  originalTcNo: string,
  input: PurchaseBatchEditInput
):
  | { ok: true; purchases: PurchaseTCBatch[]; ledger: MassBalanceLedgerEntry[] }
  | { ok: false; error: string } {
  const cleanTc = input.tcNo.trim();
  const cleanLot = input.lotNo.trim();
  const cleanSupplier = input.supplierName?.trim() || undefined;
  const cleanShipmentDate = input.shipmentDate?.trim() || undefined;
  const qty = roundMassKg(Number(input.totalInward));

  if (!cleanTc) {
    return { ok: false, error: 'Please enter a valid Purchase TC Number.' };
  }
  if (!Number.isFinite(qty) || qty <= 0) {
    return { ok: false, error: 'Please enter a valid net weight quantity greater than 0.' };
  }

  const targetIndex = purchases.findIndex((p) => p.tcNo === originalTcNo);
  if (targetIndex === -1) {
    return { ok: false, error: `Purchase TC #${originalTcNo} could not be found.` };
  }

  const duplicate = purchases.some(
    (p, idx) => idx !== targetIndex && p.tcNo.toLowerCase() === cleanTc.toLowerCase()
  );
  if (duplicate) {
    return { ok: false, error: `Purchase TC #${cleanTc} is already registered!` };
  }

  const consumedInput = getConsumedInputForPurchaseTc(ledger, originalTcNo);
  if (qty + 0.005 < consumedInput) {
    return {
      ok: false,
      error: `Cannot set net weight (${qty.toFixed(2)} Kg) below already consumed input (${consumedInput.toFixed(2)} Kg).`,
    };
  }

  const newCurrentBalance = roundMassKg(Math.max(0, qty - consumedInput));
  let runningBalance = qty;

  const updatedLedger = ledger.map((row) => {
    if (row.purchaseTc !== originalTcNo) return row;
    const openingQty = roundMassKg(runningBalance);
    const remainingStock = roundMassKg(Math.max(0, openingQty - (Number(row.inputQty) || 0)));
    runningBalance = remainingStock;
    return {
      ...row,
      purchaseTc: cleanTc,
      standard: input.standard,
      openingQty,
      remainingStock,
    };
  });

  const updatedPurchases = purchases.map((p, idx) =>
    idx === targetIndex
      ? {
          ...p,
          tcNo: cleanTc,
          standard: input.standard,
          lotNo: cleanLot || 'N/A',
          totalInward: qty,
          currentBalance: newCurrentBalance,
          supplierName: cleanSupplier,
          shipmentDate: cleanShipmentDate,
        }
      : p
  );

  return {
    ok: true,
    purchases: updatedPurchases,
    ledger: updatedLedger,
  };
}

/**
 * Reconciles a Purchase TC's remaining balance and its ledger rows' cascading
 * opening/remaining balances after removing a ledger transaction.
 */
export function reconcileAfterLedgerDelete(
  purchases: PurchaseTCBatch[],
  ledger: MassBalanceLedgerEntry[],
  deletedRowId: number | string
): { purchases: PurchaseTCBatch[]; ledger: MassBalanceLedgerEntry[]; deletedRow: MassBalanceLedgerEntry | null } {
  const rowToDelete = ledger.find((r) => r.id === deletedRowId) || null;
  if (!rowToDelete) {
    return { purchases, ledger, deletedRow: null };
  }

  const remainingLedger = ledger.filter((r) => r.id !== deletedRowId);
  const affectedTc = rowToDelete.purchaseTc;
  const batch = purchases.find((p) => p.tcNo === affectedTc);
  if (!batch) {
    return { purchases, ledger: remainingLedger, deletedRow: rowToDelete };
  }

  let runningBalance = roundMassKg(batch.totalInward);
  const recalculatedLedger = remainingLedger.map((row) => {
    if (row.purchaseTc !== affectedTc) return row;
    const openingQty = roundMassKg(runningBalance);
    const remainingStock = roundMassKg(Math.max(0, openingQty - (Number(row.inputQty) || 0)));
    runningBalance = remainingStock;
    return {
      ...row,
      openingQty,
      remainingStock,
    };
  });

  const recalculatedPurchases = purchases.map((p) =>
    p.tcNo === affectedTc ? { ...p, currentBalance: roundMassKg(Math.max(0, runningBalance)) } : p
  );

  return {
    purchases: recalculatedPurchases,
    ledger: recalculatedLedger,
    deletedRow: rowToDelete,
  };
}

export interface LedgerEntryEditInput {
  purchaseTc: string;
  outputQty: number;
  soldTc: string;
  soldStandard?: 'RCS' | 'GRS';
  lotNo: string;
  buyer?: string;
  lossRate: number;
}

/**
 * Updates an existing Mass Balance ledger transaction (Purchase TC, Output Qty,
 * Sold TC, Lot Ref, Buyer) and recalculates cascading opening/remaining stock
 * balances and Purchase TC batch balances across all affected batches.
 */
export function recalculateAfterLedgerEdit(
  purchases: PurchaseTCBatch[],
  ledger: MassBalanceLedgerEntry[],
  rowId: number | string,
  input: LedgerEntryEditInput
):
  | { ok: true; purchases: PurchaseTCBatch[]; ledger: MassBalanceLedgerEntry[]; updatedRow: MassBalanceLedgerEntry }
  | { ok: false; error: string } {
  const targetIdx = ledger.findIndex((r) => r.id === rowId);
  if (targetIdx === -1) {
    return { ok: false, error: 'Selected ledger transaction could not be found.' };
  }

  const outQty = roundMassKg(Number(input.outputQty));
  if (!Number.isFinite(outQty) || outQty <= 0) {
    return { ok: false, error: 'Please enter a valid Output Quantity greater than 0.' };
  }

  const lossRate = Number(input.lossRate);
  if (!Number.isFinite(lossRate) || lossRate < 0 || lossRate >= 100) {
    return { ok: false, error: 'Invalid standard loss rate.' };
  }

  const targetBatch = purchases.find((p) => p.tcNo === input.purchaseTc);
  if (!targetBatch) {
    return { ok: false, error: 'Please select a valid source Purchase TC.' };
  }

  const oldRow = ledger[targetIdx];
  const oldTc = oldRow.purchaseTc;
  const newTc = targetBatch.tcNo;

  const inputFactor = (100 - lossRate) / 100;
  const newInputQty = roundMassKg(outQty / inputFactor);
  const newLossQty = roundMassKg(newInputQty - outQty);

  const otherConsumedOnTarget = ledger
    .filter((r) => r.id !== rowId && r.purchaseTc === newTc)
    .reduce((acc, r) => acc + (Number(r.inputQty) || 0), 0);

  if (roundMassKg(otherConsumedOnTarget + newInputQty) > roundMassKg(targetBatch.totalInward) + 0.01) {
    const availableForThisRow = roundMassKg(Math.max(0, targetBatch.totalInward - otherConsumedOnTarget));
    return {
      ok: false,
      error: `Stock Shortage! Available stock on TC #${newTc}: ${availableForThisRow.toFixed(2)} Kg, required input: ${newInputQty.toFixed(2)} Kg.`,
    };
  }

  const cleanSoldTc = input.soldTc.trim();
  const isIssued = cleanSoldTc.length > 0;
  const cleanLot = input.lotNo.trim() || targetBatch.lotNo;

  const provisionalRow: MassBalanceLedgerEntry = {
    ...oldRow,
    purchaseTc: newTc,
    standard: targetBatch.standard,
    lotNo: cleanLot,
    outputQty: outQty,
    inputQty: newInputQty,
    lossQty: newLossQty,
    soldQty: isIssued ? outQty : 0,
    pendingSoldQty: isIssued ? 0 : outQty,
    soldTc: cleanSoldTc,
    soldStandard: isIssued ? (input.soldStandard || oldRow.soldStandard || 'RCS') : undefined,
    buyer: input.buyer !== undefined ? input.buyer : oldRow.buyer,
    status: isIssued ? 'Certified' : 'Pending',
  };

  const affectedTcs = new Set([oldTc, newTc]);
  const runningByTc = new Map<string, number>();
  purchases.forEach((p) => {
    if (affectedTcs.has(p.tcNo)) {
      runningByTc.set(p.tcNo, roundMassKg(p.totalInward));
    }
  });

  const updatedLedger = ledger.map((row, idx) => {
    const candidate = idx === targetIdx ? provisionalRow : row;
    if (!affectedTcs.has(candidate.purchaseTc)) {
      return candidate;
    }
    const openingQty = roundMassKg(runningByTc.get(candidate.purchaseTc) ?? candidate.openingQty);
    const remainingStock = roundMassKg(Math.max(0, openingQty - (Number(candidate.inputQty) || 0)));
    runningByTc.set(candidate.purchaseTc, remainingStock);
    return {
      ...candidate,
      openingQty,
      remainingStock,
    };
  });

  const updatedPurchases = purchases.map((p) =>
    affectedTcs.has(p.tcNo)
      ? { ...p, currentBalance: roundMassKg(Math.max(0, runningByTc.get(p.tcNo) ?? p.currentBalance)) }
      : p
  );

  return {
    ok: true,
    purchases: updatedPurchases,
    ledger: updatedLedger,
    updatedRow: updatedLedger[targetIdx],
  };
}

export function deletePurchaseTcBatch(
  purchases: PurchaseTCBatch[],
  ledger: MassBalanceLedgerEntry[],
  tcNo: string
): { ok: true; purchases: PurchaseTCBatch[] } | { ok: false; error: string } {
  const linkedCount = getLedgerCountForPurchaseTc(ledger, tcNo);
  if (linkedCount > 0) {
    return {
      ok: false,
      error: `Purchase TC #${tcNo} has ${linkedCount} linked output transaction(s). Delete those ledger rows first before removing this batch.`,
    };
  }

  return {
    ok: true,
    purchases: purchases.filter((p) => p.tcNo !== tcNo),
  };
}

export const MASS_BALANCE_CSV_FILENAME = 'Annual_Mass_Balance.csv';

export function buildMassBalanceAuditCsv(ledgerData: MassBalanceLedgerEntry[]): string {
  let csv = `${ledgerData.length},,,,,,,,,,,,,,,,,\n`;
  csv += `,,,,,,,,,,,,,,,\n`;
  csv += `Company Name:Mainetti Packaging Bangladesh Pvt. Ltd.,,,,,,,,,,,,,,,,,\n`;
  csv += `,,,,,,,,,,,,,,,\n`;
  csv +=
    'Sr. No.,Purchase TC Number,Name of Standard,On-Hand Purchase Quantity (Net weight in Kgs),Input / Used Qty (Net weight in Kgs),Loss (Kgs),Output Qty (Net weight in Kgs),Material in stock (Kgs),Raw material in process (Kgs),Finish stock in hand (Kgs),Sold but not applied for TC yet (Net weight in Kgs),Sold Qty  (Net weight in Kgs),Sold TC Number,Name of Standard,Remarks,Ref. PI No,Stock,Lot No\n';

  ledgerData.forEach((r, i) => {
    const soldStd = r.soldTc ? (r.soldStandard || 'RCS') : '';
    csv += `${i + 1},"${r.purchaseTc}","${r.standard}",${Number(r.openingQty || 0).toFixed(2)},${Number(r.inputQty || 0).toFixed(2)},${Number(r.lossQty || 0).toFixed(2)},${Number(r.outputQty || 0).toFixed(2)},${Number(r.remainingStock || 0).toFixed(2)},,,${Number(r.pendingSoldQty || 0).toFixed(2)},${Number(r.soldQty || 0).toFixed(2)},"${r.soldTc}","${soldStd}","","","","${(r.lotNo || '').replace(/"/g, '""')}"\n`;
  });

  return csv;
}
