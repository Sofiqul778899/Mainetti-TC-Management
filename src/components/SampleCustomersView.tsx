import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  Users,
  Plus,
  Search,
  RefreshCw,
  FileSpreadsheet,
  Edit3,
  Trash2,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Globe2,
  Mail,
  Smartphone,
  Database,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  Lock,
  Building2,
  Upload,
  Download,
} from 'lucide-react';
import type {
  SampleCustomer,
  SampleCustomerInput,
  SampleCustomerSortKey,
} from '../types/sampleDelivery';
import type { AuthUser } from '../utils/sqlApiClient';
import {
  applySampleCustomerImportLocal,
  filterAndSortSampleCustomers,
  getUniqueSampleCountries,
  hasDuplicateCompanyName,
  loadSampleCustomersLocal,
  parseSampleCustomerImportRows,
  saveSampleCustomersLocal,
  validateSampleCustomerInput,
  type ParsedSampleCustomerImportSummary,
  type SampleCustomerImportDuplicateMode,
} from '../utils/sampleCustomers';
import {
  createSampleCustomerApi,
  deleteSampleCustomerApi,
  fetchSampleCustomersApi,
  importSampleCustomersApi,
  updateSampleCustomerApi,
} from '../utils/sampleDeliveryApi';

interface SampleCustomersViewProps {
  isReadOnly?: boolean;
  authUser?: AuthUser | null;
}

type StorageMode = 'loading' | 'sql' | 'schema_missing' | 'local';

const EMPTY_FORM: SampleCustomerInput = {
  company: '',
  contactPerson: '',
  designation: '',
  address: '',
  country: '',
  email: '',
  phone: '',
  mobile: '',
};

const COMMON_COUNTRIES = [
  'Bangladesh',
  'United Kingdom',
  'United States',
  'Germany',
  'China',
  'Hong Kong',
  'India',
  'Italy',
  'Spain',
  'France',
  'Netherlands',
  'Turkey',
  'Vietnam',
  'Pakistan',
  'Sri Lanka',
  'Cambodia',
  'Indonesia',
];

function generateLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `sc_${crypto.randomUUID()}`;
  }
  return `sc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export const SampleCustomersView: React.FC<SampleCustomersViewProps> = ({
  isReadOnly = false,
  authUser,
}) => {
  const [customers, setCustomers] = useState<SampleCustomer[]>([]);
  const [storageMode, setStorageMode] = useState<StorageMode>('loading');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [bannerNotice, setBannerNotice] = useState<{
    type: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [countryFilter, setCountryFilter] = useState<string>('all');
  const [sortKey, setSortKey] = useState<SampleCustomerSortKey>('company');
  const [sortAsc, setSortAsc] = useState<boolean>(true);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingCustomer, setEditingCustomer] = useState<SampleCustomer | null>(null);
  const [formValues, setFormValues] = useState<SampleCustomerInput>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof SampleCustomerInput, string>>
  >({});
  const [formError, setFormError] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const companyInputRef = useRef<HTMLInputElement | null>(null);

  // Inline delete confirm state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Import Excel / CSV modal state
  const [isImportOpen, setIsImportOpen] = useState<boolean>(false);
  const [importFileName, setImportFileName] = useState<string>('');
  const [importSummary, setImportSummary] = useState<ParsedSampleCustomerImportSummary | null>(null);
  const [importMode, setImportMode] = useState<SampleCustomerImportDuplicateMode>('skip');
  const [importError, setImportError] = useState<string>('');
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const importFileInputRef = useRef<HTMLInputElement | null>(null);

  const loadCustomers = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setBannerNotice(null);

    const res = await fetchSampleCustomersApi();
    if (res.ok && res.sqlConnected && res.schemaReady) {
      setCustomers(res.customers);
      setStorageMode('sql');
      setStatusMessage('');
    } else if (res.ok && res.sqlConnected && !res.schemaReady) {
      setCustomers(loadSampleCustomersLocal());
      setStorageMode('schema_missing');
      setStatusMessage(
        res.message ||
          'SQL Server is connected, but dbo.Sample_Customers has not been created yet. Run server/sql/sample_delivery_schema.sql in SSMS.'
      );
    } else if (res.ok && !res.sqlConnected) {
      setCustomers(loadSampleCustomersLocal());
      setStorageMode('local');
      setStatusMessage(
        'SQL Server is not connected in this environment. Changes are stored in browser Local Preview Storage until you connect SQL Server and run the SQL script.'
      );
    } else {
      setCustomers(loadSampleCustomersLocal());
      setStorageMode('local');
      setBannerNotice({
        type: 'error',
        text: res.error || 'Could not reach Sample Customers API. Showing local records.',
      });
    }

    setIsLoading(false);
    setIsRefreshing(false);
  }, []);

  useEffect(() => {
    loadCustomers(false);
  }, [loadCustomers]);

  useEffect(() => {
    if (!isModalOpen && !isImportOpen) return;
    const timer = isModalOpen ? setTimeout(() => companyInputRef.current?.focus(), 40) : null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isModalOpen && !isSaving) setIsModalOpen(false);
        if (isImportOpen && !isImporting) setIsImportOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isModalOpen, isSaving, isImportOpen, isImporting]);

  const countries = useMemo(() => getUniqueSampleCountries(customers), [customers]);

  const countrySuggestions = useMemo(() => {
    const merged = new Set<string>([...countries, ...COMMON_COUNTRIES]);
    return Array.from(merged).sort((a, b) => a.localeCompare(b));
  }, [countries]);

  const filteredCustomers = useMemo(
    () =>
      filterAndSortSampleCustomers(customers, {
        searchQuery,
        country: countryFilter,
        sortKey,
        sortAsc,
      }),
    [customers, searchQuery, countryFilter, sortKey, sortAsc]
  );

  const kpis = useMemo(() => {
    let withEmail = 0;
    let withMobile = 0;
    for (const c of customers) {
      if (c.email.trim()) withEmail++;
      if (c.mobile.trim()) withMobile++;
    }
    return {
      total: customers.length,
      countries: countries.length,
      withEmail,
      withMobile,
    };
  }, [customers, countries.length]);

  const duplicateWarning = useMemo(() => {
    if (!isModalOpen || !formValues.company.trim()) return false;
    return hasDuplicateCompanyName(customers, formValues.company, editingCustomer?.id);
  }, [isModalOpen, customers, formValues.company, editingCustomer?.id]);

  const handleSort = (key: SampleCustomerSortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const renderSortIcon = (key: SampleCustomerSortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />;
    }
    return sortAsc ? (
      <ArrowUp className="w-3 h-3 text-blue-300 shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 text-blue-300 shrink-0" />
    );
  };

  const handleOpenAddModal = () => {
    if (isReadOnly) return;
    setEditingCustomer(null);
    setFormValues(EMPTY_FORM);
    setFieldErrors({});
    setFormError('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (customer: SampleCustomer) => {
    if (isReadOnly) return;
    setEditingCustomer(customer);
    setFormValues({
      company: customer.company,
      contactPerson: customer.contactPerson,
      designation: customer.designation,
      address: customer.address,
      country: customer.country,
      email: customer.email,
      phone: customer.phone,
      mobile: customer.mobile,
    });
    setFieldErrors({});
    setFormError('');
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    if (isSaving) return;
    setIsModalOpen(false);
    setEditingCustomer(null);
    setFieldErrors({});
    setFormError('');
  };

  const handleFieldChange = (field: keyof SampleCustomerInput, value: string) => {
    setFormValues((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (formError) setFormError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly || isSaving) return;

    const validation = validateSampleCustomerInput(formValues);
    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors);
      setFormError(validation.error);
      return;
    }

    setIsSaving(true);
    setFormError('');
    setBannerNotice(null);

    try {
      const payload = validation.value;

      if (storageMode === 'sql') {
        if (editingCustomer) {
          const res = await updateSampleCustomerApi(editingCustomer.id, payload);
          if (!res.ok) {
            setFormError(res.error);
            return;
          }
          setCustomers((prev) =>
            prev.map((c) => (c.id === editingCustomer.id ? res.customer : c))
          );
          setBannerNotice({
            type: 'success',
            text: `Updated customer "${res.customer.company}" in SQL Server.`,
          });
        } else {
          const res = await createSampleCustomerApi(payload);
          if (!res.ok) {
            setFormError(res.error);
            return;
          }
          setCustomers((prev) => [...prev, res.customer]);
          setBannerNotice({
            type: 'success',
            text: `Added customer "${res.customer.company}" to SQL Server.`,
          });
        }
      } else {
        const nowIso = new Date().toISOString();
        const actor = authUser?.displayName || authUser?.username || 'System';
        if (editingCustomer) {
          const updatedRecord: SampleCustomer = {
            ...editingCustomer,
            ...payload,
            updatedAt: nowIso,
          };
          const next = customers.map((c) =>
            c.id === editingCustomer.id ? updatedRecord : c
          );
          setCustomers(next);
          saveSampleCustomersLocal(next);
          setBannerNotice({
            type: 'success',
            text: `Updated customer "${updatedRecord.company}" in Local Preview Storage.`,
          });
        } else {
          const createdRecord: SampleCustomer = {
            id: generateLocalId(),
            ...payload,
            createdBy: actor,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          const next = [...customers, createdRecord];
          setCustomers(next);
          saveSampleCustomersLocal(next);
          setBannerNotice({
            type: 'success',
            text: `Added customer "${createdRecord.company}" to Local Preview Storage.`,
          });
        }
      }

      setIsModalOpen(false);
      setEditingCustomer(null);
      setFormValues(EMPTY_FORM);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async (customer: SampleCustomer) => {
    if (isReadOnly || deletingId) return;
    setDeletingId(customer.id);
    setBannerNotice(null);

    try {
      if (storageMode === 'sql') {
        const res = await deleteSampleCustomerApi(customer.id);
        if (!res.ok) {
          setBannerNotice({ type: 'error', text: res.error });
          setConfirmDeleteId(null);
          return;
        }
        setCustomers((prev) => prev.filter((c) => c.id !== customer.id));
        setBannerNotice({
          type: 'success',
          text: `Deleted customer "${customer.company}" from SQL Server.`,
        });
      } else {
        const next = customers.filter((c) => c.id !== customer.id);
        setCustomers(next);
        saveSampleCustomersLocal(next);
        setBannerNotice({
          type: 'success',
          text: `Deleted customer "${customer.company}" from Local Preview Storage.`,
        });
      }
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportExcel = () => {
    if (filteredCustomers.length === 0) return;
    const rows = filteredCustomers.map((c, idx) => ({
      'SL': idx + 1,
      'Company': c.company,
      'Contact Person': c.contactPerson,
      'Designation': c.designation,
      'Address': c.address.replace(/\n/g, ', '),
      'Country': c.country,
      'Email': c.email,
      'Phone': c.phone,
      'Mobile': c.mobile,
      'Updated At': c.updatedAt ? c.updatedAt.slice(0, 10) : '',
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    worksheet['!cols'] = [
      { wch: 5 },
      { wch: 28 },
      { wch: 22 },
      { wch: 18 },
      { wch: 36 },
      { wch: 16 },
      { wch: 28 },
      { wch: 18 },
      { wch: 18 },
      { wch: 12 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Sample Customers');
    const today = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `Sample_Customers_${today}.xlsx`);
  };

  const handleOpenImportModal = () => {
    if (isReadOnly) return;
    setImportFileName('');
    setImportSummary(null);
    setImportMode('skip');
    setImportError('');
    setIsDraggingFile(false);
    setIsImportOpen(true);
  };

  const handleCloseImportModal = () => {
    if (isImporting) return;
    setIsImportOpen(false);
    setImportFileName('');
    setImportSummary(null);
    setImportError('');
    if (importFileInputRef.current) {
      importFileInputRef.current.value = '';
    }
  };

  const handleDownloadImportTemplate = () => {
    const sampleRows = [
      {
        'Company': 'Example Apparel Ltd.',
        'Contact Person': 'Sarah Johnson',
        'Designation': 'Senior Merchandiser',
        'Address': 'House 12, Road 4, Uttara, Dhaka',
        'Country': 'Bangladesh',
        'Email': 'sarah@example-buyer.com',
        'Phone': '+88029876543',
        'Mobile': '+8801700000000',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    ws['!cols'] = [
      { wch: 26 },
      { wch: 20 },
      { wch: 20 },
      { wch: 36 },
      { wch: 16 },
      { wch: 26 },
      { wch: 16 },
      { wch: 18 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Customers');
    XLSX.writeFile(wb, 'Sample_Customers_Import_Template.xlsx');
  };

  const parseImportFile = async (file: File) => {
    setImportError('');
    setImportSummary(null);
    setImportFileName(file.name);

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls') && !lower.endsWith('.csv')) {
      setImportError('Please select an Excel (.xlsx, .xls) or CSV (.csv) file.');
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setImportError('The selected file has no readable worksheets.');
        return;
      }
      const sheet = workbook.Sheets[firstSheetName];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      if (rawRows.length === 0) {
        setImportError('No data rows found under the header row in this file.');
        return;
      }

      const summary = parseSampleCustomerImportRows(rawRows, customers);
      if (summary.rows.length === 0) {
        setImportError('All rows in this file are blank.');
        return;
      }
      if (summary.newRows.length + summary.existingRows.length > 500) {
        setImportError('Maximum 500 valid customer rows can be imported per batch.');
        return;
      }
      setImportSummary(summary);
    } catch {
      setImportError('Could not read the uploaded Excel/CSV file. Please check the file format.');
    }
  };

  const importActionableInputs = useMemo(() => {
    if (!importSummary) return [];
    const list: SampleCustomerInput[] = importSummary.newRows.map((r) => r.input);
    if (importMode === 'update') {
      for (const r of importSummary.existingRows) {
        list.push(r.input);
      }
    }
    return list;
  }, [importSummary, importMode]);

  const handleConfirmImport = async () => {
    if (isReadOnly || isImporting || importActionableInputs.length === 0) return;
    setIsImporting(true);
    setImportError('');
    setBannerNotice(null);

    try {
      if (storageMode === 'sql') {
        const res = await importSampleCustomersApi(importActionableInputs, importMode);
        if (!res.ok) {
          setImportError(res.error);
          return;
        }
        setCustomers(res.customers);
        const parts: string[] = [];
        if (res.createdCount > 0) parts.push(`${res.createdCount} added`);
        if (res.updatedCount > 0) parts.push(`${res.updatedCount} updated`);
        if (res.skippedCount > 0) parts.push(`${res.skippedCount} skipped`);
        setBannerNotice({
          type: 'success',
          text: `Customer import complete (${parts.join(', ')}) in SQL Server.`,
        });
      } else {
        const actor = authUser?.displayName || authUser?.username || 'System';
        const merged = applySampleCustomerImportLocal(
          customers,
          importActionableInputs,
          importMode,
          actor,
          generateLocalId
        );
        setCustomers(merged.customers);
        saveSampleCustomersLocal(merged.customers);
        const skippedExisting = importMode === 'skip' ? importSummary?.existingRows.length || 0 : 0;
        const parts: string[] = [];
        if (merged.createdCount > 0) parts.push(`${merged.createdCount} added`);
        if (merged.updatedCount > 0) parts.push(`${merged.updatedCount} updated`);
        if (merged.skippedCount + skippedExisting > 0) {
          parts.push(`${merged.skippedCount + skippedExisting} skipped`);
        }
        setBannerNotice({
          type: 'success',
          text: `Customer import complete (${parts.join(', ')}) in Local Preview Storage.`,
        });
      }

      handleCloseImportModal();
    } finally {
      setIsImporting(false);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setCountryFilter('all');
  };

  const hasActiveFilters = searchQuery.trim() !== '' || countryFilter !== 'all';

  return (
    <div className="space-y-2">
      {/* Page Title & Action Strip */}
      <div className="bg-white border border-slate-200 rounded-sm px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-sm bg-[#0b1b3d] text-white flex items-center justify-center shrink-0">
            <Users className="w-4 h-4 text-blue-200" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-sm font-black uppercase tracking-wide text-[#0b1b3d] truncate">
                Sample Delivery — Customers
              </h1>
              <span
                className={`text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 border rounded-sm ${
                  storageMode === 'sql'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : storageMode === 'schema_missing'
                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                    : storageMode === 'loading'
                    ? 'bg-slate-50 text-slate-600 border-slate-200'
                    : 'bg-blue-50 text-blue-700 border-blue-200'
                }`}
              >
                {storageMode === 'sql'
                  ? 'SQL Server'
                  : storageMode === 'schema_missing'
                  ? 'SQL Script Needed'
                  : storageMode === 'loading'
                  ? 'Checking DB...'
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

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => loadCustomers(true)}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-sm transition-colors cursor-pointer disabled:opacity-60"
            title="Reload customers"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {!isReadOnly && (
            <button
              type="button"
              onClick={handleOpenImportModal}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-sm transition-colors cursor-pointer"
              title="Import customers from Excel or CSV file"
            >
              <Upload className="w-3.5 h-3.5 text-[#0b1b3d]" />
              <span>Import Excel / CSV</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredCustomers.length === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            title="Export filtered customers to Excel"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>Export Excel</span>
          </button>

          {!isReadOnly && (
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wide bg-[#0b1b3d] hover:bg-[#162d59] text-white rounded-sm transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Customer</span>
            </button>
          )}
        </div>
      </div>

      {/* Schema Missing / Storage Info Callout */}
      {storageMode === 'schema_missing' && (
        <div className="bg-amber-50 border border-amber-300 rounded-sm px-3 py-2 flex items-start gap-2 text-xs text-amber-900">
          <Database className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5 min-w-0">
            <div className="font-bold">SQL Server table not created yet</div>
            <div className="text-[11px] leading-relaxed">
              {statusMessage}{' '}
              File path: <span className="font-mono font-semibold">server/sql/sample_delivery_schema.sql</span>.
              Once executed, click <strong>Refresh</strong> to switch to SQL Server storage.
            </div>
          </div>
        </div>
      )}

      {storageMode === 'local' && statusMessage && (
        <div className="bg-blue-50 border border-blue-200 rounded-sm px-3 py-1.5 flex items-center gap-2 text-[11px] text-blue-900">
          <Database className="w-3.5 h-3.5 text-blue-700 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Action Feedback Banner */}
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
            <span className="truncate">{bannerNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerNotice(null)}
            className="p-0.5 hover:opacity-70 cursor-pointer shrink-0"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Compact KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        <div className="bg-white border border-slate-200 rounded-sm px-3 py-2 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold font-mono uppercase tracking-wider text-slate-500">
              Total Customers
            </div>
            <div className="text-lg font-black text-[#0b1b3d] leading-tight mt-0.5">
              {kpis.total}
            </div>
          </div>
          <div className="w-7 h-7 rounded-sm bg-blue-50 border border-blue-200 flex items-center justify-center">
            <Building2 className="w-3.5 h-3.5 text-[#0b1b3d]" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-sm px-3 py-2 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold font-mono uppercase tracking-wider text-slate-500">
              Countries
            </div>
            <div className="text-lg font-black text-[#0b1b3d] leading-tight mt-0.5">
              {kpis.countries}
            </div>
          </div>
          <div className="w-7 h-7 rounded-sm bg-emerald-50 border border-emerald-200 flex items-center justify-center">
            <Globe2 className="w-3.5 h-3.5 text-emerald-700" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-sm px-3 py-2 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold font-mono uppercase tracking-wider text-slate-500">
              With Email
            </div>
            <div className="text-lg font-black text-[#0b1b3d] leading-tight mt-0.5">
              {kpis.withEmail}
            </div>
          </div>
          <div className="w-7 h-7 rounded-sm bg-indigo-50 border border-indigo-200 flex items-center justify-center">
            <Mail className="w-3.5 h-3.5 text-indigo-700" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-sm px-3 py-2 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold font-mono uppercase tracking-wider text-slate-500">
              With Mobile
            </div>
            <div className="text-lg font-black text-[#0b1b3d] leading-tight mt-0.5">
              {kpis.withMobile}
            </div>
          </div>
          <div className="w-7 h-7 rounded-sm bg-amber-50 border border-amber-200 flex items-center justify-center">
            <Smartphone className="w-3.5 h-3.5 text-amber-700" />
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-sm px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search company, contact, country, email, phone..."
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

          <div className="flex items-center gap-1.5">
            <label
              htmlFor="sample-country-filter"
              className="text-[10px] font-bold font-mono uppercase text-slate-500"
            >
              Country:
            </label>
            <select
              id="sample-country-filter"
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-300 rounded-sm px-2 py-1.5 text-slate-700 focus:outline-none focus:ring-1 focus:ring-[#0b1b3d] cursor-pointer"
            >
              <option value="all">All Countries</option>
              {countries.map((country) => (
                <option key={country} value={country}>
                  {country}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-slate-600 hover:text-[#0b1b3d] hover:bg-slate-100 rounded-sm transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>

        <div className="text-[11px] font-mono font-semibold text-slate-500 shrink-0">
          Showing <span className="text-[#0b1b3d] font-bold">{filteredCustomers.length}</span> of{' '}
          {customers.length} customers
        </div>
      </div>

      {/* Customers Table */}
      <div className="bg-white border border-slate-200 rounded-sm overflow-hidden">
        {isLoading ? (
          <div className="p-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-[#0b1b3d]" />
            <span>Loading sample customers...</span>
          </div>
        ) : customers.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-sm bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto">
              <Users className="w-6 h-6 text-slate-400" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-[#0b1b3d]">No sample customers yet</h2>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Add your first customer so Sample Invoices can auto-fill company name, contact
                person, address, and country.
              </p>
            </div>
            {!isReadOnly && (
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleOpenAddModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold uppercase tracking-wide bg-[#0b1b3d] hover:bg-[#162d59] text-white rounded-sm transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add First Customer</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenImportModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-sm transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#0b1b3d]" />
                  <span>Import Excel / CSV</span>
                </button>
              </div>
            )}
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-xs font-semibold text-slate-700">
              No customers match your current search or country filter.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-sm cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Filters</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1060px]">
              <thead>
                <tr className="bg-[#0b1b3d] text-white text-[10px] font-bold font-mono uppercase tracking-wider">
                  <th className="px-2.5 py-2 w-9 text-center border-r border-white/10">#</th>
                  <th className="px-2.5 py-2 border-r border-white/10 min-w-[150px]">
                    <button
                      type="button"
                      onClick={() => handleSort('company')}
                      className="inline-flex items-center gap-1 hover:text-blue-200 cursor-pointer uppercase"
                    >
                      <span>Company</span>
                      {renderSortIcon('company')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('contactPerson')}
                      className="inline-flex items-center gap-1 hover:text-blue-200 cursor-pointer uppercase"
                    >
                      <span>Contact Person</span>
                      {renderSortIcon('contactPerson')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('designation')}
                      className="inline-flex items-center gap-1 hover:text-blue-200 cursor-pointer uppercase"
                    >
                      <span>Designation</span>
                      {renderSortIcon('designation')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 min-w-[180px]">Address</th>
                  <th className="px-2.5 py-2 border-r border-white/10 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('country')}
                      className="inline-flex items-center gap-1 hover:text-blue-200 cursor-pointer uppercase"
                    >
                      <span>Country</span>
                      {renderSortIcon('country')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('email')}
                      className="inline-flex items-center gap-1 hover:text-blue-200 cursor-pointer uppercase"
                    >
                      <span>Email</span>
                      {renderSortIcon('email')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('phone')}
                      className="inline-flex items-center gap-1 hover:text-blue-200 cursor-pointer uppercase"
                    >
                      <span>Phone</span>
                      {renderSortIcon('phone')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2 border-r border-white/10 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('mobile')}
                      className="inline-flex items-center gap-1 hover:text-blue-200 cursor-pointer uppercase"
                    >
                      <span>Mobile</span>
                      {renderSortIcon('mobile')}
                    </button>
                  </th>
                  {!isReadOnly && (
                    <th className="px-2.5 py-2 text-center w-28 whitespace-nowrap">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredCustomers.map((customer, index) => (
                  <tr
                    key={customer.id}
                    className="hover:bg-blue-50/40 transition-colors align-top"
                  >
                    <td className="px-2.5 py-2 text-center font-mono text-[11px] text-slate-400 border-r border-slate-100">
                      {String(index + 1).padStart(2, '0')}
                    </td>
                    <td className="px-2.5 py-2 font-bold text-[#0b1b3d] border-r border-slate-100">
                      {customer.company}
                    </td>
                    <td className="px-2.5 py-2 text-slate-800 border-r border-slate-100 whitespace-nowrap">
                      {customer.contactPerson || <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-2.5 py-2 text-slate-600 border-r border-slate-100">
                      {customer.designation || <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-2.5 py-2 text-slate-600 whitespace-pre-line max-w-[230px] leading-snug border-r border-slate-100">
                      {customer.address || <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-2.5 py-2 text-slate-800 font-medium border-r border-slate-100 whitespace-nowrap">
                      {customer.country || <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-2.5 py-2 text-slate-700 border-r border-slate-100 whitespace-nowrap">
                      {customer.email ? (
                        <a
                          href={`mailto:${customer.email}`}
                          className="text-blue-700 hover:underline"
                        >
                          {customer.email}
                        </a>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="px-2.5 py-2 font-mono text-[11px] text-slate-700 whitespace-nowrap border-r border-slate-100">
                      {customer.phone || <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-2.5 py-2 font-mono text-[11px] text-slate-700 whitespace-nowrap border-r border-slate-100">
                      {customer.mobile || <span className="text-slate-300">—</span>}
                    </td>
                    {!isReadOnly && (
                      <td className="px-2 py-1.5 text-center whitespace-nowrap">
                        {confirmDeleteId === customer.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleConfirmDelete(customer)}
                              disabled={deletingId === customer.id}
                              className="px-2 py-1 text-[10px] font-bold uppercase bg-red-600 hover:bg-red-700 text-white rounded-sm cursor-pointer disabled:opacity-60"
                            >
                              {deletingId === customer.id ? '...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              disabled={deletingId === customer.id}
                              className="px-1.5 py-1 text-[10px] font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-sm cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(customer)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#0b1b3d] bg-slate-50 border border-slate-200 hover:bg-blue-50 hover:border-blue-300 rounded-sm transition-colors cursor-pointer"
                              title={`Edit ${customer.company}`}
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(customer.id)}
                              className="inline-flex items-center justify-center p-1 text-slate-500 hover:text-red-700 hover:bg-red-50 border border-transparent hover:border-red-200 rounded-sm transition-colors cursor-pointer"
                              title={`Delete ${customer.company}`}
                              aria-label={`Delete ${customer.company}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Customer Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sample-customer-modal-title"
          onClick={handleCloseModal}
        >
          <div
            className="bg-white border border-slate-300 rounded-sm shadow-xl w-full max-w-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-[#0b1b3d] text-white px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-300" />
                <h2
                  id="sample-customer-modal-title"
                  className="text-xs font-black uppercase tracking-wider"
                >
                  {editingCustomer ? 'Edit Sample Customer' : 'Add Sample Customer'}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                disabled={isSaving}
                className="p-1 text-slate-300 hover:text-white rounded-sm cursor-pointer disabled:opacity-50"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmit} className="p-4 space-y-3" noValidate>
              {formError && (
                <div className="bg-red-50 border border-red-200 text-red-800 rounded-sm px-3 py-2 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {duplicateWarning && !fieldErrors.company && (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-sm px-3 py-1.5 text-[11px] flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    A customer named <strong>{formValues.company.trim()}</strong> already exists.
                    You can still save if this is a separate branch or contact.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="sc-company"
                    className="block text-[11px] font-bold uppercase tracking-wide text-slate-700 mb-1"
                  >
                    Company <span className="text-red-600">*</span>
                  </label>
                  <input
                    ref={companyInputRef}
                    id="sc-company"
                    type="text"
                    maxLength={200}
                    value={formValues.company}
                    onChange={(e) => handleFieldChange('company', e.target.value)}
                    placeholder="e.g., Primark Stores Ltd."
                    className={`w-full px-2.5 py-1.5 text-xs border rounded-sm focus:outline-none focus:ring-1 ${
                      fieldErrors.company
                        ? 'border-red-400 focus:ring-red-500 bg-red-50/40'
                        : 'border-slate-300 focus:ring-[#0b1b3d]'
                    }`}
                  />
                  {fieldErrors.company && (
                    <p className="mt-1 text-[11px] text-red-600">{fieldErrors.company}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="sc-contact-person"
                    className="block text-[11px] font-bold uppercase tracking-wide text-slate-700 mb-1"
                  >
                    Contact Person
                  </label>
                  <input
                    id="sc-contact-person"
                    type="text"
                    maxLength={150}
                    value={formValues.contactPerson}
                    onChange={(e) => handleFieldChange('contactPerson', e.target.value)}
                    placeholder="e.g., John Smith"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="sc-designation"
                    className="block text-[11px] font-bold uppercase tracking-wide text-slate-700 mb-1"
                  >
                    Designation
                  </label>
                  <input
                    id="sc-designation"
                    type="text"
                    maxLength={150}
                    value={formValues.designation}
                    onChange={(e) => handleFieldChange('designation', e.target.value)}
                    placeholder="e.g., Senior Merchandiser"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="sc-address"
                    className="block text-[11px] font-bold uppercase tracking-wide text-slate-700 mb-1"
                  >
                    Address
                  </label>
                  <textarea
                    id="sc-address"
                    rows={3}
                    maxLength={600}
                    value={formValues.address}
                    onChange={(e) => handleFieldChange('address', e.target.value)}
                    placeholder="Street address, industrial zone, city, postal code..."
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d] resize-y"
                  />
                </div>

                <div>
                  <label
                    htmlFor="sc-country"
                    className="block text-[11px] font-bold uppercase tracking-wide text-slate-700 mb-1"
                  >
                    Country
                  </label>
                  <input
                    id="sc-country"
                    type="text"
                    list="sc-country-options"
                    maxLength={100}
                    value={formValues.country}
                    onChange={(e) => handleFieldChange('country', e.target.value)}
                    placeholder="e.g., United Kingdom"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                  />
                  <datalist id="sc-country-options">
                    {countrySuggestions.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label
                    htmlFor="sc-email"
                    className="block text-[11px] font-bold uppercase tracking-wide text-slate-700 mb-1"
                  >
                    Email
                  </label>
                  <input
                    id="sc-email"
                    type="email"
                    maxLength={200}
                    value={formValues.email}
                    onChange={(e) => handleFieldChange('email', e.target.value)}
                    placeholder="name@company.com"
                    className={`w-full px-2.5 py-1.5 text-xs border rounded-sm focus:outline-none focus:ring-1 ${
                      fieldErrors.email
                        ? 'border-red-400 focus:ring-red-500 bg-red-50/40'
                        : 'border-slate-300 focus:ring-[#0b1b3d]'
                    }`}
                  />
                  {fieldErrors.email && (
                    <p className="mt-1 text-[11px] text-red-600">{fieldErrors.email}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="sc-phone"
                    className="block text-[11px] font-bold uppercase tracking-wide text-slate-700 mb-1"
                  >
                    Phone
                  </label>
                  <input
                    id="sc-phone"
                    type="text"
                    maxLength={60}
                    value={formValues.phone}
                    onChange={(e) => handleFieldChange('phone', e.target.value)}
                    placeholder="+44 20 1234 5678"
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="sc-mobile"
                    className="block text-[11px] font-bold uppercase tracking-wide text-slate-700 mb-1"
                  >
                    Mobile
                  </label>
                  <input
                    id="sc-mobile"
                    type="text"
                    maxLength={60}
                    value={formValues.mobile}
                    onChange={(e) => handleFieldChange('mobile', e.target.value)}
                    placeholder="+880 17XX-XXXXXX"
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={isSaving}
                  className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-sm cursor-pointer disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-1.5 text-xs font-bold uppercase tracking-wide bg-[#0b1b3d] hover:bg-[#162d59] text-white rounded-sm cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  {isSaving && <RefreshCw className="w-3 h-3 animate-spin" />}
                  <span>
                    {isSaving
                      ? 'Saving...'
                      : editingCustomer
                      ? 'Save Changes'
                      : 'Save Customer'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Customers (Excel / CSV) Modal */}
      {isImportOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sample-customer-import-modal-title"
          onClick={handleCloseImportModal}
        >
          <div
            className="bg-white border border-slate-300 rounded-sm shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-[#0b1b3d] text-white px-4 py-3 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Upload className="w-4 h-4 text-blue-300" />
                <h2
                  id="sample-customer-import-modal-title"
                  className="text-xs font-black uppercase tracking-wider"
                >
                  Import Customers from Excel / CSV
                </h2>
              </div>
              <button
                type="button"
                onClick={handleCloseImportModal}
                disabled={isImporting}
                className="p-1 text-slate-300 hover:text-white rounded-sm cursor-pointer disabled:opacity-50"
                aria-label="Close import modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 space-y-3 overflow-y-auto flex-1">
              {/* Top Instructions & Template */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-sm px-3 py-2">
                <div className="text-[11px] text-slate-600">
                  <span className="font-bold text-slate-800">Supported columns:</span>{' '}
                  Company <span className="text-red-600">*</span>, Contact Person, Designation, Address, Country, Email, Phone, Mobile
                </div>
                <button
                  type="button"
                  onClick={handleDownloadImportTemplate}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 text-[#0b1b3d] hover:bg-blue-50 rounded-sm cursor-pointer shrink-0"
                >
                  <Download className="w-3 h-3" />
                  <span>Download Template (.xlsx)</span>
                </button>
              </div>

              {/* File Picker / Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void parseImportFile(file);
                }}
                className={`border-2 border-dashed rounded-sm px-4 py-5 text-center transition-colors ${
                  isDraggingFile
                    ? 'border-[#0b1b3d] bg-blue-50/70'
                    : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
                }`}
              >
                <input
                  ref={importFileInputRef}
                  id="sample-customer-import-file"
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void parseImportFile(file);
                  }}
                  className="sr-only"
                />
                <div className="flex flex-col items-center gap-2">
                  <FileSpreadsheet className="w-7 h-7 text-emerald-700" />
                  <div className="text-xs text-slate-700">
                    {importFileName ? (
                      <span>
                        Selected file: <strong className="text-[#0b1b3d]">{importFileName}</strong>
                      </span>
                    ) : (
                      <span>Drag &amp; drop your Excel (.xlsx / .xls) or CSV file here, or</span>
                    )}
                  </div>
                  <label
                    htmlFor="sample-customer-import-file"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wide bg-white border border-slate-300 text-[#0b1b3d] hover:bg-blue-50 rounded-sm cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{importFileName ? 'Choose Different File' : 'Browse Excel / CSV'}</span>
                  </label>
                </div>
              </div>

              {importError && (
                <div className="bg-red-50 border border-red-200 text-red-800 rounded-sm px-3 py-2 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{importError}</span>
                </div>
              )}

              {/* Summary & Preview */}
              {importSummary && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-sm px-3 py-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="px-2 py-0.5 font-mono font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-sm">
                        New: {importSummary.newRows.length}
                      </span>
                      <span className="px-2 py-0.5 font-mono font-bold bg-blue-50 text-blue-800 border border-blue-200 rounded-sm">
                        Existing Match: {importSummary.existingRows.length}
                      </span>
                      {importSummary.duplicateInFileCount > 0 && (
                        <span className="px-2 py-0.5 font-mono font-bold bg-amber-50 text-amber-800 border border-amber-200 rounded-sm">
                          Dup in File: {importSummary.duplicateInFileCount}
                        </span>
                      )}
                      {importSummary.invalidRows.length > 0 && (
                        <span className="px-2 py-0.5 font-mono font-bold bg-red-50 text-red-700 border border-red-200 rounded-sm">
                          Invalid: {importSummary.invalidRows.length}
                        </span>
                      )}
                    </div>

                    {importSummary.existingRows.length > 0 && (
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <label
                          htmlFor="sc-import-dup-mode"
                          className="font-bold text-slate-700 uppercase font-mono text-[10px]"
                        >
                          If company exists:
                        </label>
                        <select
                          id="sc-import-dup-mode"
                          value={importMode}
                          onChange={(e) =>
                            setImportMode(e.target.value as SampleCustomerImportDuplicateMode)
                          }
                          className="text-xs bg-white border border-slate-300 rounded-sm px-2 py-1 text-slate-800 cursor-pointer"
                        >
                          <option value="skip">Skip existing ({importSummary.existingRows.length})</option>
                          <option value="update">Update existing ({importSummary.existingRows.length})</option>
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="border border-slate-200 rounded-sm overflow-hidden">
                    <div className="max-h-64 overflow-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 bg-[#0b1b3d] text-white text-[10px] font-bold font-mono uppercase">
                          <tr>
                            <th className="px-2 py-1.5 w-12">Row</th>
                            <th className="px-2 py-1.5 w-24">Action</th>
                            <th className="px-2 py-1.5">Company</th>
                            <th className="px-2 py-1.5">Contact</th>
                            <th className="px-2 py-1.5">Country</th>
                            <th className="px-2 py-1.5">Email</th>
                            <th className="px-2 py-1.5">Mobile / Note</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {importSummary.rows.slice(0, 100).map((r) => {
                            const actionLabel =
                              r.status === 'new'
                                ? 'Add New'
                                : r.status === 'existing'
                                ? importMode === 'update'
                                  ? 'Update'
                                  : 'Skip'
                                : r.status === 'duplicate_in_file'
                                ? 'File Dup'
                                : 'Invalid';
                            const badgeClass =
                              r.status === 'new'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : r.status === 'existing'
                                ? importMode === 'update'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-300'
                                : r.status === 'duplicate_in_file'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-red-50 text-red-700 border-red-200';
                            return (
                              <tr key={`${r.rowNumber}_${r.rawCompany}`} className="hover:bg-slate-50">
                                <td className="px-2 py-1.5 font-mono text-[11px] text-slate-500">
                                  #{r.rowNumber}
                                </td>
                                <td className="px-2 py-1.5 whitespace-nowrap">
                                  <span
                                    className={`inline-block text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 border rounded-sm ${badgeClass}`}
                                  >
                                    {actionLabel}
                                  </span>
                                </td>
                                <td className="px-2 py-1.5 font-semibold text-[#0b1b3d]">
                                  {r.input.company || <span className="text-red-500 italic">(missing)</span>}
                                </td>
                                <td className="px-2 py-1.5 text-slate-700">
                                  {r.input.contactPerson || '—'}
                                </td>
                                <td className="px-2 py-1.5 text-slate-700">
                                  {r.input.country || '—'}
                                </td>
                                <td className="px-2 py-1.5 text-slate-600">
                                  {r.input.email || '—'}
                                </td>
                                <td className="px-2 py-1.5 text-[11px]">
                                  {r.error ? (
                                    <span className="text-red-600 font-medium">{r.error}</span>
                                  ) : (
                                    <span className="font-mono text-slate-600">
                                      {r.input.mobile || r.input.phone || '—'}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    {importSummary.rows.length > 100 && (
                      <div className="bg-slate-50 border-t border-slate-200 px-3 py-1.5 text-[11px] text-slate-500">
                        Showing first 100 of {importSummary.rows.length} rows. All {importActionableInputs.length} valid rows will be imported.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <div className="text-[11px] text-slate-500">
                {importSummary
                  ? `${importActionableInputs.length} customer(s) ready to import`
                  : 'Select an .xlsx, .xls, or .csv file to preview rows'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCloseImportModal}
                  disabled={isImporting}
                  className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-sm cursor-pointer disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={isImporting || importActionableInputs.length === 0}
                  className="px-4 py-1.5 text-xs font-bold uppercase tracking-wide bg-[#0b1b3d] hover:bg-[#162d59] text-white rounded-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                >
                  {isImporting ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isImporting
                      ? 'Importing...'
                      : `Import ${importActionableInputs.length} Customer${
                          importActionableInputs.length === 1 ? '' : 's'
                        }`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
