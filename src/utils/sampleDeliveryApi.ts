import type {
  SampleCustomer,
  SampleCustomerInput,
  SampleInvoice,
  SampleInvoiceInput,
} from '../types/sampleDelivery';
import { getApiAuthToken } from './sqlApiClient';

function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  const token = getApiAuthToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export interface FetchSampleCustomersResult {
  ok: boolean;
  sqlConnected: boolean;
  schemaReady: boolean;
  customers: SampleCustomer[];
  message?: string;
  error?: string;
}

export async function fetchSampleCustomersApi(): Promise<FetchSampleCustomersResult> {
  try {
    const res = await fetch('/api/sample/customers', {
      headers: buildHeaders(),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return {
        ok: false,
        sqlConnected: Boolean(json.sqlConnected),
        schemaReady: Boolean(json.schemaReady),
        customers: [],
        error: json.error || 'Failed to load sample customers.',
      };
    }
    return {
      ok: true,
      sqlConnected: Boolean(json.sqlConnected),
      schemaReady: Boolean(json.schemaReady),
      customers: Array.isArray(json.customers) ? json.customers : [],
      message: typeof json.message === 'string' ? json.message : undefined,
    };
  } catch {
    return {
      ok: false,
      sqlConnected: false,
      schemaReady: false,
      customers: [],
      error: 'Network error while connecting to server.',
    };
  }
}

export async function createSampleCustomerApi(
  input: SampleCustomerInput
): Promise<
  | { ok: true; customer: SampleCustomer }
  | { ok: false; sqlConnected: boolean; schemaReady: boolean; error: string }
> {
  try {
    const res = await fetch('/api/sample/customers', {
      method: 'POST',
      headers: buildHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(input),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return {
        ok: false,
        sqlConnected: Boolean(json.sqlConnected),
        schemaReady: json.schemaReady !== false,
        error: json.error || 'Failed to create customer.',
      };
    }
    return { ok: true, customer: json.customer };
  } catch {
    return {
      ok: false,
      sqlConnected: false,
      schemaReady: false,
      error: 'Network error while creating customer.',
    };
  }
}

export async function updateSampleCustomerApi(
  id: string,
  input: SampleCustomerInput
): Promise<
  | { ok: true; customer: SampleCustomer }
  | { ok: false; sqlConnected: boolean; schemaReady: boolean; error: string }
> {
  try {
    const res = await fetch(`/api/sample/customers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: buildHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(input),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return {
        ok: false,
        sqlConnected: Boolean(json.sqlConnected),
        schemaReady: json.schemaReady !== false,
        error: json.error || 'Failed to update customer.',
      };
    }
    return { ok: true, customer: json.customer };
  } catch {
    return {
      ok: false,
      sqlConnected: false,
      schemaReady: false,
      error: 'Network error while updating customer.',
    };
  }
}

export async function deleteSampleCustomerApi(
  id: string
): Promise<{ ok: true } | { ok: false; sqlConnected: boolean; error: string }> {
  try {
    const res = await fetch(`/api/sample/customers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: buildHeaders(),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return {
        ok: false,
        sqlConnected: Boolean(json.sqlConnected),
        error: json.error || 'Failed to delete customer.',
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      sqlConnected: false,
      error: 'Network error while deleting customer.',
    };
  }
}

export async function importSampleCustomersApi(
  customers: SampleCustomerInput[],
  mode: 'skip' | 'update'
): Promise<
  | {
      ok: true;
      customers: SampleCustomer[];
      createdCount: number;
      updatedCount: number;
      skippedCount: number;
    }
  | { ok: false; sqlConnected: boolean; schemaReady: boolean; error: string }
> {
  try {
    const res = await fetch('/api/sample/customers/import', {
      method: 'POST',
      headers: buildHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ customers, mode }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return {
        ok: false,
        sqlConnected: Boolean(json.sqlConnected),
        schemaReady: json.schemaReady !== false,
        error: json.error || 'Failed to import customers.',
      };
    }
    return {
      ok: true,
      customers: Array.isArray(json.customers) ? json.customers : [],
      createdCount: Number(json.createdCount || 0),
      updatedCount: Number(json.updatedCount || 0),
      skippedCount: Number(json.skippedCount || 0),
    };
  } catch {
    return {
      ok: false,
      sqlConnected: false,
      schemaReady: false,
      error: 'Network error while importing customers.',
    };
  }
}

export interface FetchSampleInvoicesResult {
  ok: boolean;
  sqlConnected: boolean;
  schemaReady: boolean;
  invoices: SampleInvoice[];
  nextInvoiceNo: string;
  message?: string;
  error?: string;
}

export async function fetchSampleInvoicesApi(): Promise<FetchSampleInvoicesResult> {
  try {
    const res = await fetch('/api/sample/invoices', {
      headers: buildHeaders(),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return {
        ok: false,
        sqlConnected: Boolean(json.sqlConnected),
        schemaReady: Boolean(json.schemaReady),
        invoices: [],
        nextInvoiceNo: '66',
        error: json.error || 'Failed to load sample invoices.',
      };
    }
    return {
      ok: true,
      sqlConnected: Boolean(json.sqlConnected),
      schemaReady: Boolean(json.schemaReady),
      invoices: Array.isArray(json.invoices) ? json.invoices : [],
      nextInvoiceNo: String(json.nextInvoiceNo || '66'),
      message: typeof json.message === 'string' ? json.message : undefined,
    };
  } catch {
    return {
      ok: false,
      sqlConnected: false,
      schemaReady: false,
      invoices: [],
      nextInvoiceNo: '66',
      error: 'Network error while connecting to server.',
    };
  }
}

export async function createSampleInvoiceApi(
  input: SampleInvoiceInput
): Promise<
  | { ok: true; invoice: SampleInvoice; nextInvoiceNo: string }
  | { ok: false; sqlConnected: boolean; schemaReady: boolean; error: string }
> {
  try {
    const res = await fetch('/api/sample/invoices', {
      method: 'POST',
      headers: buildHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(input),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return {
        ok: false,
        sqlConnected: Boolean(json.sqlConnected),
        schemaReady: json.schemaReady !== false,
        error: json.error || 'Failed to save sample invoice.',
      };
    }
    return {
      ok: true,
      invoice: json.invoice,
      nextInvoiceNo: String(json.nextInvoiceNo || '66'),
    };
  } catch {
    return {
      ok: false,
      sqlConnected: false,
      schemaReady: false,
      error: 'Network error while saving sample invoice.',
    };
  }
}

export async function updateSampleInvoiceApi(
  id: string,
  input: SampleInvoiceInput
): Promise<
  | { ok: true; invoice: SampleInvoice }
  | { ok: false; sqlConnected: boolean; schemaReady: boolean; error: string }
> {
  try {
    const res = await fetch(`/api/sample/invoices/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: buildHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(input),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return {
        ok: false,
        sqlConnected: Boolean(json.sqlConnected),
        schemaReady: json.schemaReady !== false,
        error: json.error || 'Failed to update sample invoice.',
      };
    }
    return { ok: true, invoice: json.invoice };
  } catch {
    return {
      ok: false,
      sqlConnected: false,
      schemaReady: false,
      error: 'Network error while updating sample invoice.',
    };
  }
}

export interface SampleInvoiceDispatchInput {
  courierName: string;
  awbNumber: string;
  expectedDeliveryDate: string;
  actualDeliveryDate: string;
}

export async function updateSampleInvoiceDispatchApi(
  id: string,
  input: SampleInvoiceDispatchInput
): Promise<
  | { ok: true; invoice: SampleInvoice }
  | { ok: false; sqlConnected: boolean; schemaReady: boolean; error: string }
> {
  try {
    const res = await fetch(`/api/sample/invoices/${encodeURIComponent(id)}/dispatch`, {
      method: 'PATCH',
      headers: buildHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(input),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return {
        ok: false,
        sqlConnected: Boolean(json.sqlConnected),
        schemaReady: json.schemaReady !== false,
        error: json.error || 'Failed to update dispatch details.',
      };
    }
    return { ok: true, invoice: json.invoice };
  } catch {
    return {
      ok: false,
      sqlConnected: false,
      schemaReady: false,
      error: 'Network error while updating dispatch details.',
    };
  }
}

export async function deleteSampleInvoiceApi(
  id: string
): Promise<{ ok: true } | { ok: false; sqlConnected: boolean; error: string }> {
  try {
    const res = await fetch(`/api/sample/invoices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: buildHeaders(),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return {
        ok: false,
        sqlConnected: Boolean(json.sqlConnected),
        error: json.error || 'Failed to delete sample invoice.',
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      sqlConnected: false,
      error: 'Network error while deleting sample invoice.',
    };
  }
}
