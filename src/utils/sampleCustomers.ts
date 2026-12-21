import type {
  SampleCustomer,
  SampleCustomerInput,
  SampleCustomerSortKey,
} from '../types/sampleDelivery.ts';

export const SAMPLE_CUSTOMERS_STORAGE_KEY = 'MAINETTI_SAMPLE_CUSTOMERS_V1';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanString(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/[ \t]+/g, ' ').slice(0, maxLength);
}

function cleanMultiline(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join('\n')
    .slice(0, maxLength);
}

export function normalizeSampleCustomerInput(raw: unknown): SampleCustomerInput {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    company: cleanString(obj.company, 200),
    contactPerson: cleanString(obj.contactPerson, 150),
    designation: cleanString(obj.designation, 150),
    address: cleanMultiline(obj.address, 600),
    country: cleanString(obj.country, 100),
    email: cleanString(obj.email, 200),
    phone: cleanString(obj.phone, 60),
    mobile: cleanString(obj.mobile, 60),
  };
}

export function validateSampleCustomerInput(
  raw: unknown
):
  | { ok: true; value: SampleCustomerInput }
  | { ok: false; fieldErrors: Partial<Record<keyof SampleCustomerInput, string>>; error: string } {
  const value = normalizeSampleCustomerInput(raw);
  const fieldErrors: Partial<Record<keyof SampleCustomerInput, string>> = {};

  if (!value.company) {
    fieldErrors.company = 'Company name is required.';
  } else if (value.company.length < 2) {
    fieldErrors.company = 'Company name must be at least 2 characters.';
  }

  if (value.email && !EMAIL_PATTERN.test(value.email)) {
    fieldErrors.email = 'Enter a valid email address.';
  }

  const firstError = Object.values(fieldErrors)[0];
  if (firstError) {
    return { ok: false, fieldErrors, error: firstError };
  }

  return { ok: true, value };
}

export function getUniqueSampleCountries(customers: SampleCustomer[]): string[] {
  const seen = new Set<string>();
  for (const c of customers) {
    const country = c.country.trim();
    if (country) seen.add(country);
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b));
}

export function filterAndSortSampleCustomers(
  customers: SampleCustomer[],
  options: {
    searchQuery?: string;
    country?: string;
    sortKey?: SampleCustomerSortKey;
    sortAsc?: boolean;
  }
): SampleCustomer[] {
  const query = (options.searchQuery || '').trim().toLowerCase();
  const countryFilter = (options.country || '').trim().toLowerCase();
  const sortKey = options.sortKey || 'company';
  const sortAsc = options.sortAsc !== false;

  const filtered = customers.filter((c) => {
    if (countryFilter && countryFilter !== 'all') {
      if (c.country.trim().toLowerCase() !== countryFilter) return false;
    }
    if (!query) return true;
    const haystack = [
      c.company,
      c.contactPerson,
      c.designation,
      c.address,
      c.country,
      c.email,
      c.phone,
      c.mobile,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  return [...filtered].sort((a, b) => {
    const valA = String(a[sortKey] ?? '');
    const valB = String(b[sortKey] ?? '');
    const cmp = valA.localeCompare(valB, undefined, { numeric: true, sensitivity: 'base' });
    return sortAsc ? cmp : -cmp;
  });
}

export function hasDuplicateCompanyName(
  customers: SampleCustomer[],
  company: string,
  excludeId?: string
): boolean {
  const target = company.trim().toLowerCase();
  if (!target) return false;
  return customers.some(
    (c) => c.id !== excludeId && c.company.trim().toLowerCase() === target
  );
}

export function loadSampleCustomersLocal(): SampleCustomer[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SAMPLE_CUSTOMERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is SampleCustomer => Boolean(item && typeof item === 'object' && item.id && item.company))
      .map((item) => ({
        id: String(item.id),
        ...normalizeSampleCustomerInput(item),
        createdBy: item.createdBy ?? null,
        createdAt: item.createdAt ?? null,
        updatedAt: item.updatedAt ?? null,
      }));
  } catch {
    return [];
  }
}

export function saveSampleCustomersLocal(customers: SampleCustomer[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SAMPLE_CUSTOMERS_STORAGE_KEY, JSON.stringify(customers));
  } catch {
    // ignore storage quota errors
  }
}

export type SampleCustomerImportDuplicateMode = 'skip' | 'update';

export interface ParsedSampleCustomerRow {
  rowNumber: number;
  rawCompany: string;
  input: SampleCustomerInput;
  status: 'new' | 'existing' | 'duplicate_in_file' | 'invalid';
  existingCustomerId?: string;
  error?: string;
}

export interface ParsedSampleCustomerImportSummary {
  rows: ParsedSampleCustomerRow[];
  newRows: ParsedSampleCustomerRow[];
  existingRows: ParsedSampleCustomerRow[];
  duplicateInFileCount: number;
  invalidRows: ParsedSampleCustomerRow[];
  blankRowCount: number;
}

function normalizeImportHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

const IMPORT_HEADER_ALIASES: Record<string, keyof SampleCustomerInput> = {
  company: 'company',
  companyname: 'company',
  customer: 'company',
  customername: 'company',
  buyer: 'company',
  buyername: 'company',
  client: 'company',
  clientname: 'company',
  organization: 'company',
  organisation: 'company',
  consignee: 'company',

  contactperson: 'contactPerson',
  contact: 'contactPerson',
  contactname: 'contactPerson',
  attn: 'contactPerson',
  attention: 'contactPerson',
  person: 'contactPerson',
  name: 'contactPerson',

  designation: 'designation',
  title: 'designation',
  position: 'designation',
  jobtitle: 'designation',
  role: 'designation',

  address: 'address',
  deliveryaddress: 'address',
  shippingaddress: 'address',
  streetaddress: 'address',
  fulladdress: 'address',
  location: 'address',

  country: 'country',
  destination: 'country',
  destinationcountry: 'country',
  nation: 'country',

  email: 'email',
  emailaddress: 'email',
  mail: 'email',
  emailid: 'email',

  phone: 'phone',
  phoneno: 'phone',
  phonenumber: 'phone',
  tel: 'phone',
  telephone: 'phone',
  landline: 'phone',

  mobile: 'mobile',
  mobileno: 'mobile',
  mobilenumber: 'mobile',
  cell: 'mobile',
  cellphone: 'mobile',
  whatsapp: 'mobile',
};

function spreadsheetCellToString(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

export function mapSpreadsheetRowToCustomerInput(rawRow: Record<string, unknown>): {
  input: SampleCustomerInput;
  hasAnyData: boolean;
} {
  const mapped: Partial<Record<keyof SampleCustomerInput, string>> = {};
  let hasAnyData = false;

  for (const [key, rawVal] of Object.entries(rawRow)) {
    const strVal = spreadsheetCellToString(rawVal).trim();
    if (!strVal) continue;
    const normKey = normalizeImportHeader(key);
    const targetField = IMPORT_HEADER_ALIASES[normKey];
    if (targetField) {
      hasAnyData = true;
      if (!mapped[targetField]) {
        mapped[targetField] = strVal;
      }
    }
  }

  return {
    input: normalizeSampleCustomerInput(mapped),
    hasAnyData,
  };
}

export function parseSampleCustomerImportRows(
  rawRows: Record<string, unknown>[],
  existingCustomers: SampleCustomer[]
): ParsedSampleCustomerImportSummary {
  const existingByCompany = new Map<string, SampleCustomer>();
  for (const cust of existingCustomers) {
    const key = cust.company.trim().toLowerCase();
    if (key && !existingByCompany.has(key)) {
      existingByCompany.set(key, cust);
    }
  }

  const seenInFile = new Set<string>();
  const rows: ParsedSampleCustomerRow[] = [];
  const newRows: ParsedSampleCustomerRow[] = [];
  const existingRows: ParsedSampleCustomerRow[] = [];
  const invalidRows: ParsedSampleCustomerRow[] = [];
  let duplicateInFileCount = 0;
  let blankRowCount = 0;

  rawRows.forEach((rawRow, idx) => {
    const rowNumber = idx + 2; // Excel row 1 is header
    const allEmpty = Object.values(rawRow).every((v) => spreadsheetCellToString(v).trim() === '');
    if (allEmpty) {
      blankRowCount++;
      return;
    }

    const { input } = mapSpreadsheetRowToCustomerInput(rawRow);
    const validation = validateSampleCustomerInput(input);
    if (!validation.ok) {
      const invalidRow: ParsedSampleCustomerRow = {
        rowNumber,
        rawCompany: input.company,
        input,
        status: 'invalid',
        error: validation.error,
      };
      rows.push(invalidRow);
      invalidRows.push(invalidRow);
      return;
    }

    const cleanInput = validation.value;
    const companyKey = cleanInput.company.toLowerCase();

    if (seenInFile.has(companyKey)) {
      duplicateInFileCount++;
      const dupRow: ParsedSampleCustomerRow = {
        rowNumber,
        rawCompany: cleanInput.company,
        input: cleanInput,
        status: 'duplicate_in_file',
        error: 'Duplicate company row inside uploaded file.',
      };
      rows.push(dupRow);
      return;
    }
    seenInFile.add(companyKey);

    const match = existingByCompany.get(companyKey);
    if (match) {
      const existingRow: ParsedSampleCustomerRow = {
        rowNumber,
        rawCompany: cleanInput.company,
        input: cleanInput,
        status: 'existing',
        existingCustomerId: match.id,
      };
      rows.push(existingRow);
      existingRows.push(existingRow);
    } else {
      const newRow: ParsedSampleCustomerRow = {
        rowNumber,
        rawCompany: cleanInput.company,
        input: cleanInput,
        status: 'new',
      };
      rows.push(newRow);
      newRows.push(newRow);
    }
  });

  return {
    rows,
    newRows,
    existingRows,
    duplicateInFileCount,
    invalidRows,
    blankRowCount,
  };
}

export function applySampleCustomerImportLocal(
  existingCustomers: SampleCustomer[],
  inputs: SampleCustomerInput[],
  mode: SampleCustomerImportDuplicateMode,
  actor: string,
  createId: () => string
): {
  customers: SampleCustomer[];
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
} {
  const next = [...existingCustomers];
  const indexByCompany = new Map<string, number>();
  next.forEach((c, idx) => {
    const key = c.company.trim().toLowerCase();
    if (key && !indexByCompany.has(key)) {
      indexByCompany.set(key, idx);
    }
  });

  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  const nowIso = new Date().toISOString();

  for (const rawInput of inputs) {
    const check = validateSampleCustomerInput(rawInput);
    if (!check.ok) {
      skippedCount++;
      continue;
    }
    const clean = check.value;
    const key = clean.company.toLowerCase();
    const existingIdx = indexByCompany.get(key);

    if (existingIdx !== undefined) {
      if (mode === 'update') {
        const prev = next[existingIdx];
        next[existingIdx] = {
          ...prev,
          ...clean,
          updatedAt: nowIso,
        };
        updatedCount++;
      } else {
        skippedCount++;
      }
      continue;
    }

    const created: SampleCustomer = {
      id: createId(),
      ...clean,
      createdBy: actor,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    indexByCompany.set(key, next.length);
    next.push(created);
    createdCount++;
  }

  return {
    customers: next,
    createdCount,
    updatedCount,
    skippedCount,
  };
}
