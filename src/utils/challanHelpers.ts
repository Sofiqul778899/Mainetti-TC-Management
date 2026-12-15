export interface ChallanCalcRow {
  orderQty?: number | string;
  deliveryQty?: number | string;
  pktBox?: number | string;
  balanceQty?: number | string;
}

export interface ChallanTotals {
  totalOrderQty: number;
  totalDeliveryQty: number;
  totalPktBoxes: number;
  totalBalanceQty: number;
}

export function parseNumericCell(val: number | string | undefined | null): number {
  if (val === undefined || val === null) return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val).replace(/,/g, '').trim();
  if (!cleaned || cleaned === '-') return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function resolveItemBalanceQty(
  orderQty: number | string | undefined,
  deliveryQty: number | string | undefined,
  explicitBalance?: number | string
): number | string {
  if (explicitBalance !== undefined && explicitBalance !== '' && explicitBalance !== '-') {
    const num = parseNumericCell(explicitBalance);
    return num > 0 ? num : '-';
  }
  const oQty = parseNumericCell(orderQty);
  const dQty = parseNumericCell(deliveryQty);
  if (oQty <= 0 && dQty <= 0) return '-';
  const diff = Math.max(0, oQty - dQty);
  return diff > 0 ? diff : '-';
}

export function calculateChallanTotals(rows: ChallanCalcRow[]): ChallanTotals {
  return rows.reduce<ChallanTotals>(
    (acc, row) => {
      acc.totalOrderQty += parseNumericCell(row.orderQty);
      acc.totalDeliveryQty += parseNumericCell(row.deliveryQty);
      acc.totalPktBoxes += parseNumericCell(row.pktBox);
      acc.totalBalanceQty += parseNumericCell(row.balanceQty);
      return acc;
    },
    {
      totalOrderQty: 0,
      totalDeliveryQty: 0,
      totalPktBoxes: 0,
      totalBalanceQty: 0,
    }
  );
}

export function formatChallanQty(val: number | string | undefined | null): string {
  const num = parseNumericCell(val);
  return num > 0 ? num.toLocaleString() : '-';
}
