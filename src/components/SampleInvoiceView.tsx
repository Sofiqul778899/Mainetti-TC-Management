import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  FileText,
  Plus,
  Trash2,
  Printer,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  X,
  Database,
  Lock,
  Users,
  Clock,
  Package,
  Search,
  Edit3,
  Save,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  RotateCcw,
} from 'lucide-react';
import {
  SAMPLE_CURRENCIES,
  SAMPLE_UNITS,
  type SampleCustomer,
  type SampleInvoice,
  type SampleInvoiceInput,
  type SampleInvoiceItemInput,
  type SampleInvoiceSortKey,
} from '../types/sampleDelivery';
import type { AuthUser } from '../utils/sqlApiClient';
import { loadSampleCustomersLocal } from '../utils/sampleCustomers';
import {
  DEFAULT_START_INVOICE_NO,
  allocateUniqueNextInvoiceNo,
  computeInvoiceDelayInfo,
  computeInvoiceItemTotal,
  computeInvoiceStatus,
  computeInvoiceTotals,
  filterAndSortSampleInvoices,
  getEffectiveInvoiceStatus,
  loadCarryOverItemsLocal,
  loadNextInvoiceNoLocal,
  loadSampleInvoicesLocal,
  saveCarryOverItemsLocal,
  saveNextInvoiceNoLocal,
  saveSampleInvoicesLocal,
  validateSampleInvoiceInput,
  type CarryOverItemTemplate,
} from '../utils/sampleInvoices';
import {
  createSampleInvoiceApi,
  fetchSampleCustomersApi,
  fetchSampleInvoicesApi,
  updateSampleInvoiceApi,
} from '../utils/sampleDeliveryApi';
import { SearchableCustomerSelect } from './SearchableCustomerSelect';

interface SampleInvoiceViewProps {
  isReadOnly?: boolean;
  authUser?: AuthUser | null;
  selectedInvoiceId?: string | null;
  onClearSelectedInvoice?: () => void;
  onNavigateToCustomers?: () => void;
  onPrintInvoice?: (invoiceId: string) => void;
  onOpenRegister?: () => void;
}

type StorageMode = 'loading' | 'sql' | 'schema_missing' | 'local';

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function generateLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function createEmptyItem(): SampleInvoiceItemInput {
  return {
    id: generateLocalId('sii'),
    description: '',
    qty: 1,
    unit: 'PCS',
    boxes: 1,
    kg: 0,
    unitPrice: 0,
  };
}

function createItemsFromCarryOver(templates: CarryOverItemTemplate[]): SampleInvoiceItemInput[] {
  if (!templates || templates.length === 0) {
    return [createEmptyItem()];
  }
  return templates.map((tpl) => ({
    id: generateLocalId('sii'),
    description: tpl.description,
    qty: tpl.qty,
    unit: tpl.unit || 'PCS',
    boxes: tpl.boxes,
    kg: 0,
    unitPrice: 0,
  }));
}

function buildFreshForm(
  nextInvoiceNo: string,
  carryOverItems: CarryOverItemTemplate[] = []
): SampleInvoiceInput {
  return {
    invoiceNo: nextInvoiceNo,
    invoiceDate: getTodayIso(),
    customerId: '',
    customerCompany: '',
    customerContact: '',
    customerAddress: '',
    customerCountry: '',
    courierName: '',
    awbNumber: '',
    expectedDeliveryDate: '',
    actualDeliveryDate: '',
    currency: 'USD',
    remarks: '',
    items: createItemsFromCarryOver(carryOverItems),
  };
}

function invoiceToForm(inv: SampleInvoice): SampleInvoiceInput {
  return {
    invoiceNo: inv.invoiceNo,
    invoiceDate: inv.invoiceDate,
    customerId: inv.customerId,
    customerCompany: inv.customerCompany,
    customerContact: inv.customerContact,
    customerAddress: inv.customerAddress,
    customerCountry: inv.customerCountry,
    courierName: inv.courierName,
    awbNumber: inv.awbNumber,
    expectedDeliveryDate: inv.expectedDeliveryDate,
    actualDeliveryDate: inv.actualDeliveryDate,
    currency: inv.currency || 'USD',
    remarks: inv.remarks,
    items:
      inv.items.length > 0
        ? inv.items.map((item) => ({
            id: item.id,
            description: item.description,
            qty: item.qty,
            unit: item.unit || 'PCS',
            boxes: item.boxes,
            kg: item.kg,
            unitPrice: item.unitPrice,
          }))
        : [createEmptyItem()],
  };
}

export const SampleInvoiceView: React.FC<SampleInvoiceViewProps> = ({
  isReadOnly = false,
  authUser,
  selectedInvoiceId,
  onClearSelectedInvoice,
  onNavigateToCustomers,
  onPrintInvoice,
  onOpenRegister,
}) => {
  const [storageMode, setStorageMode] = useState<StorageMode>('loading');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [customers, setCustomers] = useState<SampleCustomer[]>([]);
  const [invoices, setInvoices] = useState<SampleInvoice[]>([]);
  const [suggestedNextNo, setSuggestedNextNo] = useState<string>(String(DEFAULT_START_INVOICE_NO));

  // Grid view filters & sorting
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortKey, setSortKey] = useState<SampleInvoiceSortKey>('invoiceNo');
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  // Popup modal form state (hidden by default!)
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<SampleInvoiceInput>(() =>
    buildFreshForm(String(DEFAULT_START_INVOICE_NO), loadCarryOverItemsLocal())
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>('');
  const [bannerNotice, setBannerNotice] = useState<{
    type: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const lastOpenedSelectedIdRef = useRef<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    const [custRes, invRes] = await Promise.all([
      fetchSampleCustomersApi(),
      fetchSampleInvoicesApi(),
    ]);

    if (invRes.ok && invRes.sqlConnected && invRes.schemaReady) {
      setStorageMode('sql');
      setStatusMessage('');
      setCustomers(custRes.ok ? custRes.customers : []);
      setInvoices(invRes.invoices);
      setSuggestedNextNo(
        invRes.nextInvoiceNo || allocateUniqueNextInvoiceNo(invRes.invoices).invoiceNo
      );
    } else if (invRes.ok && invRes.sqlConnected && !invRes.schemaReady) {
      const localCust = loadSampleCustomersLocal();
      const localInv = loadSampleInvoicesLocal();
      setStorageMode('schema_missing');
      setStatusMessage(
        invRes.message ||
          'SQL Server is connected, but Sample Delivery tables are not created yet. Run server/sql/sample_delivery_schema.sql in SSMS.'
      );
      setCustomers(localCust);
      setInvoices(localInv);
      setSuggestedNextNo(allocateUniqueNextInvoiceNo(localInv, loadNextInvoiceNoLocal()).invoiceNo);
    } else {
      const localCust = loadSampleCustomersLocal();
      const localInv = loadSampleInvoicesLocal();
      setStorageMode('local');
      setStatusMessage(
        'SQL Server is not connected in this environment. Invoices are stored in browser Local Preview Storage.'
      );
      setCustomers(localCust);
      setInvoices(localInv);
      setSuggestedNextNo(allocateUniqueNextInvoiceNo(localInv, loadNextInvoiceNoLocal()).invoiceNo);
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Open modal automatically when navigated from Register with an invoice ID
  useEffect(() => {
    if (!selectedInvoiceId) {
      lastOpenedSelectedIdRef.current = null;
      return;
    }
    if (selectedInvoiceId === lastOpenedSelectedIdRef.current || invoices.length === 0) return;
    const found = invoices.find((i) => i.id === selectedInvoiceId);
    if (found) {
      lastOpenedSelectedIdRef.current = found.id;
      setEditingId(found.id);
      setForm(invoiceToForm(found));
      setFieldErrors({});
      setFormError('');
      setIsModalOpen(true);
    }
  }, [selectedInvoiceId, invoices]);

  // Close modal with Escape (only when not saving)
  useEffect(() => {
    if (!isModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        handleCloseModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const filteredInvoices = useMemo(
    () =>
      filterAndSortSampleInvoices(invoices, {
        searchQuery,
        sortKey,
        sortAsc,
      }),
    [invoices, searchQuery, sortKey, sortAsc]
  );

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === form.customerId) || null,
    [customers, form.customerId]
  );

  const liveTotals = useMemo(() => computeInvoiceTotals(form.items), [form.items]);
  const liveStatus = useMemo(() => computeInvoiceStatus(form), [form]);
  const liveDelay = useMemo(
    () => computeInvoiceDelayInfo(form.expectedDeliveryDate, form.actualDeliveryDate),
    [form.expectedDeliveryDate, form.actualDeliveryDate]
  );

  const handleSort = (key: SampleInvoiceSortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(key !== 'invoiceNo' && key !== 'invoiceDate');
    }
  };

  const renderSortIcon = (key: SampleInvoiceSortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />;
    return sortAsc ? (
      <ArrowUp className="w-3 h-3 text-blue-300 shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 text-blue-300 shrink-0" />
    );
  };

  const handleOpenNewModal = () => {
    if (isReadOnly) return;
    const allocated = allocateUniqueNextInvoiceNo(
      invoices,
      storageMode === 'local' ? loadNextInvoiceNoLocal() : Number(suggestedNextNo)
    );
    lastOpenedSelectedIdRef.current = null;
    onClearSelectedInvoice?.();
    setEditingId(null);
    setForm(buildFreshForm(allocated.invoiceNo, loadCarryOverItemsLocal()));
    setFieldErrors({});
    setFormError('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (inv: SampleInvoice) => {
    lastOpenedSelectedIdRef.current = inv.id;
    setEditingId(inv.id);
    setForm(invoiceToForm(inv));
    setFieldErrors({});
    setFormError('');
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    if (isSaving) return;
    setIsModalOpen(false);
    setFieldErrors({});
    setFormError('');
    if (selectedInvoiceId) {
      lastOpenedSelectedIdRef.current = null;
      onClearSelectedInvoice?.();
    }
  };

  const handleFieldChange = <K extends keyof SampleInvoiceInput>(
    key: K,
    value: SampleInvoiceInput[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
    if (formError) setFormError('');
  };

  const handleSelectCustomer = (customerId: string) => {
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) {
      setForm((prev) => ({
        ...prev,
        customerId: '',
        customerCompany: '',
        customerContact: '',
        customerAddress: '',
        customerCountry: '',
      }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      customerId: cust.id,
      customerCompany: cust.company,
      customerContact: [cust.contactPerson, cust.designation].filter(Boolean).join(' — '),
      customerAddress: cust.address,
      customerCountry: cust.country,
    }));
    if (fieldErrors.customerId) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.customerId;
        return next;
      });
    }
    if (formError) setFormError('');
  };

  const handleItemChange = (
    idx: number,
    field: keyof SampleInvoiceItemInput,
    rawValue: string
  ) => {
    setForm((prev) => {
      const nextItems = prev.items.map((item, i) => {
        if (i !== idx) return item;
        if (field === 'description' || field === 'unit') {
          return { ...item, [field]: rawValue };
        }
        const num = rawValue === '' ? 0 : Number(rawValue);
        return { ...item, [field]: Number.isFinite(num) && num >= 0 ? num : 0 };
      });
      return { ...prev, items: nextItems };
    });
    if (fieldErrors.items) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.items;
        return next;
      });
    }
    if (formError) setFormError('');
  };

  const handleAddItem = () => {
    setForm((prev) => ({ ...prev, items: [...prev.items, createEmptyItem()] }));
  };

  const handleRemoveItem = (idx: number) => {
    setForm((prev) => {
      if (prev.items.length <= 1) return { ...prev, items: [createEmptyItem()] };
      return { ...prev, items: prev.items.filter((_, i) => i !== idx) };
    });
  };

  const handleSave = async (openPrintAfter = true) => {
    if (isReadOnly || isSaving) return;
    setFormError('');
    setBannerNotice(null);

    const check = validateSampleInvoiceInput(form, { allowAutoInvoiceNo: true });
    if (!check.ok) {
      setFieldErrors(check.fieldErrors);
      setFormError(check.error);
      return;
    }

    setIsSaving(true);
    try {
      let savedInvoice: SampleInvoice | null = null;
      let nextNoStr = suggestedNextNo;

      if (storageMode === 'sql') {
        if (editingId) {
          const res = await updateSampleInvoiceApi(editingId, check.value);
          if (!res.ok) {
            setFormError(res.error);
            return;
          }
          savedInvoice = res.invoice;
          const updatedList = invoices.map((inv) => (inv.id === editingId ? res.invoice : inv));
          setInvoices(updatedList);
          nextNoStr = allocateUniqueNextInvoiceNo(updatedList).invoiceNo;
          setSuggestedNextNo(nextNoStr);
          setBannerNotice({
            type: 'success',
            text: `Updated Sample Invoice #${res.invoice.invoiceNo} in SQL Server.`,
          });
        } else {
          // Server authoritatively allocates the unique auto invoice number.
          const res = await createSampleInvoiceApi({ ...check.value, invoiceNo: '' });
          if (!res.ok) {
            setFormError(res.error);
            return;
          }
          savedInvoice = res.invoice;
          const nextList = [res.invoice, ...invoices];
          setInvoices(nextList);
          nextNoStr = res.nextInvoiceNo || allocateUniqueNextInvoiceNo(nextList).invoiceNo;
          setSuggestedNextNo(nextNoStr);
          setBannerNotice({
            type: 'success',
            text: `Saved Sample Invoice #${res.invoice.invoiceNo} in SQL Server.`,
          });
        }
      } else {
        const nowIso = new Date().toISOString();
        const actor = authUser?.displayName || authUser?.username || 'System';
        const v = check.value;
        if (editingId) {
          const prev = invoices.find((i) => i.id === editingId);
          if (!prev) {
            setFormError('Selected invoice was not found.');
            return;
          }
          savedInvoice = {
            id: editingId,
            invoiceNo: prev.invoiceNo,
            invoiceSeq: prev.invoiceSeq,
            invoiceDate: v.invoiceDate,
            customerId: v.customerId,
            customerCompany: v.customerCompany,
            customerContact: v.customerContact,
            customerAddress: v.customerAddress,
            customerCountry: v.customerCountry,
            courierName: v.courierName,
            awbNumber: v.awbNumber,
            expectedDeliveryDate: v.expectedDeliveryDate,
            actualDeliveryDate: v.actualDeliveryDate,
            currency: v.currency,
            totalQty: check.totals.totalQty,
            totalBoxes: check.totals.totalBoxes,
            totalKg: check.totals.totalKg,
            grandTotal: check.totals.grandTotal,
            status: check.status,
            remarks: v.remarks,
            items: check.items.map((it) => ({ ...it, id: it.id || generateLocalId('sii') })),
            createdBy: prev.createdBy || actor,
            createdAt: prev.createdAt || nowIso,
            updatedAt: nowIso,
          };
          const nextList = invoices.map((inv) => (inv.id === editingId ? savedInvoice! : inv));
          setInvoices(nextList);
          saveSampleInvoicesLocal(nextList);
          nextNoStr = allocateUniqueNextInvoiceNo(nextList, loadNextInvoiceNoLocal()).invoiceNo;
          setSuggestedNextNo(nextNoStr);
          setBannerNotice({
            type: 'success',
            text: `Updated Sample Invoice #${savedInvoice.invoiceNo} in Local Preview Storage.`,
          });
        } else {
          // Always allocate a fresh unique auto invoice number at save time across both memory and localStorage.
          const latestLocal = loadSampleInvoicesLocal();
          const poolForSeq = [...latestLocal, ...invoices];
          const allocated = allocateUniqueNextInvoiceNo(poolForSeq, loadNextInvoiceNoLocal());

          savedInvoice = {
            id: generateLocalId('si'),
            invoiceNo: allocated.invoiceNo,
            invoiceSeq: allocated.invoiceSeq,
            invoiceDate: v.invoiceDate,
            customerId: v.customerId,
            customerCompany: v.customerCompany,
            customerContact: v.customerContact,
            customerAddress: v.customerAddress,
            customerCountry: v.customerCountry,
            courierName: v.courierName,
            awbNumber: v.awbNumber,
            expectedDeliveryDate: v.expectedDeliveryDate,
            actualDeliveryDate: v.actualDeliveryDate,
            currency: v.currency,
            totalQty: check.totals.totalQty,
            totalBoxes: check.totals.totalBoxes,
            totalKg: check.totals.totalKg,
            grandTotal: check.totals.grandTotal,
            status: check.status,
            remarks: v.remarks,
            items: check.items.map((it) => ({ ...it, id: it.id || generateLocalId('sii') })),
            createdBy: actor,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          const nextList = [savedInvoice, ...invoices];
          setInvoices(nextList);
          saveSampleInvoicesLocal(nextList);
          const nextAlloc = allocateUniqueNextInvoiceNo(nextList, allocated.invoiceSeq + 1);
          saveNextInvoiceNoLocal(nextAlloc.invoiceSeq);
          nextNoStr = nextAlloc.invoiceNo;
          setSuggestedNextNo(nextNoStr);
          setBannerNotice({
            type: 'success',
            text: `Saved Sample Invoice #${savedInvoice.invoiceNo} in Local Preview Storage.`,
          });
        }
      }

      // Persist ONLY description, qty, unit, and boxes for the next new invoice
      saveCarryOverItemsLocal(check.value.items);
      const nextCarry = loadCarryOverItemsLocal();

      // Auto-clear form keeping only description, qty, unit, and boxes
      setEditingId(null);
      setForm(buildFreshForm(nextNoStr, nextCarry));
      setFieldErrors({});
      setFormError('');
      lastOpenedSelectedIdRef.current = null;
      onClearSelectedInvoice?.();
      setIsModalOpen(false);

      if (openPrintAfter && savedInvoice && onPrintInvoice) {
        onPrintInvoice(savedInvoice.id);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const renderStatusBadge = (inv: SampleInvoice) => {
    const status = getEffectiveInvoiceStatus(inv);
    const delay = computeInvoiceDelayInfo(inv.expectedDeliveryDate, inv.actualDeliveryDate);
    const cls =
      status === 'Delivered'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : status === 'Delayed'
        ? 'bg-red-50 text-red-700 border-red-200'
        : status === 'In Transit'
        ? 'bg-blue-50 text-blue-700 border-blue-200'
        : 'bg-amber-50 text-amber-800 border-amber-200';
    return (
      <span className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 border rounded-sm whitespace-nowrap ${cls}`}>
        {status}
        {delay.isDelayed ? ` +${delay.delayDays}d` : ''}
      </span>
    );
  };

  const formStatusBadgeClass =
    liveStatus === 'Delivered'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : liveStatus === 'Delayed'
      ? 'bg-red-50 text-red-700 border-red-200'
      : liveStatus === 'In Transit'
      ? 'bg-blue-50 text-blue-700 border-blue-200'
      : 'bg-amber-50 text-amber-800 border-amber-200';

  return (
    <div className="space-y-2.5">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-sm px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-sm bg-[#0b1b3d] text-white flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4 text-blue-200" />
          </div>
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <h1 className="text-sm font-black uppercase tracking-wide text-[#0b1b3d]">
              Sample Invoice
            </h1>
            <span
              className={`text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 border rounded-sm ${
                storageMode === 'sql'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : storageMode === 'schema_missing'
                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                  : 'bg-blue-50 text-blue-700 border-blue-200'
              }`}
            >
              {storageMode === 'sql'
                ? 'SQL Server'
                : storageMode === 'schema_missing'
                ? 'SQL Script Needed'
                : 'Local Preview Storage'}
            </span>
            {isReadOnly && (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 bg-slate-100 text-slate-600 border border-slate-300 rounded-sm">
                <Lock className="w-2.5 h-2.5" />
                Read Only
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => loadData()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-sm cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {onOpenRegister && (
            <button
              type="button"
              onClick={onOpenRegister}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-sm cursor-pointer"
            >
              <span>Register</span>
            </button>
          )}

          {!isReadOnly && (
            <button
              type="button"
              onClick={handleOpenNewModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide bg-[#0b1b3d] hover:bg-[#162d59] text-white rounded-sm cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Invoice</span>
            </button>
          )}
        </div>
      </div>

      {/* Storage Banner */}
      {storageMode === 'schema_missing' && (
        <div className="bg-amber-50 border border-amber-300 rounded-sm px-3 py-2 flex items-start gap-2 text-xs text-amber-900">
          <Database className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <strong>SQL Server tables not created yet:</strong> {statusMessage}
          </div>
        </div>
      )}

      {bannerNotice && (
        <div
          className={`border rounded-sm px-3 py-1.5 flex items-center justify-between gap-2 text-xs ${
            bannerNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : bannerNotice.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {bannerNotice.type === 'success' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{bannerNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerNotice(null)}
            className="p-0.5 hover:opacity-70 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search Bar */}
      <div className="bg-white border border-slate-200 rounded-sm px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-1 min-w-[220px] max-w-md">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Search invoices"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d] focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-slate-600 hover:text-[#0b1b3d] hover:bg-slate-100 rounded-sm cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
        <div className="text-[11px] font-mono font-semibold text-slate-500">
          Showing <span className="text-[#0b1b3d] font-bold">{filteredInvoices.length}</span> of{' '}
          {invoices.length} invoices
        </div>
      </div>

      {/* Grid View Table */}
      <div className="bg-white border border-slate-200 rounded-sm overflow-hidden">
        {isLoading ? (
          <div className="p-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-[#0b1b3d]" />
            <span>Loading sample invoices...</span>
          </div>
        ) : invoices.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-sm bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto">
              <FileText className="w-6 h-6 text-slate-400" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-[#0b1b3d]">No sample invoices yet</h2>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Click <strong>New Invoice</strong> to create invoice #{suggestedNextNo} and preview it for print.
              </p>
            </div>
            {!isReadOnly && (
              <button
                type="button"
                onClick={handleOpenNewModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wide bg-[#0b1b3d] hover:bg-[#162d59] text-white rounded-sm cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Invoice</span>
              </button>
            )}
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-xs font-semibold text-slate-700">No invoices match your search.</p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-sm cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear Search</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead>
                <tr className="bg-[#0b1b3d] text-white text-[10px] font-bold font-mono uppercase tracking-wider">
                  <th className="px-2.5 py-2 border-r border-white/10 whitespace-nowrap w-20">
                    <button
                      type="button"
                      onClick={() => handleSort('invoiceNo')}
                      className="inline-flex items-center gap-1 hover:text-blue-200 cursor-pointer uppercase"
                    >
                      <span>Inv #</span>
                      {renderSortIcon('invoiceNo')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 whitespace-nowrap w-28">
                    <button
                      type="button"
                      onClick={() => handleSort('invoiceDate')}
                      className="inline-flex items-center gap-1 hover:text-blue-200 cursor-pointer uppercase"
                    >
                      <span>Date</span>
                      {renderSortIcon('invoiceDate')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 min-w-[180px]">
                    <button
                      type="button"
                      onClick={() => handleSort('customerCompany')}
                      className="inline-flex items-center gap-1 hover:text-blue-200 cursor-pointer uppercase"
                    >
                      <span>Customer</span>
                      {renderSortIcon('customerCompany')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 min-w-[180px]">Description</th>
                  <th className="px-2.5 py-2 border-r border-white/10 text-right w-16">Qty</th>
                  <th className="px-2.5 py-2 border-r border-white/10 text-right w-16">
                    <button
                      type="button"
                      onClick={() => handleSort('totalBoxes')}
                      className="inline-flex items-center gap-1 hover:text-blue-200 cursor-pointer uppercase"
                    >
                      <span>Boxes</span>
                      {renderSortIcon('totalBoxes')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 text-right w-20">
                    <button
                      type="button"
                      onClick={() => handleSort('totalKg')}
                      className="inline-flex items-center gap-1 hover:text-blue-200 cursor-pointer uppercase"
                    >
                      <span>KG</span>
                      {renderSortIcon('totalKg')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 text-right w-28">
                    <button
                      type="button"
                      onClick={() => handleSort('grandTotal')}
                      className="inline-flex items-center gap-1 hover:text-blue-200 cursor-pointer uppercase"
                    >
                      <span>Total</span>
                      {renderSortIcon('grandTotal')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 whitespace-nowrap w-28">
                    <button
                      type="button"
                      onClick={() => handleSort('status')}
                      className="inline-flex items-center gap-1 hover:text-blue-200 cursor-pointer uppercase"
                    >
                      <span>Status</span>
                      {renderSortIcon('status')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 text-center w-36 whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredInvoices.map((inv) => {
                  const firstItemDesc = inv.items[0]?.description || '';
                  const extraItemsCount = inv.items.length > 1 ? inv.items.length - 1 : 0;
                  return (
                    <tr key={inv.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="px-2.5 py-2 font-mono font-black text-[#0b1b3d] border-r border-slate-100 whitespace-nowrap">
                        #{inv.invoiceNo}
                      </td>
                      <td className="px-2.5 py-2 font-mono text-[11px] text-slate-700 border-r border-slate-100 whitespace-nowrap">
                        {inv.invoiceDate}
                      </td>
                      <td className="px-2.5 py-2 border-r border-slate-100">
                        <div className="font-bold text-[#0b1b3d] leading-tight">
                          {inv.customerCompany}
                        </div>
                        {inv.customerCountry && (
                          <div className="text-[11px] text-slate-500">{inv.customerCountry}</div>
                        )}
                      </td>
                      <td className="px-2.5 py-2 text-slate-700 border-r border-slate-100">
                        <div className="truncate max-w-[240px]" title={firstItemDesc}>
                          {firstItemDesc || '—'}
                        </div>
                        {extraItemsCount > 0 && (
                          <div className="text-[10px] font-mono text-slate-400">
                            +{extraItemsCount} more item{extraItemsCount === 1 ? '' : 's'}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono text-slate-700 border-r border-slate-100 whitespace-nowrap">
                        {inv.totalQty.toLocaleString('en-US', { maximumFractionDigits: 3 })}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono text-slate-700 border-r border-slate-100 whitespace-nowrap">
                        {inv.totalBoxes}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono text-slate-700 border-r border-slate-100 whitespace-nowrap">
                        {inv.totalKg.toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 3,
                        })}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono font-bold text-[#0b1b3d] border-r border-slate-100 whitespace-nowrap">
                        {inv.currency}{' '}
                        {inv.grandTotal.toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="px-2.5 py-2 border-r border-slate-100 whitespace-nowrap">
                        {renderStatusBadge(inv)}
                      </td>
                      <td className="px-2 py-1.5 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {onPrintInvoice && (
                            <button
                              type="button"
                              onClick={() => onPrintInvoice(inv.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 rounded-sm cursor-pointer"
                              title={`Print Invoice #${inv.invoiceNo}`}
                            >
                              <Printer className="w-3 h-3" />
                              <span>Print</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(inv)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#0b1b3d] bg-slate-50 border border-slate-200 hover:bg-blue-50 hover:border-blue-300 rounded-sm cursor-pointer"
                            title={`Edit Invoice #${inv.invoiceNo}`}
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>{isReadOnly ? 'View' : 'Edit'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New / Edit Sample Invoice Popup Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sample-invoice-modal-title"
          onClick={handleCloseModal}
        >
          <div
            className="bg-white border border-slate-300 rounded-sm shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-[#0b1b3d] text-white px-5 py-3 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-sm bg-white/10 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-blue-200" />
                </div>
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <h2
                    id="sample-invoice-modal-title"
                    className="text-xs font-black uppercase tracking-wider"
                  >
                    {editingId ? `Edit Sample Invoice #${form.invoiceNo}` : 'New Sample Invoice'}
                  </h2>
                  <span
                    className={`text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 border rounded-sm ${formStatusBadgeClass}`}
                  >
                    {liveStatus}
                    {liveDelay.isDelayed ? ` (+${liveDelay.delayDays}d)` : ''}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                disabled={isSaving}
                className="p-1 text-slate-300 hover:text-white rounded-sm cursor-pointer disabled:opacity-50"
                aria-label="Close invoice modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body (scrollable) */}
            <div className="p-5 space-y-4 overflow-y-auto flex-1 bg-slate-50/50">
              {formError && (
                <div className="bg-red-50 border border-red-200 text-red-800 rounded-sm px-3 py-2 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {!isLoading && customers.length === 0 && (
                <div className="bg-blue-50 border border-blue-200 rounded-sm px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-900">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-blue-700 shrink-0" />
                    <span>Add at least one customer first before saving an invoice.</span>
                  </div>
                  {onNavigateToCustomers && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsModalOpen(false);
                        onNavigateToCustomers();
                      }}
                      className="px-2.5 py-1 bg-[#0b1b3d] text-white text-[11px] font-bold uppercase rounded-sm cursor-pointer"
                    >
                      Go to Customers
                    </button>
                  )}
                </div>
              )}

              {/* Section 1: Invoice Information Strip (Clean 4-column) */}
              <div className="bg-white border border-slate-200 rounded-sm p-4">
                <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100">
                  <FileText className="w-3.5 h-3.5 text-[#0b1b3d]" />
                  <h3 className="text-[11px] font-bold font-mono uppercase tracking-wider text-[#0b1b3d]">
                    Invoice Information
                  </h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label
                      htmlFor="si-invoice-no"
                      className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1"
                    >
                      <span>Invoice No</span>
                      <span className="inline-flex items-center gap-0.5 text-[9px] font-mono font-bold text-slate-500 uppercase">
                        <Lock className="w-2.5 h-2.5" />
                        Auto
                      </span>
                    </label>
                    <div className="relative">
                      <input
                        id="si-invoice-no"
                        type="text"
                        readOnly
                        tabIndex={-1}
                        aria-readonly="true"
                        value={form.invoiceNo}
                        className="w-full pl-2.5 pr-7 py-2 text-xs font-mono font-bold border border-slate-300 rounded-sm bg-slate-100 text-[#0b1b3d] cursor-not-allowed select-all focus:outline-none"
                      />
                      <Lock
                        className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="si-invoice-date"
                      className="block text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1"
                    >
                      Invoice Date <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="si-invoice-date"
                      type="date"
                      disabled={isReadOnly}
                      value={form.invoiceDate}
                      onChange={(e) => handleFieldChange('invoiceDate', e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-sm bg-white focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="si-currency"
                      className="block text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1"
                    >
                      Currency
                    </label>
                    <select
                      id="si-currency"
                      disabled={isReadOnly}
                      value={form.currency}
                      onChange={(e) => handleFieldChange('currency', e.target.value)}
                      className="w-full px-2.5 py-2 text-xs font-bold font-mono border border-slate-300 rounded-sm bg-white focus:outline-none focus:ring-1 focus:ring-[#0b1b3d] cursor-pointer"
                    >
                      {SAMPLE_CURRENCIES.map((cur) => (
                        <option key={cur} value={cur}>
                          {cur}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1">
                      Status
                    </span>
                    <div
                      className={`w-full px-2.5 py-2 rounded-sm border text-xs font-mono font-bold flex items-center gap-1.5 ${formStatusBadgeClass}`}
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {liveStatus}
                        {liveDelay.isDelayed ? ` · ${liveDelay.delayDays}d` : ''}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: Customer / Consignee */}
              <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-[#0b1b3d]" />
                    <h3 className="text-[11px] font-bold font-mono uppercase tracking-wider text-[#0b1b3d]">
                      Customer / Consignee
                    </h3>
                  </div>
                  {onNavigateToCustomers && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsModalOpen(false);
                        onNavigateToCustomers();
                      }}
                      className="text-[11px] font-semibold text-[#0b1b3d] hover:underline cursor-pointer"
                    >
                      Manage Customers
                    </button>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="si-customer"
                    className="block text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1"
                  >
                    Select Customer <span className="text-red-600">*</span>
                  </label>
                  <SearchableCustomerSelect
                    id="si-customer"
                    customers={customers}
                    value={form.customerId}
                    onChange={handleSelectCustomer}
                    disabled={isReadOnly}
                    hasError={Boolean(fieldErrors.customerId)}
                  />
                  {fieldErrors.customerId && (
                    <p className="mt-1 text-[10px] text-red-600">{fieldErrors.customerId}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="si-cust-contact"
                      className="block text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1"
                    >
                      Attn / Contact Person
                    </label>
                    <input
                      id="si-cust-contact"
                      type="text"
                      maxLength={150}
                      disabled={isReadOnly}
                      value={form.customerContact}
                      onChange={(e) => handleFieldChange('customerContact', e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-sm bg-white focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="si-cust-country"
                      className="block text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1"
                    >
                      Destination Country
                    </label>
                    <input
                      id="si-cust-country"
                      type="text"
                      maxLength={100}
                      disabled={isReadOnly}
                      value={form.customerCountry}
                      onChange={(e) => handleFieldChange('customerCountry', e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-sm bg-white focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="si-cust-address"
                      className="block text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1"
                    >
                      Delivery Address
                    </label>
                    <textarea
                      id="si-cust-address"
                      rows={2}
                      maxLength={600}
                      disabled={isReadOnly}
                      value={form.customerAddress}
                      onChange={(e) => handleFieldChange('customerAddress', e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-sm bg-white focus:outline-none focus:ring-1 focus:ring-[#0b1b3d] resize-y"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="si-remarks"
                      className="block text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1"
                    >
                      Remarks / Special Instructions
                    </label>
                    <textarea
                      id="si-remarks"
                      rows={2}
                      maxLength={1000}
                      disabled={isReadOnly}
                      value={form.remarks}
                      onChange={(e) => handleFieldChange('remarks', e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-sm bg-white focus:outline-none focus:ring-1 focus:ring-[#0b1b3d] resize-y"
                    />
                  </div>
                </div>

                {selectedCustomer &&
                  (selectedCustomer.email || selectedCustomer.phone || selectedCustomer.mobile) && (
                    <div className="bg-slate-50 border border-slate-200 rounded-sm px-3 py-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-600">
                      {selectedCustomer.email && (
                        <span>
                          <strong className="text-slate-800">Email:</strong> {selectedCustomer.email}
                        </span>
                      )}
                      {selectedCustomer.phone && (
                        <span className="font-mono">
                          <strong className="font-sans text-slate-800">Phone:</strong>{' '}
                          {selectedCustomer.phone}
                        </span>
                      )}
                      {selectedCustomer.mobile && (
                        <span className="font-mono">
                          <strong className="font-sans text-slate-800">Mobile:</strong>{' '}
                          {selectedCustomer.mobile}
                        </span>
                      )}
                    </div>
                  )}
              </div>

              {/* Section 3: Sample Item Rows */}
              <div className="bg-white border border-slate-200 rounded-sm overflow-hidden">
                <div className="bg-slate-100 border-b border-slate-200 px-4 py-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] font-bold font-mono uppercase tracking-wider text-[#0b1b3d]">
                    <Package className="w-3.5 h-3.5 text-[#0b1b3d]" />
                    <span>Sample Item Rows ({form.items.length})</span>
                  </div>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={handleAddItem}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0b1b3d] hover:bg-[#162d59] text-white text-[11px] font-bold uppercase rounded-sm cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Row</span>
                    </button>
                  )}
                </div>

                {fieldErrors.items && (
                  <div className="bg-red-50 border-b border-red-200 px-4 py-1.5 text-xs text-red-700 flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fieldErrors.items}</span>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[820px]">
                    <thead>
                      <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 text-[10px] font-bold font-mono uppercase tracking-wider">
                        <th className="px-2 py-2 w-10 text-center border-r border-slate-200">#</th>
                        <th className="px-2 py-2 border-r border-slate-200 min-w-[240px]">Description</th>
                        <th className="px-2 py-2 w-20 text-right border-r border-slate-200">Qty</th>
                        <th className="px-2 py-2 w-20 border-r border-slate-200">Unit</th>
                        <th className="px-2 py-2 w-20 text-right border-r border-slate-200">Boxes</th>
                        <th className="px-2 py-2 w-20 text-right border-r border-slate-200">KG</th>
                        <th className="px-2 py-2 w-24 text-right border-r border-slate-200">
                          Unit Price ({form.currency})
                        </th>
                        <th className="px-2 py-2 w-28 text-right border-r border-slate-200">
                          Total ({form.currency})
                        </th>
                        {!isReadOnly && <th className="px-2 py-2 w-11 text-center">Del</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {form.items.map((item, idx) => {
                        const rowTotal = computeInvoiceItemTotal(item.qty, item.unitPrice);
                        return (
                          <tr key={item.id || idx} className="hover:bg-blue-50/30">
                            <td className="px-2 py-1.5 text-center font-mono text-[11px] text-slate-500 border-r border-slate-100">
                              {String(idx + 1).padStart(2, '0')}
                            </td>
                            <td className="px-2 py-1.5 border-r border-slate-100">
                              <input
                                type="text"
                                aria-label={`Item ${idx + 1} description`}
                                maxLength={400}
                                disabled={isReadOnly}
                                value={item.description}
                                onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-sm bg-white focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                              />
                            </td>
                            <td className="px-2 py-1.5 border-r border-slate-100">
                              <input
                                type="number"
                                aria-label={`Item ${idx + 1} qty`}
                                min={0}
                                step="any"
                                disabled={isReadOnly}
                                value={item.qty}
                                onChange={(e) => handleItemChange(idx, 'qty', e.target.value)}
                                className="w-full px-2 py-1.5 text-xs text-right font-mono border border-slate-300 rounded-sm bg-white focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                              />
                            </td>
                            <td className="px-2 py-1.5 border-r border-slate-100">
                              <input
                                type="text"
                                aria-label={`Item ${idx + 1} unit`}
                                list="si-unit-list"
                                maxLength={40}
                                disabled={isReadOnly}
                                value={item.unit}
                                onChange={(e) =>
                                  handleItemChange(idx, 'unit', e.target.value.toUpperCase())
                                }
                                className="w-full px-2 py-1.5 text-xs font-mono uppercase border border-slate-300 rounded-sm bg-white focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                              />
                            </td>
                            <td className="px-2 py-1.5 border-r border-slate-100">
                              <input
                                type="number"
                                aria-label={`Item ${idx + 1} boxes`}
                                min={0}
                                step={1}
                                disabled={isReadOnly}
                                value={item.boxes}
                                onChange={(e) => handleItemChange(idx, 'boxes', e.target.value)}
                                className="w-full px-2 py-1.5 text-xs text-right font-mono border border-slate-300 rounded-sm bg-white focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                              />
                            </td>
                            <td className="px-2 py-1.5 border-r border-slate-100">
                              <input
                                type="number"
                                aria-label={`Item ${idx + 1} kg`}
                                min={0}
                                step="0.01"
                                disabled={isReadOnly}
                                value={item.kg}
                                onChange={(e) => handleItemChange(idx, 'kg', e.target.value)}
                                className="w-full px-2 py-1.5 text-xs text-right font-mono border border-slate-300 rounded-sm bg-white focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                              />
                            </td>
                            <td className="px-2 py-1.5 border-r border-slate-100">
                              <input
                                type="number"
                                aria-label={`Item ${idx + 1} unit price`}
                                min={0}
                                step="0.01"
                                disabled={isReadOnly}
                                value={item.unitPrice}
                                onChange={(e) => handleItemChange(idx, 'unitPrice', e.target.value)}
                                className="w-full px-2 py-1.5 text-xs text-right font-mono border border-slate-300 rounded-sm bg-white focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                              />
                            </td>
                            <td className="px-2 py-1.5 text-right font-mono font-bold text-[#0b1b3d] border-r border-slate-100 whitespace-nowrap">
                              {rowTotal.toLocaleString('en-US', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </td>
                            {!isReadOnly && (
                              <td className="px-2 py-1.5 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItem(idx)}
                                  className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-sm cursor-pointer"
                                  title="Remove row"
                                  aria-label={`Remove item row ${idx + 1}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-50 border-t-2 border-[#0b1b3d] text-xs font-black text-[#0b1b3d]">
                        <td colSpan={2} className="px-2.5 py-2 text-right uppercase font-mono text-[11px]">
                          Totals
                        </td>
                        <td className="px-2 py-2 text-right font-mono">
                          {liveTotals.totalQty.toLocaleString('en-US', { maximumFractionDigits: 3 })}
                        </td>
                        <td className="px-2 py-2" />
                        <td className="px-2 py-2 text-right font-mono">{liveTotals.totalBoxes}</td>
                        <td className="px-2 py-2 text-right font-mono">
                          {liveTotals.totalKg.toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 3,
                          })}
                        </td>
                        <td className="px-2 py-2 text-right font-mono text-[10px] uppercase text-slate-600">
                          Grand Total
                        </td>
                        <td className="px-2 py-2 text-right font-mono text-sm text-[#0b1b3d] whitespace-nowrap">
                          {form.currency}{' '}
                          {liveTotals.grandTotal.toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        {!isReadOnly && <td />}
                      </tr>
                    </tfoot>
                  </table>
                </div>

                <datalist id="si-unit-list">
                  {SAMPLE_UNITS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Bottom Sticky Action Footer (Save & Print at bottom!) */}
            <div className="bg-white border-t border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-slate-600 flex items-center gap-3 flex-wrap">
                <span>
                  <strong className="text-[#0b1b3d] font-mono">{form.items.length}</strong> row
                  {form.items.length === 1 ? '' : 's'}
                </span>
                <span className="text-slate-300">|</span>
                <span>
                  Grand Total:{' '}
                  <strong className="text-[#0b1b3d] font-mono">
                    {form.currency}{' '}
                    {liveTotals.grandTotal.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </strong>
                </span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={isSaving}
                  className="px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-sm cursor-pointer disabled:opacity-60"
                >
                  {isReadOnly ? 'Close' : 'Cancel'}
                </button>

                {editingId && onPrintInvoice && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = editingId;
                      handleCloseModal();
                      onPrintInvoice(id);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#0b1b3d] text-[#0b1b3d] hover:bg-blue-50 rounded-sm cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Preview</span>
                  </button>
                )}

                {!isReadOnly && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSave(false)}
                      disabled={isSaving}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold uppercase tracking-wide bg-[#0b1b3d] hover:bg-[#162d59] text-white rounded-sm cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSaving ? 'Saving...' : editingId ? 'Update' : 'Save Invoice'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSave(true)}
                      disabled={isSaving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wide bg-emerald-700 hover:bg-emerald-800 text-white rounded-sm cursor-pointer disabled:opacity-60"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{isSaving ? 'Saving...' : 'Save & Print'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
