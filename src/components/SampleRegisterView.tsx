import React, { useState, useEffect, useMemo, useCallback } from 'react';
import * as XLSX from 'xlsx';
import {
  ClipboardList,
  Search,
  RefreshCw,
  FileSpreadsheet,
  Printer,
  Edit3,
  Trash2,
  Plus,
  RotateCcw,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  AlertTriangle,
  CheckCircle2,
  X,
  Database,
  Lock,
  Clock,
  DollarSign,
  Package,
  Truck,
  Save,
} from 'lucide-react';
import {
  SAMPLE_COURIERS,
  type SampleCustomer,
  type SampleInvoice,
  type SampleInvoiceSortKey,
} from '../types/sampleDelivery';
import { loadSampleCustomersLocal } from '../utils/sampleCustomers';
import {
  computeInvoiceDelayInfo,
  computeInvoiceStatus,
  filterAndSortSampleInvoices,
  getEffectiveInvoiceStatus,
  getUniqueSampleCouriers,
  loadSampleInvoicesLocal,
  saveSampleInvoicesLocal,
} from '../utils/sampleInvoices';
import {
  deleteSampleInvoiceApi,
  fetchSampleCustomersApi,
  fetchSampleInvoicesApi,
  updateSampleInvoiceDispatchApi,
  type SampleInvoiceDispatchInput,
} from '../utils/sampleDeliveryApi';

interface SampleRegisterViewProps {
  isReadOnly?: boolean;
  onCreateInvoice?: () => void;
  onEditInvoice?: (invoiceId: string) => void;
  onPrintInvoice?: (invoiceId: string) => void;
}

type StorageMode = 'loading' | 'sql' | 'schema_missing' | 'local';

export const SampleRegisterView: React.FC<SampleRegisterViewProps> = ({
  isReadOnly = false,
  onCreateInvoice,
  onEditInvoice,
  onPrintInvoice,
}) => {
  const [invoices, setInvoices] = useState<SampleInvoice[]>([]);
  const [customers, setCustomers] = useState<SampleCustomer[]>([]);
  const [storageMode, setStorageMode] = useState<StorageMode>('loading');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [bannerNotice, setBannerNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [customerFilter, setCustomerFilter] = useState<string>('all');
  const [courierFilter, setCourierFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortKey, setSortKey] = useState<SampleInvoiceSortKey>('invoiceDate');
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  // Inline delete confirm
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Dispatch update modal state (Courier, AWB, Expected & Actual Delivery Date)
  const [dispatchInvoice, setDispatchInvoice] = useState<SampleInvoice | null>(null);
  const [dispatchForm, setDispatchForm] = useState<SampleInvoiceDispatchInput>({
    courierName: '',
    awbNumber: '',
    expectedDeliveryDate: '',
    actualDeliveryDate: '',
  });
  const [dispatchError, setDispatchError] = useState<string>('');
  const [isSavingDispatch, setIsSavingDispatch] = useState<boolean>(false);

  const loadData = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true);
    else setIsLoading(true);
    setBannerNotice(null);

    const [invRes, custRes] = await Promise.all([
      fetchSampleInvoicesApi(),
      fetchSampleCustomersApi(),
    ]);

    if (invRes.ok && invRes.sqlConnected && invRes.schemaReady) {
      setInvoices(invRes.invoices);
      setCustomers(custRes.ok ? custRes.customers : []);
      setStorageMode('sql');
      setStatusMessage('');
    } else if (invRes.ok && invRes.sqlConnected && !invRes.schemaReady) {
      setInvoices(loadSampleInvoicesLocal());
      setCustomers(loadSampleCustomersLocal());
      setStorageMode('schema_missing');
      setStatusMessage(
        invRes.message ||
          'SQL Server is connected, but Sample Delivery tables are not created yet. Run server/sql/sample_delivery_schema.sql in SSMS.'
      );
    } else {
      setInvoices(loadSampleInvoicesLocal());
      setCustomers(loadSampleCustomersLocal());
      setStorageMode('local');
      setStatusMessage(
        'SQL Server is not connected in this environment. Displaying Local Preview Storage records.'
      );
    }

    setIsLoading(false);
    setIsRefreshing(false);
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const couriers = useMemo(() => getUniqueSampleCouriers(invoices), [invoices]);

  const customerOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of customers) map.set(c.id, c.company);
    for (const inv of invoices) {
      if (inv.customerId && !map.has(inv.customerId)) {
        map.set(inv.customerId, inv.customerCompany);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [customers, invoices]);

  const filteredInvoices = useMemo(
    () =>
      filterAndSortSampleInvoices(invoices, {
        searchQuery,
        dateFrom,
        dateTo,
        customerId: customerFilter,
        courierName: courierFilter,
        status: statusFilter,
        sortKey,
        sortAsc,
      }),
    [invoices, searchQuery, dateFrom, dateTo, customerFilter, courierFilter, statusFilter, sortKey, sortAsc]
  );

  const kpis = useMemo(() => {
    let delivered = 0;
    let delayed = 0;
    let open = 0;
    let totalUsd = 0;
    let totalKg = 0;
    for (const inv of filteredInvoices) {
      const st = getEffectiveInvoiceStatus(inv);
      const delay = computeInvoiceDelayInfo(inv.expectedDeliveryDate, inv.actualDeliveryDate);
      if (st === 'Delivered') delivered++;
      else open++;
      if (delay.isDelayed) delayed++;
      totalUsd += inv.grandTotal;
      totalKg += inv.totalKg;
    }
    return {
      total: filteredInvoices.length,
      delivered,
      delayed,
      open,
      totalUsd,
      totalKg,
    };
  }, [filteredInvoices]);

  const handleSort = (key: SampleInvoiceSortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(key !== 'invoiceDate');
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

  const handleResetFilters = () => {
    setSearchQuery('');
    setDateFrom('');
    setDateTo('');
    setCustomerFilter('all');
    setCourierFilter('all');
    setStatusFilter('all');
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    dateFrom !== '' ||
    dateTo !== '' ||
    customerFilter !== 'all' ||
    courierFilter !== 'all' ||
    statusFilter !== 'all';

  const handleConfirmDelete = async (inv: SampleInvoice) => {
    if (isReadOnly || deletingId) return;
    setDeletingId(inv.id);
    setBannerNotice(null);

    try {
      if (storageMode === 'sql') {
        const res = await deleteSampleInvoiceApi(inv.id);
        if (!res.ok) {
          setBannerNotice({ type: 'error', text: res.error });
          setConfirmDeleteId(null);
          return;
        }
        setInvoices((prev) => prev.filter((i) => i.id !== inv.id));
        setBannerNotice({ type: 'success', text: `Deleted Sample Invoice #${inv.invoiceNo} from SQL Server.` });
      } else {
        const next = invoices.filter((i) => i.id !== inv.id);
        setInvoices(next);
        saveSampleInvoicesLocal(next);
        setBannerNotice({
          type: 'success',
          text: `Deleted Sample Invoice #${inv.invoiceNo} from Local Preview Storage.`,
        });
      }
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  useEffect(() => {
    if (!dispatchInvoice) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSavingDispatch) {
        setDispatchInvoice(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatchInvoice, isSavingDispatch]);

  const handleOpenDispatchModal = (inv: SampleInvoice) => {
    if (isReadOnly) return;
    setDispatchInvoice(inv);
    setDispatchForm({
      courierName: inv.courierName || '',
      awbNumber: inv.awbNumber || '',
      expectedDeliveryDate: inv.expectedDeliveryDate || '',
      actualDeliveryDate: inv.actualDeliveryDate || '',
    });
    setDispatchError('');
  };

  const handleCloseDispatchModal = () => {
    if (isSavingDispatch) return;
    setDispatchInvoice(null);
    setDispatchError('');
  };

  const handleSaveDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchInvoice || isReadOnly || isSavingDispatch) return;

    const payload: SampleInvoiceDispatchInput = {
      courierName: dispatchForm.courierName.trim(),
      awbNumber: dispatchForm.awbNumber.trim(),
      expectedDeliveryDate: dispatchForm.expectedDeliveryDate.trim(),
      actualDeliveryDate: dispatchForm.actualDeliveryDate.trim(),
    };

    setIsSavingDispatch(true);
    setDispatchError('');
    setBannerNotice(null);

    try {
      if (storageMode === 'sql') {
        const res = await updateSampleInvoiceDispatchApi(dispatchInvoice.id, payload);
        if (!res.ok) {
          setDispatchError(res.error);
          return;
        }
        setInvoices((prev) =>
          prev.map((inv) => (inv.id === dispatchInvoice.id ? res.invoice : inv))
        );
        setBannerNotice({
          type: 'success',
          text: `Updated dispatch & delivery info for Invoice #${res.invoice.invoiceNo} in SQL Server.`,
        });
      } else {
        const nextStatus = computeInvoiceStatus(payload);
        const nowIso = new Date().toISOString();
        const nextList = invoices.map((inv) =>
          inv.id === dispatchInvoice.id
            ? { ...inv, ...payload, status: nextStatus, updatedAt: nowIso }
            : inv
        );
        setInvoices(nextList);
        saveSampleInvoicesLocal(nextList);
        setBannerNotice({
          type: 'success',
          text: `Updated dispatch & delivery info for Invoice #${dispatchInvoice.invoiceNo} in Local Preview Storage.`,
        });
      }
      setDispatchInvoice(null);
    } finally {
      setIsSavingDispatch(false);
    }
  };

  const previewDispatchStatus = useMemo(
    () => computeInvoiceStatus(dispatchForm),
    [dispatchForm]
  );
  const previewDispatchDelay = useMemo(
    () =>
      computeInvoiceDelayInfo(
        dispatchForm.expectedDeliveryDate,
        dispatchForm.actualDeliveryDate
      ),
    [dispatchForm.expectedDeliveryDate, dispatchForm.actualDeliveryDate]
  );

  const handleExportExcel = () => {
    if (filteredInvoices.length === 0) return;

    const rows = filteredInvoices.map((inv, idx) => {
      const status = getEffectiveInvoiceStatus(inv);
      const delay = computeInvoiceDelayInfo(inv.expectedDeliveryDate, inv.actualDeliveryDate);
      return {
        SL: idx + 1,
        'Invoice No': inv.invoiceNo,
        Date: inv.invoiceDate,
        Customer: inv.customerCompany,
        Contact: inv.customerContact,
        Country: inv.customerCountry,
        Courier: inv.courierName,
        'AWB Number': inv.awbNumber,
        'Expected Delivery': inv.expectedDeliveryDate,
        'Actual Delivery': inv.actualDeliveryDate,
        Status: status,
        'Delayed?': delay.isDelayed ? 'YES' : 'NO',
        'Delay Days': delay.delayDays,
        'Total Qty': inv.totalQty,
        Boxes: inv.totalBoxes,
        'Weight (KG)': inv.totalKg,
        Currency: inv.currency,
        'Grand Total': inv.grandTotal,
        Items: inv.items.map((i) => `${i.description} (${i.qty} ${i.unit})`).join('; '),
        Remarks: inv.remarks,
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    worksheet['!cols'] = [
      { wch: 5 },
      { wch: 12 },
      { wch: 12 },
      { wch: 24 },
      { wch: 20 },
      { wch: 14 },
      { wch: 14 },
      { wch: 16 },
      { wch: 15 },
      { wch: 15 },
      { wch: 12 },
      { wch: 9 },
      { wch: 10 },
      { wch: 10 },
      { wch: 8 },
      { wch: 11 },
      { wch: 9 },
      { wch: 13 },
      { wch: 36 },
      { wch: 24 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Sample Register');
    const today = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `Sample_Invoice_Register_${today}.xlsx`);
  };

  return (
    <div className="space-y-2">
      {/* Page Header */}
      <div className="bg-white border border-slate-200 rounded-sm px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-sm bg-[#0b1b3d] text-white flex items-center justify-center shrink-0">
            <ClipboardList className="w-4 h-4 text-blue-200" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-sm font-black uppercase tracking-wide text-[#0b1b3d]">
                Sample Delivery — Register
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
        </div>

        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-sm cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredInvoices.length === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-sm cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>Export Excel</span>
          </button>

          {!isReadOnly && onCreateInvoice && (
            <button
              type="button"
              onClick={onCreateInvoice}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wide bg-[#0b1b3d] hover:bg-[#162d59] text-white rounded-sm cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Invoice</span>
            </button>
          )}
        </div>
      </div>

      {storageMode === 'schema_missing' && (
        <div className="bg-amber-50 border border-amber-300 rounded-sm px-3 py-2 flex items-start gap-2 text-xs text-amber-900">
          <Database className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>{statusMessage}</div>
        </div>
      )}

      {bannerNotice && (
        <div
          className={`border rounded-sm px-3 py-1.5 flex items-center justify-between gap-2 text-xs ${
            bannerNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {bannerNotice.type === 'success' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{bannerNotice.text}</span>
          </div>
          <button type="button" onClick={() => setBannerNotice(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
        <div className="bg-white border border-slate-200 rounded-sm px-3 py-2 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold font-mono uppercase text-slate-500">Invoices</div>
            <div className="text-lg font-black text-[#0b1b3d] leading-tight mt-0.5">{kpis.total}</div>
          </div>
          <ClipboardList className="w-5 h-5 text-blue-700 opacity-75" />
        </div>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'Delayed' ? 'all' : 'Delayed')}
          className={`text-left bg-white border rounded-sm px-3 py-2 flex items-center justify-between cursor-pointer transition-colors ${
            statusFilter === 'Delayed'
              ? 'border-red-400 bg-red-50/60'
              : kpis.delayed > 0
              ? 'border-red-200 hover:bg-red-50/40'
              : 'border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div>
            <div className="text-[10px] font-bold font-mono uppercase text-red-700">Delayed</div>
            <div className="text-lg font-black text-red-700 leading-tight mt-0.5">{kpis.delayed}</div>
          </div>
          <AlertTriangle className="w-5 h-5 text-red-600 opacity-80" />
        </button>

        <div className="bg-white border border-slate-200 rounded-sm px-3 py-2 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold font-mono uppercase text-slate-500">Delivered</div>
            <div className="text-lg font-black text-emerald-700 leading-tight mt-0.5">{kpis.delivered}</div>
          </div>
          <CheckCircle2 className="w-5 h-5 text-emerald-600 opacity-80" />
        </div>

        <div className="bg-white border border-slate-200 rounded-sm px-3 py-2 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold font-mono uppercase text-slate-500">Total KG</div>
            <div className="text-lg font-black text-[#0b1b3d] leading-tight mt-0.5">
              {kpis.totalKg.toLocaleString('en-US', { maximumFractionDigits: 2 })}
            </div>
          </div>
          <Package className="w-5 h-5 text-indigo-700 opacity-75" />
        </div>

        <div className="bg-white border border-slate-200 rounded-sm px-3 py-2 flex items-center justify-between col-span-2 lg:col-span-1">
          <div>
            <div className="text-[10px] font-bold font-mono uppercase text-slate-500">Total Value</div>
            <div className="text-lg font-black text-[#0b1b3d] leading-tight mt-0.5">
              {kpis.totalUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <DollarSign className="w-5 h-5 text-amber-700 opacity-75" />
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-sm px-3 py-2 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search invoice #, customer, courier, AWB, item..."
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

        <div className="flex items-center gap-1">
          <label htmlFor="sr-date-from" className="text-[10px] font-bold font-mono uppercase text-slate-500">
            From:
          </label>
          <input
            id="sr-date-from"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-300 rounded-sm px-2 py-1.5"
          />
        </div>

        <div className="flex items-center gap-1">
          <label htmlFor="sr-date-to" className="text-[10px] font-bold font-mono uppercase text-slate-500">
            To:
          </label>
          <input
            id="sr-date-to"
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-300 rounded-sm px-2 py-1.5"
          />
        </div>

        <select
          aria-label="Filter by customer"
          value={customerFilter}
          onChange={(e) => setCustomerFilter(e.target.value)}
          className="text-xs bg-slate-50 border border-slate-300 rounded-sm px-2 py-1.5 cursor-pointer max-w-[180px]"
        >
          <option value="all">All Customers</option>
          {customerOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by courier"
          value={courierFilter}
          onChange={(e) => setCourierFilter(e.target.value)}
          className="text-xs bg-slate-50 border border-slate-300 rounded-sm px-2 py-1.5 cursor-pointer"
        >
          <option value="all">All Couriers</option>
          {couriers.map((courier) => (
            <option key={courier} value={courier}>
              {courier}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="text-xs bg-slate-50 border border-slate-300 rounded-sm px-2 py-1.5 cursor-pointer"
        >
          <option value="all">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="In Transit">In Transit</option>
          <option value="Delivered">Delivered</option>
          <option value="Delayed">Delayed Only</option>
        </select>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-slate-600 hover:text-[#0b1b3d] hover:bg-slate-100 rounded-sm cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Register Table */}
      <div className="bg-white border border-slate-200 rounded-sm overflow-hidden">
        {isLoading ? (
          <div className="p-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-[#0b1b3d]" />
            <span>Loading sample invoice register...</span>
          </div>
        ) : invoices.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-sm bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto">
              <ClipboardList className="w-6 h-6 text-slate-400" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-[#0b1b3d]">No sample invoices recorded yet</h2>
              <p className="text-xs text-slate-500">
                Create your first Sample Invoice (auto-starts at #66) to track dispatches and delays here.
              </p>
            </div>
            {!isReadOnly && onCreateInvoice && (
              <button
                type="button"
                onClick={onCreateInvoice}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0b1b3d] text-white text-xs font-bold uppercase rounded-sm cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Invoice</span>
              </button>
            )}
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-xs font-semibold text-slate-700">No invoices match the current filters.</p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-sm hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Filters</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1160px]">
              <thead>
                <tr className="bg-[#0b1b3d] text-white text-[10px] font-bold font-mono uppercase tracking-wider">
                  <th className="px-2.5 py-2 border-r border-white/10 whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('invoiceNo')} className="inline-flex items-center gap-1 cursor-pointer uppercase">
                      <span>Inv #</span>
                      {renderSortIcon('invoiceNo')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('invoiceDate')} className="inline-flex items-center gap-1 cursor-pointer uppercase">
                      <span>Date</span>
                      {renderSortIcon('invoiceDate')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 min-w-[160px]">
                    <button type="button" onClick={() => handleSort('customerCompany')} className="inline-flex items-center gap-1 cursor-pointer uppercase">
                      <span>Customer</span>
                      {renderSortIcon('customerCompany')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('courierName')} className="inline-flex items-center gap-1 cursor-pointer uppercase">
                      <span>Courier</span>
                      {renderSortIcon('courierName')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 whitespace-nowrap">AWB</th>
                  <th className="px-2.5 py-2 border-r border-white/10 whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('expectedDeliveryDate')} className="inline-flex items-center gap-1 cursor-pointer uppercase">
                      <span>Expected</span>
                      {renderSortIcon('expectedDeliveryDate')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('actualDeliveryDate')} className="inline-flex items-center gap-1 cursor-pointer uppercase">
                      <span>Actual</span>
                      {renderSortIcon('actualDeliveryDate')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 text-right whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('totalBoxes')} className="inline-flex items-center gap-1 cursor-pointer uppercase">
                      <span>Boxes</span>
                      {renderSortIcon('totalBoxes')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 text-right whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('totalKg')} className="inline-flex items-center gap-1 cursor-pointer uppercase">
                      <span>KG</span>
                      {renderSortIcon('totalKg')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 text-right whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('grandTotal')} className="inline-flex items-center gap-1 cursor-pointer uppercase">
                      <span>Total</span>
                      {renderSortIcon('grandTotal')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 whitespace-nowrap">
                    <button type="button" onClick={() => handleSort('status')} className="inline-flex items-center gap-1 cursor-pointer uppercase">
                      <span>Status</span>
                      {renderSortIcon('status')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 text-center whitespace-nowrap w-48">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredInvoices.map((inv) => {
                  const status = getEffectiveInvoiceStatus(inv);
                  const delay = computeInvoiceDelayInfo(inv.expectedDeliveryDate, inv.actualDeliveryDate);
                  const isDelayedRow = delay.isDelayed;

                  return (
                    <tr
                      key={inv.id}
                      className={`transition-colors ${
                        isDelayedRow
                          ? 'bg-red-50/70 hover:bg-red-100/60 border-l-4 border-l-red-600'
                          : 'hover:bg-blue-50/40'
                      }`}
                    >
                      <td className="px-2.5 py-2 font-mono font-black text-[#0b1b3d] border-r border-slate-100 whitespace-nowrap">
                        #{inv.invoiceNo}
                      </td>
                      <td className="px-2.5 py-2 font-mono text-[11px] text-slate-700 border-r border-slate-100 whitespace-nowrap">
                        {inv.invoiceDate}
                      </td>
                      <td className="px-2.5 py-2 border-r border-slate-100">
                        <div className="font-bold text-[#0b1b3d]">{inv.customerCompany}</div>
                        {inv.customerCountry && (
                          <div className="text-[10px] text-slate-500">{inv.customerCountry}</div>
                        )}
                      </td>
                      <td
                        onClick={() => !isReadOnly && handleOpenDispatchModal(inv)}
                        className={`px-2.5 py-2 text-slate-700 border-r border-slate-100 whitespace-nowrap ${
                          !isReadOnly ? 'cursor-pointer hover:bg-blue-100/50' : ''
                        }`}
                        title={!isReadOnly ? 'Click to update courier / AWB / delivery dates' : undefined}
                      >
                        {inv.courierName || <span className="text-slate-400 italic text-[11px]">Add</span>}
                      </td>
                      <td
                        onClick={() => !isReadOnly && handleOpenDispatchModal(inv)}
                        className={`px-2.5 py-2 font-mono text-[11px] text-slate-700 border-r border-slate-100 whitespace-nowrap ${
                          !isReadOnly ? 'cursor-pointer hover:bg-blue-100/50' : ''
                        }`}
                        title={!isReadOnly ? 'Click to update courier / AWB / delivery dates' : undefined}
                      >
                        {inv.awbNumber || <span className="text-slate-300">—</span>}
                      </td>
                      <td
                        onClick={() => !isReadOnly && handleOpenDispatchModal(inv)}
                        className={`px-2.5 py-2 font-mono text-[11px] text-slate-700 border-r border-slate-100 whitespace-nowrap ${
                          !isReadOnly ? 'cursor-pointer hover:bg-blue-100/50' : ''
                        }`}
                        title={!isReadOnly ? 'Click to update courier / AWB / delivery dates' : undefined}
                      >
                        {inv.expectedDeliveryDate || <span className="text-slate-300">—</span>}
                      </td>
                      <td
                        onClick={() => !isReadOnly && handleOpenDispatchModal(inv)}
                        className={`px-2.5 py-2 font-mono text-[11px] text-slate-700 border-r border-slate-100 whitespace-nowrap ${
                          !isReadOnly ? 'cursor-pointer hover:bg-blue-100/50' : ''
                        }`}
                        title={!isReadOnly ? 'Click to update courier / AWB / delivery dates' : undefined}
                      >
                        {inv.actualDeliveryDate || <span className="text-slate-300">—</span>}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono text-slate-700 border-r border-slate-100">
                        {inv.totalBoxes}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono text-slate-700 border-r border-slate-100">
                        {inv.totalKg.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono font-bold text-[#0b1b3d] border-r border-slate-100 whitespace-nowrap">
                        {inv.currency}{' '}
                        {inv.grandTotal.toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="px-2.5 py-2 border-r border-slate-100 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1 flex-wrap">
                          <span
                            className={`text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 border rounded-sm ${
                              status === 'Delivered'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : status === 'Delayed'
                                ? 'bg-red-100 text-red-800 border-red-300'
                                : status === 'In Transit'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {status}
                          </span>
                          {isDelayedRow && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-mono font-bold px-1.5 py-0.5 bg-red-600 text-white rounded-sm">
                              <Clock className="w-2.5 h-2.5" />
                              +{delay.delayDays}d
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-1.5 text-center whitespace-nowrap">
                        {confirmDeleteId === inv.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleConfirmDelete(inv)}
                              disabled={deletingId === inv.id}
                              className="px-2 py-1 text-[10px] font-bold uppercase bg-red-600 text-white rounded-sm cursor-pointer disabled:opacity-60"
                            >
                              {deletingId === inv.id ? '...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-1.5 py-1 text-[10px] font-semibold bg-white border border-slate-300 text-slate-700 rounded-sm cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() => handleOpenDispatchModal(inv)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-[#0b1b3d] hover:bg-[#162d59] rounded-sm cursor-pointer"
                                title={`Update courier, AWB & delivery dates for Invoice #${inv.invoiceNo}`}
                              >
                                <Truck className="w-3 h-3" />
                                <span>Dispatch</span>
                              </button>
                            )}
                            {onPrintInvoice && (
                              <button
                                type="button"
                                onClick={() => onPrintInvoice(inv.id)}
                                className="p-1 text-[#0b1b3d] bg-white border border-slate-200 hover:bg-blue-50 hover:border-blue-300 rounded-sm cursor-pointer"
                                title={`Print Invoice #${inv.invoiceNo}`}
                                aria-label={`Print Invoice ${inv.invoiceNo}`}
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {!isReadOnly && onEditInvoice && (
                              <button
                                type="button"
                                onClick={() => onEditInvoice(inv.id)}
                                className="p-1 text-slate-600 hover:text-[#0b1b3d] hover:bg-blue-50 border border-slate-200 rounded-sm cursor-pointer"
                                title={`Edit Invoice #${inv.invoiceNo}`}
                                aria-label={`Edit Invoice ${inv.invoiceNo}`}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(inv.id)}
                                className="p-1 text-slate-500 hover:text-red-700 hover:bg-red-50 border border-transparent hover:border-red-200 rounded-sm cursor-pointer"
                                title={`Delete Invoice #${inv.invoiceNo}`}
                                aria-label={`Delete Invoice ${inv.invoiceNo}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Update Dispatch & Delivery Modal */}
      {dispatchInvoice && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sr-dispatch-modal-title"
          onClick={handleCloseDispatchModal}
        >
          <div
            className="bg-white border border-slate-300 rounded-sm shadow-xl w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0b1b3d] text-white px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-blue-300" />
                <div>
                  <h2
                    id="sr-dispatch-modal-title"
                    className="text-xs font-black uppercase tracking-wider"
                  >
                    Update Dispatch — Invoice #{dispatchInvoice.invoiceNo}
                  </h2>
                  <p className="text-[10px] text-blue-200">
                    {dispatchInvoice.customerCompany}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseDispatchModal}
                disabled={isSavingDispatch}
                className="p-1 text-slate-300 hover:text-white rounded-sm cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDispatch} className="p-4 space-y-3">
              {dispatchError && (
                <div className="bg-red-50 border border-red-200 text-red-800 rounded-sm px-3 py-2 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{dispatchError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sr-dispatch-courier" className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                    Courier Name
                  </label>
                  <input
                    id="sr-dispatch-courier"
                    type="text"
                    list="sr-courier-options"
                    maxLength={150}
                    value={dispatchForm.courierName}
                    onChange={(e) =>
                      setDispatchForm((prev) => ({ ...prev, courierName: e.target.value }))
                    }
                    placeholder="e.g., DHL, FedEx"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                  />
                  <datalist id="sr-courier-options">
                    {SAMPLE_COURIERS.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label htmlFor="sr-dispatch-awb" className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                    AWB / Tracking No
                  </label>
                  <input
                    id="sr-dispatch-awb"
                    type="text"
                    maxLength={100}
                    value={dispatchForm.awbNumber}
                    onChange={(e) =>
                      setDispatchForm((prev) => ({ ...prev, awbNumber: e.target.value }))
                    }
                    placeholder="e.g., 1234567890"
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                  />
                </div>

                <div>
                  <label htmlFor="sr-dispatch-expected" className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                    Expected Delivery Date
                  </label>
                  <input
                    id="sr-dispatch-expected"
                    type="date"
                    value={dispatchForm.expectedDeliveryDate}
                    onChange={(e) =>
                      setDispatchForm((prev) => ({ ...prev, expectedDeliveryDate: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                  />
                </div>

                <div>
                  <label htmlFor="sr-dispatch-actual" className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                    Actual Delivery Date
                  </label>
                  <input
                    id="sr-dispatch-actual"
                    type="date"
                    value={dispatchForm.actualDeliveryDate}
                    onChange={(e) =>
                      setDispatchForm((prev) => ({ ...prev, actualDeliveryDate: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                  />
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-sm px-3 py-2 flex items-center justify-between text-xs">
                <span className="text-slate-600 font-semibold">Auto Status Preview:</span>
                <span
                  className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 border rounded-sm ${
                    previewDispatchStatus === 'Delivered'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : previewDispatchStatus === 'Delayed'
                      ? 'bg-red-100 text-red-800 border-red-300'
                      : previewDispatchStatus === 'In Transit'
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {previewDispatchStatus}
                  {previewDispatchDelay.isDelayed ? ` (+${previewDispatchDelay.delayDays}d)` : ''}
                </span>
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleCloseDispatchModal}
                  disabled={isSavingDispatch}
                  className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-sm cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingDispatch}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold uppercase tracking-wide bg-[#0b1b3d] hover:bg-[#162d59] text-white rounded-sm cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSavingDispatch ? 'Saving...' : 'Save Dispatch'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
