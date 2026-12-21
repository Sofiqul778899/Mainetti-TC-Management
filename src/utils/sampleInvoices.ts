import type {
  SampleInvoice,
  SampleInvoiceInput,
  SampleInvoiceItem,
  SampleInvoiceItemInput,
  SampleInvoiceSortKey,
  SampleInvoiceStatus,
} from '../types/sampleDelivery.ts';

export const SAMPLE_INVOICES_STORAGE_KEY = 'MAINETTI_SAMPLE_INVOICES_V1';
export const SAMPLE_NEXT_INVOICE_NO_KEY = 'MAINETTI_SAMPLE_NEXT_INVOICE_NO_V1';
export const DEFAULT_START_INVOICE_NO = 66;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function roundTo(val: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

function toSafeNumber(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

function cleanLine(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/[ \t]+/g, ' ').slice(0, maxLen);
}

function cleanMultiline(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join('\n')
    .slice(0, maxLen);
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function parseIsoDayMs(dateStr: string): number | null {
  if (!dateStr || !ISO_DATE_RE.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = Date.UTC(y, m - 1, d);
  return Number.isFinite(dt) ? dt : null;
}

export function computeInvoiceItemTotal(qty: number, unitPrice: number): number {
  const q = Math.max(0, toSafeNumber(qty));
  const p = Math.max(0, toSafeNumber(unitPrice));
  return roundTo(q * p, 2);
}

export function computeInvoiceTotals(
  items: Array<{ qty: number; boxes: number; kg: number; unitPrice: number }>
): {
  totalQty: number;
  totalBoxes: number;
  totalKg: number;
  grandTotal: number;
} {
  let totalQty = 0;
  let totalBoxes = 0;
  let totalKg = 0;
  let grandTotal = 0;

  for (const item of items) {
    const qty = Math.max(0, toSafeNumber(item.qty));
    const boxes = Math.max(0, Math.trunc(toSafeNumber(item.boxes)));
    const kg = Math.max(0, toSafeNumber(item.kg));
    const unitPrice = Math.max(0, toSafeNumber(item.unitPrice));

    totalQty += qty;
    totalBoxes += boxes;
    totalKg += kg;
    grandTotal += computeInvoiceItemTotal(qty, unitPrice);
  }

  return {
    totalQty: roundTo(totalQty, 3),
    totalBoxes,
    totalKg: roundTo(totalKg, 3),
    grandTotal: roundTo(grandTotal, 2),
  };
}

export function computeInvoiceDelayInfo(
  expectedDeliveryDate: string,
  actualDeliveryDate: string,
  referenceDate: string = getTodayIso()
): { isDelayed: boolean; delayDays: number } {
  const expectedMs = parseIsoDayMs((expectedDeliveryDate || '').trim());
  if (expectedMs === null) {
    return { isDelayed: false, delayDays: 0 };
  }

  const actualMs = parseIsoDayMs((actualDeliveryDate || '').trim());
  const compareMs = actualMs !== null ? actualMs : parseIsoDayMs(referenceDate);
  if (compareMs === null) {
    return { isDelayed: false, delayDays: 0 };
  }

  const diffDays = Math.floor((compareMs - expectedMs) / 86_400_000);
  if (diffDays > 0) {
    return { isDelayed: true, delayDays: diffDays };
  }
  return { isDelayed: false, delayDays: 0 };
}

export function computeInvoiceStatus(
  fields: {
    courierName?: string;
    awbNumber?: string;
    expectedDeliveryDate?: string;
    actualDeliveryDate?: string;
  },
  referenceDate: string = getTodayIso()
): SampleInvoiceStatus {
  const actual = (fields.actualDeliveryDate || '').trim();
  const expected = (fields.expectedDeliveryDate || '').trim();
  const awb = (fields.awbNumber || '').trim();

  if (actual && parseIsoDayMs(actual) !== null) {
    return 'Delivered';
  }

  const delay = computeInvoiceDelayInfo(expected, '', referenceDate);
  if (delay.isDelayed) {
    return 'Delayed';
  }

  if (awb) {
    return 'In Transit';
  }

  return 'Pending';
}

export function extractInvoiceSequence(invoiceNo: string): number | null {
  const trimmed = (invoiceNo || '').trim();
  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  }
  return null;
}

export function suggestNextInvoiceNo(
  existingInvoices: Array<{ invoiceNo: string; invoiceSeq?: number | null }>,
  configuredNextNo?: number | null
): string {
  let next =
    configuredNextNo && Number.isSafeInteger(configuredNextNo) && configuredNextNo >= DEFAULT_START_INVOICE_NO
      ? configuredNextNo
      : DEFAULT_START_INVOICE_NO;

  for (const inv of existingInvoices) {
    const seq = inv.invoiceSeq ?? extractInvoiceSequence(inv.invoiceNo);
    if (seq !== null && seq >= next) {
      next = seq + 1;
    }
  }
  return String(next);
}

export function allocateUniqueNextInvoiceNo(
  existingInvoices: Array<{ invoiceNo: string; invoiceSeq?: number | null }>,
  configuredNextNo?: number | null
): { invoiceNo: string; invoiceSeq: number } {
  const existingKeys = new Set(
    existingInvoices
      .map((inv) => (inv.invoiceNo || '').trim().toLowerCase())
      .filter((s) => s.length > 0)
  );

  let candidate = Number(suggestNextInvoiceNo(existingInvoices, configuredNextNo));
  if (!Number.isSafeInteger(candidate) || candidate < DEFAULT_START_INVOICE_NO) {
    candidate = DEFAULT_START_INVOICE_NO;
  }

  while (existingKeys.has(String(candidate).toLowerCase())) {
    candidate += 1;
  }

  return { invoiceNo: String(candidate), invoiceSeq: candidate };
}

export function normalizeSampleInvoiceItem(raw: unknown): SampleInvoiceItemInput {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 64) : undefined,
    description: cleanLine(obj.description, 400),
    qty: Math.max(0, roundTo(toSafeNumber(obj.qty), 3)),
    unit: cleanLine(obj.unit, 40).toUpperCase() || 'PCS',
    boxes: Math.max(0, Math.trunc(toSafeNumber(obj.boxes))),
    kg: Math.max(0, roundTo(toSafeNumber(obj.kg), 3)),
    unitPrice: Math.max(0, roundTo(toSafeNumber(obj.unitPrice), 4)),
  };
}

export function normalizeSampleInvoiceInput(raw: unknown): SampleInvoiceInput {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const invoiceDate = cleanLine(obj.invoiceDate, 10);
  const currency = cleanLine(obj.currency, 10).toUpperCase() || 'USD';

  return {
    invoiceNo: cleanLine(obj.invoiceNo, 64),
    invoiceDate: ISO_DATE_RE.test(invoiceDate) ? invoiceDate : getTodayIso(),
    customerId: cleanLine(obj.customerId, 64),
    customerCompany: cleanLine(obj.customerCompany, 200),
    customerContact: cleanLine(obj.customerContact, 150),
    customerAddress: cleanMultiline(obj.customerAddress, 600),
    customerCountry: cleanLine(obj.customerCountry, 100),
    courierName: cleanLine(obj.courierName, 150),
    awbNumber: cleanLine(obj.awbNumber, 100),
    expectedDeliveryDate: cleanLine(obj.expectedDeliveryDate, 10),
    actualDeliveryDate: cleanLine(obj.actualDeliveryDate, 10),
    currency,
    remarks: cleanMultiline(obj.remarks, 1000),
    items: rawItems.map(normalizeSampleInvoiceItem),
  };
}

export function validateSampleInvoiceInput(
  raw: unknown,
  options?: { allowAutoInvoiceNo?: boolean }
):
  | { ok: true; value: SampleInvoiceInput; items: SampleInvoiceItem[]; totals: ReturnType<typeof computeInvoiceTotals>; status: SampleInvoiceStatus; invoiceSeq: number | null }
  | { ok: false; fieldErrors: Record<string, string>; error: string } {
  const value = normalizeSampleInvoiceInput(raw);
  const fieldErrors: Record<string, string> = {};

  if (!options?.allowAutoInvoiceNo && !value.invoiceNo) {
    fieldErrors.invoiceNo = 'Invoice number is required.';
  }

  if (!value.invoiceDate || !ISO_DATE_RE.test(value.invoiceDate)) {
    fieldErrors.invoiceDate = 'Enter a valid invoice date (YYYY-MM-DD).';
  }

  if (!value.customerId || !value.customerCompany) {
    fieldErrors.customerId = 'Select a customer for this invoice.';
  }

  if (value.expectedDeliveryDate && !ISO_DATE_RE.test(value.expectedDeliveryDate)) {
    fieldErrors.expectedDeliveryDate = 'Enter a valid expected delivery date.';
  }

  if (value.actualDeliveryDate && !ISO_DATE_RE.test(value.actualDeliveryDate)) {
    fieldErrors.actualDeliveryDate = 'Enter a valid actual delivery date.';
  }

  const nonEmptyItems = value.items.filter(
    (item) => item.description.length > 0 || item.qty > 0 || item.unitPrice > 0 || item.boxes > 0 || item.kg > 0
  );

  if (nonEmptyItems.length === 0) {
    fieldErrors.items = 'Add at least one item row with a description and quantity.';
  } else {
    for (let i = 0; i < nonEmptyItems.length; i++) {
      const item = nonEmptyItems[i];
      if (!item.description) {
        fieldErrors.items = `Item row ${i + 1}: description is required.`;
        break;
      }
      if (item.qty <= 0) {
        fieldErrors.items = `Item row ${i + 1}: quantity must be greater than 0.`;
        break;
      }
    }
  }

  const firstError = Object.values(fieldErrors)[0];
  if (firstError) {
    return { ok: false, fieldErrors, error: firstError };
  }

  const finalizedItems: SampleInvoiceItem[] = nonEmptyItems.map((item, idx) => ({
    id: item.id || `item_${idx + 1}`,
    lineNo: idx + 1,
    description: item.description,
    qty: item.qty,
    unit: item.unit || 'PCS',
    boxes: item.boxes,
    kg: item.kg,
    unitPrice: item.unitPrice,
    lineTotal: computeInvoiceItemTotal(item.qty, item.unitPrice),
  }));

  const totals = computeInvoiceTotals(finalizedItems);
  const status = computeInvoiceStatus(value);
  const invoiceSeq = extractInvoiceSequence(value.invoiceNo);

  return {
    ok: true,
    value: { ...value, items: nonEmptyItems },
    items: finalizedItems,
    totals,
    status,
    invoiceSeq,
  };
}

export function hasDuplicateInvoiceNo(
  invoices: SampleInvoice[],
  invoiceNo: string,
  excludeId?: string
): boolean {
  const target = invoiceNo.trim().toLowerCase();
  if (!target) return false;
  return invoices.some(
    (inv) => inv.id !== excludeId && inv.invoiceNo.trim().toLowerCase() === target
  );
}

export interface SampleInvoiceFilterOptions {
  searchQuery?: string;
  dateFrom?: string;
  dateTo?: string;
  customerId?: string;
  courierName?: string;
  status?: string;
  delayedOnly?: boolean;
  sortKey?: SampleInvoiceSortKey;
  sortAsc?: boolean;
  referenceDate?: string;
}

export function getEffectiveInvoiceStatus(
  inv: SampleInvoice,
  referenceDate: string = getTodayIso()
): SampleInvoiceStatus {
  return computeInvoiceStatus(
    {
      courierName: inv.courierName,
      awbNumber: inv.awbNumber,
      expectedDeliveryDate: inv.expectedDeliveryDate,
      actualDeliveryDate: inv.actualDeliveryDate,
    },
    referenceDate
  );
}

export function getUniqueSampleCouriers(invoices: SampleInvoice[]): string[] {
  const seen = new Set<string>();
  for (const inv of invoices) {
    const c = inv.courierName.trim();
    if (c) seen.add(c);
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b));
}

export function filterAndSortSampleInvoices(
  invoices: SampleInvoice[],
  options: SampleInvoiceFilterOptions
): SampleInvoice[] {
  const query = (options.searchQuery || '').trim().toLowerCase();
  const dateFrom = (options.dateFrom || '').trim();
  const dateTo = (options.dateTo || '').trim();
  const customerId = (options.customerId || '').trim();
  const courierName = (options.courierName || '').trim().toLowerCase();
  const statusFilter = (options.status || '').trim();
  const refDate = options.referenceDate || getTodayIso();
  const sortKey = options.sortKey || 'invoiceDate';
  const sortAsc = Boolean(options.sortAsc);

  const filtered = invoices.filter((inv) => {
    const effectiveStatus = getEffectiveInvoiceStatus(inv, refDate);
    const delayInfo = computeInvoiceDelayInfo(inv.expectedDeliveryDate, inv.actualDeliveryDate, refDate);

    if (dateFrom && inv.invoiceDate < dateFrom) return false;
    if (dateTo && inv.invoiceDate > dateTo) return false;
    if (customerId && customerId !== 'all' && inv.customerId !== customerId) return false;
    if (courierName && courierName !== 'all' && inv.courierName.trim().toLowerCase() !== courierName) {
      return false;
    }
    if (options.delayedOnly && !delayInfo.isDelayed) return false;
    if (statusFilter && statusFilter !== 'all') {
      if (statusFilter === 'Delayed') {
        if (!delayInfo.isDelayed) return false;
      } else if (effectiveStatus !== statusFilter) {
        return false;
      }
    }
    if (query) {
      const haystack = [
        inv.invoiceNo,
        inv.customerCompany,
        inv.customerContact,
        inv.customerCountry,
        inv.courierName,
        inv.awbNumber,
        inv.remarks,
        ...inv.items.map((i) => i.description),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (
      sortKey === 'totalQty' ||
      sortKey === 'totalBoxes' ||
      sortKey === 'totalKg' ||
      sortKey === 'grandTotal'
    ) {
      const cmp = Number(a[sortKey] || 0) - Number(b[sortKey] || 0);
      return sortAsc ? cmp : -cmp;
    }
    if (sortKey === 'status') {
      const stA = getEffectiveInvoiceStatus(a, refDate);
      const stB = getEffectiveInvoiceStatus(b, refDate);
      const cmp = stA.localeCompare(stB);
      return sortAsc ? cmp : -cmp;
    }
    const valA = String(a[sortKey] ?? '');
    const valB = String(b[sortKey] ?? '');
    const cmp = valA.localeCompare(valB, undefined, { numeric: true, sensitivity: 'base' });
    return sortAsc ? cmp : -cmp;
  });
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function chunkToWords(n: number): string {
  const parts: string[] = [];
  if (n >= 100) {
    parts.push(`${ONES[Math.floor(n / 100)]} Hundred`);
    n %= 100;
  }
  if (n >= 20) {
    const tensWord = TENS[Math.floor(n / 10)];
    const onesWord = ONES[n % 10];
    parts.push(onesWord ? `${tensWord} ${onesWord}` : tensWord);
  } else if (n > 0) {
    parts.push(ONES[n]);
  }
  return parts.join(' ');
}

function intToWords(n: number): string {
  if (n <= 0) return 'Zero';
  const scales: Array<[number, string]> = [
    [1_000_000_000, 'Billion'],
    [1_000_000, 'Million'],
    [1_000, 'Thousand'],
    [1, ''],
  ];
  const parts: string[] = [];
  let remaining = Math.floor(n);
  for (const [value, label] of scales) {
    if (remaining >= value) {
      const chunk = Math.floor(remaining / value);
      remaining %= value;
      parts.push(label ? `${chunkToWords(chunk)} ${label}` : chunkToWords(chunk));
    }
  }
  return parts.join(' ');
}

const CURRENCY_LABELS: Record<string, { major: string; minor: string }> = {
  USD: { major: 'US Dollars', minor: 'Cents' },
  EUR: { major: 'Euros', minor: 'Cents' },
  GBP: { major: 'British Pounds', minor: 'Pence' },
  BDT: { major: 'Bangladeshi Taka', minor: 'Poisha' },
  HKD: { major: 'Hong Kong Dollars', minor: 'Cents' },
  CNY: { major: 'Chinese Yuan', minor: 'Fen' },
};

export function numberToWordsCurrency(amount: number, currency = 'USD'): string {
  const safe = Math.max(0, roundTo(toSafeNumber(amount), 2));
  const whole = Math.floor(safe);
  const cents = Math.round((safe - whole) * 100);
  const cur = currency.toUpperCase();
  const labels = CURRENCY_LABELS[cur] || { major: cur, minor: 'Cents' };
  const wholeWords = intToWords(whole);
  if (cents > 0) {
    return `${labels.major} ${wholeWords} and ${intToWords(cents)} ${labels.minor} Only`;
  }
  return `${labels.major} ${wholeWords} Only`;
}

export function loadSampleInvoicesLocal(): SampleInvoice[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SAMPLE_INVOICES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is SampleInvoice => Boolean(item && typeof item === 'object' && item.id && item.invoiceNo))
      .map((item) => {
        const items = Array.isArray(item.items)
          ? item.items.map((row, idx) => ({
              id: String(row.id || `item_${idx + 1}`),
              lineNo: Number(row.lineNo) || idx + 1,
              description: String(row.description || ''),
              qty: Math.max(0, toSafeNumber(row.qty)),
              unit: String(row.unit || 'PCS'),
              boxes: Math.max(0, Math.trunc(toSafeNumber(row.boxes))),
              kg: Math.max(0, toSafeNumber(row.kg)),
              unitPrice: Math.max(0, toSafeNumber(row.unitPrice)),
              lineTotal: computeInvoiceItemTotal(row.qty, row.unitPrice),
            }))
          : [];
        const totals = computeInvoiceTotals(items);
        return {
          ...item,
          id: String(item.id),
          invoiceNo: String(item.invoiceNo),
          invoiceSeq: item.invoiceSeq ?? extractInvoiceSequence(String(item.invoiceNo)),
          invoiceDate: String(item.invoiceDate || getTodayIso()),
          customerId: String(item.customerId || ''),
          customerCompany: String(item.customerCompany || ''),
          customerContact: String(item.customerContact || ''),
          customerAddress: String(item.customerAddress || ''),
          customerCountry: String(item.customerCountry || ''),
          courierName: String(item.courierName || ''),
          awbNumber: String(item.awbNumber || ''),
          expectedDeliveryDate: String(item.expectedDeliveryDate || ''),
          actualDeliveryDate: String(item.actualDeliveryDate || ''),
          currency: String(item.currency || 'USD').toUpperCase(),
          totalQty: totals.totalQty,
          totalBoxes: totals.totalBoxes,
          totalKg: totals.totalKg,
          grandTotal: totals.grandTotal,
          status: computeInvoiceStatus(item),
          remarks: String(item.remarks || ''),
          items,
        };
      });
  } catch {
    return [];
  }
}

export function saveSampleInvoicesLocal(invoices: SampleInvoice[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SAMPLE_INVOICES_STORAGE_KEY, JSON.stringify(invoices));
  } catch {
    // ignore storage quota errors
  }
}

export function loadNextInvoiceNoLocal(): number {
  if (typeof localStorage === 'undefined') return DEFAULT_START_INVOICE_NO;
  try {
    const raw = localStorage.getItem(SAMPLE_NEXT_INVOICE_NO_KEY);
    const n = Number(raw);
    return Number.isSafeInteger(n) && n >= DEFAULT_START_INVOICE_NO ? n : DEFAULT_START_INVOICE_NO;
  } catch {
    return DEFAULT_START_INVOICE_NO;
  }
}

export function saveNextInvoiceNoLocal(nextNo: number): void {
  if (typeof localStorage === 'undefined') return;
  if (!Number.isSafeInteger(nextNo) || nextNo < DEFAULT_START_INVOICE_NO) return;
  try {
    localStorage.setItem(SAMPLE_NEXT_INVOICE_NO_KEY, String(nextNo));
  } catch {
    // ignore storage quota errors
  }
}

export const SAMPLE_INVOICE_CARRY_ITEMS_KEY = 'MAINETTI_SAMPLE_INVOICE_CARRY_ITEMS_V1';

export type CarryOverItemTemplate = Pick<
  SampleInvoiceItemInput,
  'description' | 'qty' | 'unit' | 'boxes'
>;

export function buildCarryOverItems(items: SampleInvoiceItemInput[]): CarryOverItemTemplate[] {
  return items
    .map((item) => ({
      description: cleanLine(item.description, 400),
      qty: Math.max(0, roundTo(toSafeNumber(item.qty), 3)),
      unit: cleanLine(item.unit, 40).toUpperCase() || 'PCS',
      boxes: Math.max(0, Math.trunc(toSafeNumber(item.boxes))),
    }))
    .filter((item) => item.description.length > 0 || item.qty > 0 || item.boxes > 0);
}

export function loadCarryOverItemsLocal(): CarryOverItemTemplate[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SAMPLE_INVOICE_CARRY_ITEMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return buildCarryOverItems(parsed as SampleInvoiceItemInput[]);
  } catch {
    return [];
  }
}

export function saveCarryOverItemsLocal(items: SampleInvoiceItemInput[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const templates = buildCarryOverItems(items);
    if (templates.length === 0) {
      localStorage.removeItem(SAMPLE_INVOICE_CARRY_ITEMS_KEY);
    } else {
      localStorage.setItem(SAMPLE_INVOICE_CARRY_ITEMS_KEY, JSON.stringify(templates));
    }
  } catch {
    // ignore storage quota errors
  }
}
