export interface PurchaseTCBatch {
  tcNo: string;
  standard: 'RCS' | 'GRS';
  totalInward: number;
  currentBalance: number;
  lotNo: string;
  supplierName?: string;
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
  buyer?: string;
  status: 'Certified' | 'Pending';
}

export interface PurchaseBatchEditInput {
  tcNo: string;
  standard: 'RCS' | 'GRS';
  lotNo: string;
  totalInward: number;
  supplierName?: string;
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
