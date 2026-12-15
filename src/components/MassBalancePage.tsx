import React, { useState, useMemo, useEffect } from 'react';
import {
  Scale,
  PlusCircle,
  PackageCheck,
  Download,
  ArrowDownLeft,
  Layers,
  TrendingDown,
  Archive,
  Clock,
  Boxes,
  CheckCheck,
  Search,
  FilePlus2,
  X,
  AlertOctagon,
  BadgeCheck,
  Plus,
  Trash2,
  CheckCircle,
  AlertCircle,
  PackageOpen,
  FileSpreadsheet,
  ExternalLink,
  Loader2,
  CloudUpload,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Table2,
  LayoutGrid,
} from 'lucide-react';
import { PIData } from '../types/tc';
import { loadFromPersistentStorage } from '../utils/excelParser';
import {
  fetchSqlHealth,
  fetchMassBalanceFromSql,
  saveMassBalanceToSql,
} from '../utils/sqlApiClient';
import { ColumnReorderModal, ColumnDef } from './ColumnReorderModal';
import {
  PurchaseTCBatch,
  MassBalanceLedgerEntry,
  getConsumedInputForPurchaseTc,
  getLedgerCountForPurchaseTc,
  recalculateBatchAndLedger,
  reconcileAfterLedgerDelete,
  recalculateAfterLedgerEdit,
  deletePurchaseTcBatch,
  roundMassKg,
  MASS_BALANCE_CSV_FILENAME,
  buildMassBalanceAuditCsv,
} from '../utils/massBalanceLogic';

export type { PurchaseTCBatch, MassBalanceLedgerEntry };

export type MassBalanceColumnId =
  | 'purchaseTc'
  | 'standard'
  | 'lotNo'
  | 'openingQty'
  | 'outputQty'
  | 'inputQty'
  | 'lossQty'
  | 'remainingStock'
  | 'soldQty'
  | 'pendingSoldQty'
  | 'soldTc'
  | 'status';

export const ALL_MASSBALANCE_COLUMNS: ColumnDef[] = [
  { id: 'purchaseTc', label: 'Purchase TC No' },
  { id: 'standard', label: 'Standard' },
  { id: 'lotNo', label: 'Lot No' },
  { id: 'openingQty', label: 'Opening Stock (Kg)' },
  { id: 'outputQty', label: 'Output Qty (Kg)' },
  { id: 'inputQty', label: 'Input Used (Kg)' },
  { id: 'lossQty', label: 'Loss % (Kg)' },
  { id: 'remainingStock', label: 'Remaining Stock (Kg)' },
  { id: 'soldQty', label: 'Sold Qty (Kg)' },
  { id: 'pendingSoldQty', label: 'Sold but not applied for TC yet (Kg)' },
  { id: 'soldTc', label: 'Sold TC Number' },
  { id: 'status', label: 'Status' },
];

const DEFAULT_MASSBALANCE_COLUMN_ORDER = ALL_MASSBALANCE_COLUMNS.map((c) => c.id);
const STORAGE_KEY_MASSBALANCE_COLUMNS = 'massbalance_column_order_v1';

const INITIAL_PURCHASES: PurchaseTCBatch[] = [
  { tcNo: "03512485", standard: "RCS", totalInward: 14375.00, currentBalance: 693.37, lotNo: "60284N:LDPE 60283N:LDPE" },
  { tcNo: "04529379", standard: "GRS", totalInward: 10500.00, currentBalance: 10500.00, lotNo: "STM/EXP/GER115/2025" },
  { tcNo: "04532375", standard: "GRS", totalInward: 35000.00, currentBalance: 35000.00, lotNo: "STM/EXP/GER114/2025" },
  { tcNo: "04628981", standard: "GRS", totalInward: 70500.00, currentBalance: 70500.00, lotNo: "STM/EXP/GER117/2025" }
];

const INITIAL_LEDGER: MassBalanceLedgerEntry[] = [
  {
    id: 1,
    purchaseTc: "03512485",
    standard: "RCS",
    lotNo: "60284N:LDPE",
    openingQty: 14375.00,
    outputQty: 898.66,
    inputQty: 956.02,
    lossQty: 57.36,
    remainingStock: 13418.98,
    soldQty: 898.66,
    pendingSoldQty: 0.00,
    soldTc: "CUC-04754082",
    status: "Certified"
  },
  {
    id: 2,
    purchaseTc: "03512485",
    standard: "RCS",
    lotNo: "60283N:LDPE",
    openingQty: 13418.98,
    outputQty: 950.00,
    inputQty: 1010.64,
    lossQty: 60.64,
    remainingStock: 12408.34,
    soldQty: 950.00,
    pendingSoldQty: 0.00,
    soldTc: "CUC-04763111",
    status: "Certified"
  },
  {
    id: 3,
    purchaseTc: "03512485",
    standard: "RCS",
    lotNo: "60284N:LDPE",
    openingQty: 12408.34,
    outputQty: 1053.00,
    inputQty: 1120.21,
    lossQty: 67.21,
    remainingStock: 11288.13,
    soldQty: 1053.00,
    pendingSoldQty: 0.00,
    soldTc: "CUC-04659279",
    status: "Certified"
  },
  {
    id: 4,
    purchaseTc: "03512485",
    standard: "RCS",
    lotNo: "60283N:LDPE",
    openingQty: 11288.13,
    outputQty: 884.45,
    inputQty: 940.90,
    lossQty: 56.45,
    remainingStock: 10347.23,
    soldQty: 884.45,
    pendingSoldQty: 0.00,
    soldTc: "CUC-04812301",
    status: "Certified"
  },
  {
    id: 5,
    purchaseTc: "03512485",
    standard: "RCS",
    lotNo: "60284N:LDPE",
    openingQty: 10347.23,
    outputQty: 9074.43,
    inputQty: 9653.65,
    lossQty: 579.22,
    remainingStock: 693.58,
    soldQty: 9074.43,
    pendingSoldQty: 0.00,
    soldTc: "CUC-04829910",
    status: "Certified"
  },
  {
    id: 6,
    purchaseTc: "03512485",
    standard: "RCS",
    lotNo: "60284N:LDPE",
    openingQty: 693.58,
    outputQty: 0.20,
    inputQty: 0.21,
    lossQty: 0.01,
    remainingStock: 693.37,
    soldQty: 0.00,
    pendingSoldQty: 0.20,
    soldTc: "",
    status: "Pending"
  }
];

function fmt(val: number | undefined | null): string {
  return Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export interface MassBalancePageProps {
  databaseTcList?: PIData[];
}

export const MassBalancePage: React.FC<MassBalancePageProps> = ({
  databaseTcList,
}) => {
  // Loss Rate setting
  const [lossRate, setLossRate] = useState<number>(() => {
    const saved = localStorage.getItem('mainetti_mb_loss_rate');
    return saved ? parseFloat(saved) : 6.0;
  });

  // Master Purchases & Ledger with localStorage persistence
  const [purchaseLedger, setPurchaseLedger] = useState<PurchaseTCBatch[]>(() => {
    try {
      const saved = localStorage.getItem('mainetti_mass_balance_purchases_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to parse purchaseLedger from localStorage', e);
    }
    return INITIAL_PURCHASES;
  });

  const [ledgerData, setLedgerData] = useState<MassBalanceLedgerEntry[]>(() => {
    try {
      const saved = localStorage.getItem('mainetti_mass_balance_ledger_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to parse ledgerData from localStorage', e);
    }
    return INITIAL_LEDGER;
  });

  // Google Sheets integration is disabled; auto-save uses localStorage and SQL Server Express.

  // Auto-Save State & Real-Time Sync
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('saved');
  const [lastAutoSavedTime, setLastAutoSavedTime] = useState<string>(() => {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  });

  const isInitialMount = React.useRef(true);
  const autoSaveTimerRef = React.useRef<NodeJS.Timeout | null>(null);
  const sqlConnectedRef = React.useRef(false);

  // Hydrate Mass Balance from SQL Server Express if connected
  useEffect(() => {
    let active = true;
    async function loadFromSql() {
      const health = await fetchSqlHealth();
      if (!active || !health?.connected) return;
      sqlConnectedRef.current = true;
      const res = await fetchMassBalanceFromSql();
      if (!active || !res) return;
      if (res.purchases.length > 0 || res.ledger.length > 0) {
        setPurchaseLedger(res.purchases);
        setLedgerData(res.ledger);
        if (res.lossRate !== null) setLossRate(res.lossRate);
      } else {
        await saveMassBalanceToSql(purchaseLedger, ledgerData, lossRate);
      }
    }
    loadFromSql();
    return () => {
      active = false;
    };
  }, []);

  // Background Auto-Save to SQL Server Express and Local Database (Google Sheets disabled)
  const triggerAutoSave = React.useCallback(
    async (purchases: PurchaseTCBatch[], ledger: MassBalanceLedgerEntry[]) => {
      if (sqlConnectedRef.current) {
        await saveMassBalanceToSql(purchases, ledger, lossRate);
      }
      setAutoSaveStatus('saved');
      setLastAutoSavedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    },
    [lossRate]
  );

  // Save changes to localStorage immediately on every UI update
  useEffect(() => {
    localStorage.setItem('mainetti_mass_balance_purchases_v1', JSON.stringify(purchaseLedger));
  }, [purchaseLedger]);

  useEffect(() => {
    localStorage.setItem('mainetti_mass_balance_ledger_v1', JSON.stringify(ledgerData));
  }, [ledgerData]);

  useEffect(() => {
    localStorage.setItem('mainetti_mb_loss_rate', String(lossRate));
  }, [lossRate]);

  // Real-Time Background Auto-Save effect: whenever user modifies anything in the UI, auto-save!
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }

    setAutoSaveStatus('saving');
    autoSaveTimerRef.current = setTimeout(() => {
      triggerAutoSave(purchaseLedger, ledgerData);
    }, 1000);

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [purchaseLedger, ledgerData, lossRate, triggerAutoSave]);

  // Modal Visibility
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [editingPurchaseTcNo, setEditingPurchaseTcNo] = useState<string | null>(null);
  const [isOutputModalOpen, setIsOutputModalOpen] = useState(false);
  const [editingLedgerId, setEditingLedgerId] = useState<number | string | null>(null);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);

  // Purchase TC Materials View & Filter
  const [purchaseViewMode, setPurchaseViewMode] = useState<'both' | 'table' | 'cards'>('both');
  const [purchaseSearchQuery, setPurchaseSearchQuery] = useState('');
  const [confirmDeleteTcNo, setConfirmDeleteTcNo] = useState<string | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [standardFilter, setStandardFilter] = useState<'ALL' | 'RCS' | 'GRS'>('ALL');
  const [purchaseTcFilter, setPurchaseTcFilter] = useState<string>('ALL');
  const [soldTcFilter, setSoldTcFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Certified' | 'Pending'>('ALL');

  // Form states: Add / Edit Purchase TC
  const [ptcNumber, setPtcNumber] = useState('');
  const [ptcStandard, setPtcStandard] = useState<'RCS' | 'GRS'>('RCS');
  const [ptcLotNo, setPtcLotNo] = useState('');
  const [ptcQuantity, setPtcQuantity] = useState('');
  const [ptcSupplier, setPtcSupplier] = useState('');
  const [ptcShipmentDate, setPtcShipmentDate] = useState('');

  // Form states: Output Entry
  const [selectedSourceTc, setSelectedSourceTc] = useState<string>(() => {
    return purchaseLedger[0]?.tcNo || '';
  });
  const [userOutputQty, setUserOutputQty] = useState<string>('');
  const [userSoldTC, setUserSoldTC] = useState<string>('');
  const [userSoldStandard, setUserSoldStandard] = useState<'RCS' | 'GRS'>('RCS');
  const [userLotRef, setUserLotRef] = useState<string>('');

  // Form states: Assign Sold TC Modal
  const [assigningRow, setAssigningRow] = useState<MassBalanceLedgerEntry | null>(null);
  const [assignSoldTcInput, setAssignSoldTcInput] = useState('');
  const [assignSoldStandard, setAssignSoldStandard] = useState<'RCS' | 'GRS'>('RCS');

  // Toast feedback state
  const [toast, setToast] = useState<{ msg: string; isError?: boolean } | null>(null);

  const showToast = (msg: string, isError = false) => {
    setToast({ msg, isError });
    setTimeout(() => {
      setToast(null);
    }, 3800);
  };

  // Find currently selected source TC object
  const activeSourceTC = useMemo(() => {
    return purchaseLedger.find((p) => p.tcNo === selectedSourceTc) || purchaseLedger[0] || null;
  }, [purchaseLedger, selectedSourceTc]);

  // Extract all unique valid TC numbers from the database (PI list) and existing ledger
  const availableDatabaseTcs = useMemo(() => {
    const list: Array<{
      tcNumber: string;
      buyer?: string;
      customer?: string;
      invoiceNumber?: string;
      piNumber?: string;
      standard?: string;
    }> = [];

    const seen = new Set<string>();

    // 1. From databaseTcList or persistent storage
    let sourceData = databaseTcList || [];
    if (!sourceData || sourceData.length === 0) {
      try {
        const saved = loadFromPersistentStorage();
        if (saved && saved.data) {
          sourceData = saved.data;
        }
      } catch (e) {
        // ignore
      }
    }

    if (sourceData && sourceData.length > 0) {
      sourceData.forEach((item) => {
        const tc = item.tcNumber?.trim();
        if (tc && tc !== '' && tc !== 'Not Requested' && !seen.has(tc.toLowerCase())) {
          seen.add(tc.toLowerCase());
          list.push({
            tcNumber: tc,
            buyer: item.buyer || '',
            customer: item.customer || '',
            invoiceNumber: item.invoiceNumber || item.piNumber || '',
            piNumber: item.piNumber || '',
            standard: item.standard || 'GRS',
          });
        }
      });
    }

    // 2. From existing ledger rows
    ledgerData.forEach((row) => {
      const tc = row.soldTc?.trim();
      if (tc && tc !== '' && !seen.has(tc.toLowerCase())) {
        seen.add(tc.toLowerCase());
        list.push({
          tcNumber: tc,
          buyer: row.buyer || '',
          standard: row.standard || 'RCS',
        });
      }
    });

    return list;
  }, [databaseTcList, ledgerData]);

  // Unique Sold TCs currently present in the ledger (for toolbar filter)
  const uniqueSoldTcsInLedger = useMemo(() => {
    const set = new Set<string>();
    ledgerData.forEach((r) => {
      if (r.soldTc && r.soldTc.trim() !== '') {
        set.add(r.soldTc.trim());
      }
    });
    return Array.from(set).sort();
  }, [ledgerData]);

  const editingLedgerRow = useMemo(() => {
    if (editingLedgerId === null) return null;
    return ledgerData.find((r) => r.id === editingLedgerId) || null;
  }, [editingLedgerId, ledgerData]);

  // Real-time calculation for output modal
  const liveCalc = useMemo(() => {
    const outQty = parseFloat(userOutputQty) || 0;
    const inputFactor = (100 - lossRate) / 100;
    const inputQty = outQty > 0 ? outQty / inputFactor : 0;
    const lossQty = inputQty > 0 ? inputQty * (lossRate / 100) : 0;
    const baseBalance = activeSourceTC ? activeSourceTC.currentBalance : 0;
    const freedInput =
      editingLedgerRow && activeSourceTC && editingLedgerRow.purchaseTc === activeSourceTC.tcNo
        ? editingLedgerRow.inputQty
        : 0;
    const currentStock = roundMassKg(baseBalance + freedInput);
    const remainingStock = currentStock - inputQty;
    const isOverAllocated = outQty > 0 && inputQty > currentStock + 0.01;

    return {
      outputQty: outQty,
      inputQty,
      lossQty,
      soldQty: outQty,
      remainingStock,
      currentStock,
      isOverAllocated
    };
  }, [userOutputQty, lossRate, activeSourceTC, editingLedgerRow]);

  // Filtered ledger records
  const filteredLedger = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return ledgerData.filter((r) => {
      const matchSearch =
        !q ||
        r.purchaseTc.toLowerCase().includes(q) ||
        r.lotNo.toLowerCase().includes(q) ||
        (r.soldTc && r.soldTc.toLowerCase().includes(q)) ||
        (r.buyer && r.buyer.toLowerCase().includes(q));

      const matchStd = standardFilter === 'ALL' || r.standard === standardFilter;
      const matchTC = purchaseTcFilter === 'ALL' || r.purchaseTc === purchaseTcFilter;
      const matchSoldTc =
        soldTcFilter === 'ALL'
          ? true
          : soldTcFilter === 'PENDING'
          ? !r.soldTc || r.soldTc.trim() === '' || r.status === 'Pending'
          : r.soldTc === soldTcFilter;
      const matchStatus = statusFilter === 'ALL' || r.status === statusFilter;

      return matchSearch && matchStd && matchTC && matchSoldTc && matchStatus;
    });
  }, [ledgerData, searchQuery, standardFilter, purchaseTcFilter, soldTcFilter, statusFilter]);

  // Overall KPI metrics
  const kpis = useMemo(() => {
    const totalInward = purchaseLedger.reduce((sum, p) => sum + p.totalInward, 0);
    const totalInputUsed = ledgerData.reduce((sum, r) => sum + r.inputQty, 0);
    const totalLoss = ledgerData.reduce((sum, r) => sum + r.lossQty, 0);
    const stockBalance = purchaseLedger.reduce((sum, p) => sum + p.currentBalance, 0);
    const pendingSoldTC = ledgerData.reduce((sum, r) => sum + (r.pendingSoldQty || 0), 0);

    return {
      totalInward,
      totalInputUsed,
      totalLoss,
      stockBalance,
      pendingSoldTC
    };
  }, [purchaseLedger, ledgerData]);

  // Filtered Purchase TC Batches for Purchase TC Register Table & Cards
  const filteredPurchaseBatches = useMemo(() => {
    const q = purchaseSearchQuery.toLowerCase().trim();
    if (!q) return purchaseLedger;
    return purchaseLedger.filter(
      (b) =>
        b.tcNo.toLowerCase().includes(q) ||
        (b.supplierName && b.supplierName.toLowerCase().includes(q)) ||
        b.lotNo.toLowerCase().includes(q) ||
        (b.shipmentDate && b.shipmentDate.toLowerCase().includes(q)) ||
        b.standard.toLowerCase().includes(q)
    );
  }, [purchaseLedger, purchaseSearchQuery]);

  // Live preview when editing an existing Purchase TC
  const editingBatchConsumedInput = useMemo(() => {
    if (!editingPurchaseTcNo) return 0;
    return getConsumedInputForPurchaseTc(ledgerData, editingPurchaseTcNo);
  }, [editingPurchaseTcNo, ledgerData]);

  const openAddPurchaseModal = () => {
    setEditingPurchaseTcNo(null);
    setPtcSupplier('');
    setPtcNumber('');
    setPtcStandard('RCS');
    setPtcLotNo('');
    setPtcShipmentDate('');
    setPtcQuantity('');
    setIsPurchaseModalOpen(true);
  };

  const openEditPurchaseModal = (batch: PurchaseTCBatch) => {
    setEditingPurchaseTcNo(batch.tcNo);
    setPtcSupplier(batch.supplierName || '');
    setPtcNumber(batch.tcNo);
    setPtcStandard(batch.standard);
    setPtcLotNo(batch.lotNo === 'N/A' ? '' : batch.lotNo);
    setPtcShipmentDate(batch.shipmentDate || '');
    setPtcQuantity(String(batch.totalInward));
    setConfirmDeleteTcNo(null);
    setIsPurchaseModalOpen(true);
  };

  // 1. Submit New or Edited Purchase TC
  const handlePurchaseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTc = ptcNumber.trim();
    const cleanLot = ptcLotNo.trim();
    const qty = parseFloat(ptcQuantity);

    if (!cleanTc) {
      showToast('Please enter a valid Purchase TC Number', true);
      return;
    }
    if (isNaN(qty) || qty <= 0) {
      showToast('Please enter a valid net weight quantity', true);
      return;
    }

    if (editingPurchaseTcNo) {
      const result = recalculateBatchAndLedger(purchaseLedger, ledgerData, editingPurchaseTcNo, {
        tcNo: cleanTc,
        standard: ptcStandard,
        lotNo: cleanLot,
        totalInward: qty,
        supplierName: ptcSupplier,
        shipmentDate: ptcShipmentDate,
      });

      if (!result.ok) {
        showToast(result.error, true);
        return;
      }

      setPurchaseLedger(result.purchases);
      setLedgerData(result.ledger);
      if (selectedSourceTc === editingPurchaseTcNo) {
        setSelectedSourceTc(cleanTc);
      }
      if (purchaseTcFilter === editingPurchaseTcNo) {
        setPurchaseTcFilter(cleanTc);
      }

      setIsPurchaseModalOpen(false);
      setEditingPurchaseTcNo(null);
      setPtcNumber('');
      setPtcLotNo('');
      setPtcShipmentDate('');
      setPtcQuantity('');
      setPtcSupplier('');
      showToast(`Purchase TC #${cleanTc} updated successfully!`);
      return;
    }

    if (purchaseLedger.some((p) => p.tcNo.toLowerCase() === cleanTc.toLowerCase())) {
      showToast(`Purchase TC #${cleanTc} is already registered!`, true);
      return;
    }

    const newBatch: PurchaseTCBatch = {
      tcNo: cleanTc,
      standard: ptcStandard,
      totalInward: roundMassKg(qty),
      currentBalance: roundMassKg(qty),
      lotNo: cleanLot || 'N/A',
      supplierName: ptcSupplier.trim() || undefined,
      shipmentDate: ptcShipmentDate.trim() || undefined,
    };

    setPurchaseLedger((prev) => [...prev, newBatch]);
    if (!selectedSourceTc) {
      setSelectedSourceTc(newBatch.tcNo);
    }
    setIsPurchaseModalOpen(false);
    setPtcNumber('');
    setPtcLotNo('');
    setPtcShipmentDate('');
    setPtcQuantity('');
    setPtcSupplier('');
    showToast(`Purchase TC #${cleanTc} (${fmt(qty)} Kg) added successfully!`);
  };

  const handleDeletePurchaseBatch = (tcNo: string) => {
    const result = deletePurchaseTcBatch(purchaseLedger, ledgerData, tcNo);
    if (!result.ok) {
      showToast(result.error, true);
      setConfirmDeleteTcNo(null);
      return;
    }

    setPurchaseLedger(result.purchases);
    if (selectedSourceTc === tcNo) {
      setSelectedSourceTc(result.purchases[0]?.tcNo || '');
    }
    if (purchaseTcFilter === tcNo) {
      setPurchaseTcFilter('ALL');
    }
    setConfirmDeleteTcNo(null);
    showToast(`Purchase TC #${tcNo} removed from register.`);
  };

  const openAddOutputModal = () => {
    setEditingLedgerId(null);
    if (purchaseLedger.length > 0 && !selectedSourceTc) {
      setSelectedSourceTc(purchaseLedger[0].tcNo);
    }
    setUserOutputQty('');
    setUserSoldTC('');
    setUserSoldStandard('RCS');
    setUserLotRef('');
    setIsOutputModalOpen(true);
  };

  const openEditLedgerModal = (row: MassBalanceLedgerEntry) => {
    setEditingLedgerId(row.id);
    setSelectedSourceTc(row.purchaseTc);
    setUserOutputQty(String(row.outputQty));
    setUserSoldTC(row.soldTc || '');
    setUserSoldStandard(row.soldStandard || 'RCS');
    setUserLotRef(row.lotNo || '');
    setIsOutputModalOpen(true);
  };

  // 2. Submit New or Edited Output / Issue Entry
  const handleOutputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSourceTC) {
      showToast('Please select a valid source Purchase TC', true);
      return;
    }

    const outQty = parseFloat(userOutputQty);
    if (isNaN(outQty) || outQty <= 0) {
      showToast('Please enter a valid Output Quantity', true);
      return;
    }

    const cleanSoldTc = userSoldTC.trim();
    const matchedDbTc = availableDatabaseTcs.find(
      (t) => t.tcNumber.toLowerCase() === cleanSoldTc.toLowerCase()
    );

    if (editingLedgerId !== null) {
      const existingRow = ledgerData.find((r) => r.id === editingLedgerId);
      const resolvedBuyer =
        cleanSoldTc.length === 0
          ? ''
          : matchedDbTc?.buyer ||
            (existingRow && existingRow.soldTc.toLowerCase() === cleanSoldTc.toLowerCase()
              ? existingRow.buyer
              : '');

      const result = recalculateAfterLedgerEdit(purchaseLedger, ledgerData, editingLedgerId, {
        purchaseTc: activeSourceTC.tcNo,
        outputQty: outQty,
        soldTc: cleanSoldTc,
        soldStandard: cleanSoldTc.length > 0 ? userSoldStandard : undefined,
        lotNo: userLotRef.trim(),
        buyer: resolvedBuyer,
        lossRate,
      });

      if (!result.ok) {
        showToast(result.error, true);
        return;
      }

      setPurchaseLedger(result.purchases);
      setLedgerData(result.ledger);
      setIsOutputModalOpen(false);
      setEditingLedgerId(null);
      setUserOutputQty('');
      setUserSoldTC('');
      setUserSoldStandard('RCS');
      setUserLotRef('');
      showToast(
        `Transaction updated! Output ${fmt(outQty)} Kg & stock balance recalculated on TC #${activeSourceTC.tcNo}.`
      );
      return;
    }

    const opening = activeSourceTC.currentBalance;
    const inputFactor = (100 - lossRate) / 100;
    const inputQty = parseFloat((outQty / inputFactor).toFixed(2));
    const lossQty = parseFloat((inputQty - outQty).toFixed(2));
    const remaining = parseFloat((opening - inputQty).toFixed(2));

    if (inputQty > opening + 0.01) {
      showToast(
        `Stock Shortage! Remaining stock: ${fmt(opening)} Kg, required input: ${fmt(inputQty)} Kg.`,
        true
      );
      return;
    }

    // Deduct stock balance from the source Purchase TC
    setPurchaseLedger((prev) =>
      prev.map((p) =>
        p.tcNo === activeSourceTC.tcNo
          ? { ...p, currentBalance: Math.max(0, remaining) }
          : p
      )
    );

    const isIssued = cleanSoldTc.length > 0;
    const soldQtyVal = isIssued ? outQty : 0.0;
    const pendingSoldQtyVal = isIssued ? 0.0 : outQty;

    const newEntry: MassBalanceLedgerEntry = {
      id: Date.now(),
      purchaseTc: activeSourceTC.tcNo,
      standard: activeSourceTC.standard,
      lotNo: userLotRef.trim() || activeSourceTC.lotNo,
      openingQty: opening,
      outputQty: outQty,
      inputQty: inputQty,
      lossQty: lossQty,
      remainingStock: remaining,
      soldQty: soldQtyVal,
      pendingSoldQty: pendingSoldQtyVal,
      soldTc: cleanSoldTc,
      soldStandard: isIssued ? userSoldStandard : undefined,
      buyer: matchedDbTc?.buyer || '',
      status: isIssued ? 'Certified' : 'Pending'
    };

    setLedgerData((prev) => [...prev, newEntry]);
    setIsOutputModalOpen(false);
    setUserOutputQty('');
    setUserSoldTC('');
    setUserSoldStandard('RCS');
    setUserLotRef('');
    showToast(
      `Output ${fmt(outQty)} Kg saved! Auto deducted ${fmt(inputQty)} Kg from TC #${activeSourceTC.tcNo}.`
    );
  };

  // 3. Assign Sold TC to a Pending row
  const openAssignModal = (row: MassBalanceLedgerEntry) => {
    setAssigningRow(row);
    setAssignSoldTcInput('');
    setAssignSoldStandard(row.soldStandard || 'RCS');
    setIsAssignModalOpen(true);
  };

  const handleAssignTCSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningRow) return;

    const cleanSoldTc = assignSoldTcInput.trim();
    if (!cleanSoldTc) {
      showToast('Please enter a valid Sold TC number', true);
      return;
    }

    const matchedDbTc = availableDatabaseTcs.find(
      (t) => t.tcNumber.toLowerCase() === cleanSoldTc.toLowerCase()
    );

    setLedgerData((prev) =>
      prev.map((item) =>
        item.id === assigningRow.id
          ? {
              ...item,
              soldTc: cleanSoldTc,
              soldStandard: assignSoldStandard,
              soldQty: item.outputQty,
              pendingSoldQty: 0.0,
              buyer: matchedDbTc?.buyer || item.buyer || '',
              status: 'Certified'
            }
          : item
      )
    );

    setIsAssignModalOpen(false);
    showToast(`Sold TC #${cleanSoldTc} assigned! Item certified.`);
  };

  // 4. Delete Ledger Row and restore/reconcile deducted stock
  const deleteLedgerRow = (id: number | string) => {
    const { purchases, ledger, deletedRow } = reconcileAfterLedgerDelete(
      purchaseLedger,
      ledgerData,
      id
    );
    if (!deletedRow) return;

    setPurchaseLedger(purchases);
    setLedgerData(ledger);
    showToast('Transaction removed and purchase stock balance restored.');
  };

  // 5. Audit CSV Export
  const exportToCSV = () => {
    if (ledgerData.length === 0) {
      showToast('No transaction records available to export.', true);
      return;
    }

    const csv = buildMassBalanceAuditCsv(ledgerData);

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = MASS_BALANCE_CSV_FILENAME;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Mass Balance official CSV downloaded successfully!');
  };

  // 6. Manual auto-save trigger
  const handleSyncLocalAndSql = async () => {
    try {
      await triggerAutoSave(purchaseLedger, ledgerData);
      showToast('Latest Mass Balance data saved!');
    } catch (err: any) {
      console.error('Failed to save Mass Balance:', err);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-2.5 text-slate-900 font-sans">
      {/* Top Banner & Action Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-2.5 sm:p-3 shadow-2xs">
        <div className="w-full flex flex-col lg:flex-row items-start lg:items-center justify-between gap-2.5">
          {/* Brand & Badges */}
          <div className="flex items-center space-x-2.5">
            <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center text-white shadow-2xs font-bold shrink-0">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-sm sm:text-base font-bold text-slate-800 leading-tight">
                  Mass Balance & TC Manager
                </h1>
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  RCS &bull; GRS Compliant
                </span>
              </div>
            </div>
          </div>

          {/* Action Buttons & Standard Loss rate setting */}
          <div className="flex items-center space-x-1.5 sm:space-x-2 w-full lg:w-auto justify-end flex-wrap gap-y-1.5">
            {/* Standard Loss Rate Setting */}
            <div className="flex items-center bg-slate-50 rounded-md px-2 py-1 border border-slate-200 text-xs">
              <span className="text-slate-500 mr-1.5 font-medium text-[11px]">Std Loss:</span>
              <input
                type="number"
                value={lossRate}
                min="0"
                max="40"
                step="0.5"
                onChange={(e) => {
                  const val = parseFloat(e.target.value) || 0;
                  setLossRate(val);
                  showToast(`Loss calculation adjusted to ${val}%`);
                }}
                className="w-12 text-center font-mono font-bold text-slate-800 bg-white border border-slate-300 rounded px-1 py-0.5 text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              />
              <span className="ml-0.5 text-slate-600 font-semibold text-[11px]">%</span>
            </div>

            {/* Real-time Auto-Save Status (Fully Automated) */}
            <div
              className={`inline-flex items-center space-x-1.5 text-xs font-semibold py-1.5 px-2.5 rounded-md border transition-all select-none shadow-2xs ${
                autoSaveStatus === 'saving'
                  ? 'bg-blue-50 text-blue-900 border-blue-300 animate-pulse'
                  : 'bg-emerald-50 text-emerald-900 border-emerald-300'
              }`}
              title="Real-time auto-save active! Every change is saved to local & SQL database."
            >
              {autoSaveStatus === 'saving' ? (
                <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              )}
              <span className="font-mono text-[11px]">
                {autoSaveStatus === 'saving'
                  ? 'Auto-Saving...'
                  : lastAutoSavedTime
                  ? `Auto-Saved (${lastAutoSavedTime})`
                  : 'Auto-Saved'}
              </span>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  autoSaveStatus === 'saving' ? 'bg-blue-600 animate-ping' : 'bg-emerald-600'
                }`}
              />
            </div>

            {/* Add Purchase TC Button */}
            <button
              type="button"
              onClick={openAddPurchaseModal}
              className="inline-flex items-center space-x-1.5 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium py-1.5 px-2.5 rounded-md border border-slate-300 shadow-2xs transition-colors cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5 text-emerald-600" />
              <span>Add Purchase TC</span>
            </button>

            {/* Record Output Button */}
            <button
              type="button"
              onClick={openAddOutputModal}
              className="inline-flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold py-1.5 px-3 rounded-md shadow-2xs transition-colors cursor-pointer"
            >
              <PackageCheck className="w-3.5 h-3.5" />
              <span>Entry Output Qty</span>
            </button>

            {/* Export CSV Button */}
            <button
              type="button"
              onClick={exportToCSV}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md border border-slate-200 transition-colors cursor-pointer"
              title="Export Audit-Ready CSV Report"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area: Fluid Full-Width Layout with Compact Spacing */}
      <div className="w-full min-w-0 space-y-2.5">
        {/* KPI Summary Metrics (5 Compact Cards) */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-2.5">
          {/* 1. Total Certified Inward */}
          <div className="bg-white p-2.5 sm:p-3 rounded-lg border border-slate-200 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-500 mb-0.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Total Inward</span>
              <div className="p-1 rounded bg-blue-50 text-blue-600">
                <ArrowDownLeft className="w-3.5 h-3.5" />
              </div>
            </div>
            <div>
              <div className="text-base sm:text-xl font-bold font-mono text-slate-900">
                {fmt(kpis.totalInward)}
              </div>
              <span className="text-[10px] text-slate-500 font-medium">Certified Purchase (Kg)</span>
            </div>
          </div>

          {/* 2. Total Auto-Calculated Input */}
          <div className="bg-white p-2.5 sm:p-3 rounded-lg border border-slate-200 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-500 mb-0.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Input Used (Auto)</span>
              <div className="p-1 rounded bg-amber-50 text-amber-600">
                <Layers className="w-3.5 h-3.5" />
              </div>
            </div>
            <div>
              <div className="text-base sm:text-xl font-bold font-mono text-amber-800">
                {fmt(kpis.totalInputUsed)}
              </div>
              <span className="text-[10px] text-amber-700 font-medium">Deducted from Raw Stock</span>
            </div>
          </div>

          {/* 3. Total Process Loss */}
          <div className="bg-white p-2.5 sm:p-3 rounded-lg border border-slate-200 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-500 mb-0.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider">
                Process Loss ({lossRate.toFixed(0)}%)
              </span>
              <div className="p-1 rounded bg-rose-50 text-rose-600">
                <TrendingDown className="w-3.5 h-3.5" />
              </div>
            </div>
            <div>
              <div className="text-base sm:text-xl font-bold font-mono text-rose-600">
                {fmt(kpis.totalLoss)}
              </div>
              <span className="text-[10px] text-slate-500 font-medium">Auto Loss = Input - Output</span>
            </div>
          </div>

          {/* 4. Remaining Raw Stock Balance */}
          <div className="bg-white p-2.5 sm:p-3 rounded-lg border border-slate-200 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-500 mb-0.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Stock in Hand</span>
              <div className="p-1 rounded bg-indigo-50 text-indigo-600">
                <Archive className="w-3.5 h-3.5" />
              </div>
            </div>
            <div>
              <div className="text-base sm:text-xl font-bold font-mono text-indigo-700">
                {fmt(kpis.stockBalance)}
              </div>
              <span className="text-[10px] text-indigo-600 font-medium">Remaining Material (Kg)</span>
            </div>
          </div>

          {/* 5. Sold But Not Applied For TC Yet */}
          <div className="col-span-2 sm:col-span-1 bg-amber-50/70 p-2.5 sm:p-3 rounded-lg border border-amber-200 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-amber-800 mb-0.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Pending TC Qty</span>
              <div className="p-1 rounded bg-amber-200/60 text-amber-800">
                <Clock className="w-3.5 h-3.5" />
              </div>
            </div>
            <div>
              <div className="text-base sm:text-xl font-bold font-mono text-amber-900">
                {fmt(kpis.pendingSoldTC)}
              </div>
              <span className="text-[10px] text-amber-800 font-semibold">Sold but not applied yet</span>
            </div>
          </div>
        </section>

        {/* Purchase TC Batch Stock Overview & Registered Materials Table */}
        <section className="bg-white rounded-lg border border-slate-200 p-2.5 sm:p-3 shadow-2xs space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center space-x-2">
              <Boxes className="w-4 h-4 text-emerald-600 shrink-0" />
              <h2 className="text-xs sm:text-sm font-bold text-slate-800">
                Purchase TC Material Register &amp; Stock Utilization
              </h2>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-mono">
                {purchaseLedger.length} {purchaseLedger.length === 1 ? 'Batch' : 'Batches'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Filter Purchase Batches */}
              <div className="relative">
                <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={purchaseSearchQuery}
                  onChange={(e) => setPurchaseSearchQuery(e.target.value)}
                  placeholder="Filter TC, Supplier, Lot, Date..."
                  className="text-[11px] pl-6 pr-2 py-1 bg-white border border-slate-300 rounded-md w-44 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              {/* View Mode Switcher */}
              <div
                className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5"
                role="group"
                aria-label="Purchase TC View Mode"
              >
                <button
                  type="button"
                  onClick={() => setPurchaseViewMode('both')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                    purchaseViewMode === 'both'
                      ? 'bg-[#0b1b3d] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setPurchaseViewMode('table')}
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                    purchaseViewMode === 'table'
                      ? 'bg-[#0b1b3d] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Table2 className="w-3 h-3" />
                  <span>Table</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPurchaseViewMode('cards')}
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                    purchaseViewMode === 'cards'
                      ? 'bg-[#0b1b3d] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="w-3 h-3" />
                  <span>Cards</span>
                </button>
              </div>
            </div>
          </div>

          {/* Utilization Cards */}
          {purchaseViewMode !== 'table' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5">
              {filteredPurchaseBatches.map((item) => {
                const used = roundMassKg(item.totalInward - item.currentBalance);
                const usedPct = Math.min(
                  100,
                  Math.max(0, item.totalInward > 0 ? (used / item.totalInward) * 100 : 0)
                ).toFixed(1);
                const stdColor =
                  item.standard === 'GRS'
                    ? 'border-purple-200 bg-purple-50/60 text-purple-800'
                    : 'border-blue-200 bg-blue-50/60 text-blue-800';

                const barColor =
                  parseFloat(usedPct) > 90
                    ? 'bg-rose-500'
                    : parseFloat(usedPct) > 50
                    ? 'bg-amber-500'
                    : 'bg-emerald-500';

                return (
                  <div
                    key={item.tcNo}
                    className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-slate-300 transition-all shadow-2xs"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center space-x-1.5 min-w-0">
                        <span className="font-bold text-xs font-mono text-slate-800 truncate">
                          {item.tcNo}
                        </span>
                        <span
                          className={`text-[9px] px-1.5 py-0.2 rounded font-bold border shrink-0 ${stdColor}`}
                        >
                          {item.standard}
                        </span>
                      </div>
                      <div className="flex items-center space-x-1.5 shrink-0">
                        <span className="text-[10px] text-slate-500 font-mono">
                          {usedPct}% used
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditPurchaseModal(item)}
                          className="p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors cursor-pointer"
                          title={`Edit Purchase TC ${item.tcNo}`}
                          aria-label={`Edit Purchase TC ${item.tcNo}`}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {(item.supplierName || item.lotNo || item.shipmentDate) && (
                      <div
                        className="flex items-center justify-between gap-2 text-[10px] text-slate-500 mb-1.5"
                        title={`${item.supplierName ? item.supplierName + ' • ' : ''}Lot: ${item.lotNo}${item.shipmentDate ? ' • Ship: ' + item.shipmentDate : ''}`}
                      >
                        <span className="truncate min-w-0">
                          {item.supplierName ? (
                            <span className="font-medium text-slate-700">{item.supplierName} &bull; </span>
                          ) : null}
                          <span>Lot: {item.lotNo}</span>
                        </span>
                        {item.shipmentDate ? (
                          <span className="text-slate-600 font-mono shrink-0">Ship: {item.shipmentDate}</span>
                        ) : null}
                      </div>
                    )}

                    <div className="w-full bg-slate-200 rounded-full h-1.5 mb-2 overflow-hidden">
                      <div
                        className={`${barColor} h-1.5 rounded-full transition-all duration-500`}
                        style={{ width: `${usedPct}%` }}
                      />
                    </div>

                    <div className="flex justify-between items-end text-xs font-mono">
                      <div>
                        <span className="text-[9px] text-slate-400 block font-sans">Remaining</span>
                        <span className="font-bold text-slate-900 text-xs">
                          {fmt(item.currentBalance)}
                        </span>{' '}
                        <span className="text-[9px] text-slate-400">Kg</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[9px] text-slate-400 block font-sans">
                          Total Inward
                        </span>
                        <span className="text-slate-600 font-medium text-xs">
                          {fmt(item.totalInward)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Dedicated Purchase TC Materials Register Table */}
          {purchaseViewMode !== 'cards' && (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="overflow-x-auto w-full">
                <table className="w-full text-left text-xs border-collapse" aria-label="Purchase TC Materials Register">
                  <thead>
                    <tr className="bg-slate-100 text-slate-600 font-semibold uppercase tracking-wider border-b border-slate-200 whitespace-nowrap text-[10px]">
                      <th className="py-2 px-2 text-center w-8">#</th>
                      <th className="py-2 px-2">Purchase TC No</th>
                      <th className="py-2 px-2">Supplier Name</th>
                      <th className="py-2 px-2">Std</th>
                      <th className="py-2 px-2">Lot / Batch No</th>
                      <th className="py-2 px-2">Shipment Date</th>
                      <th className="py-2 px-2 text-right">Purchased (Kg)</th>
                      <th className="py-2 px-2 text-right">Used (Kg)</th>
                      <th className="py-2 px-2 text-right">Remaining (Kg)</th>
                      <th className="py-2 px-2 w-24">Usage</th>
                      <th className="py-2 px-2 text-center w-28">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {filteredPurchaseBatches.map((item, idx) => {
                      const usedQty = roundMassKg(item.totalInward - item.currentBalance);
                      const usedPctNum = Math.min(
                        100,
                        Math.max(0, item.totalInward > 0 ? (usedQty / item.totalInward) * 100 : 0)
                      );
                      const linkedCount = getLedgerCountForPurchaseTc(ledgerData, item.tcNo);
                      const stdClass =
                        item.standard === 'GRS'
                          ? 'bg-purple-100 text-purple-800 border-purple-200'
                          : 'bg-blue-100 text-blue-800 border-blue-200';
                      const barColor =
                        usedPctNum > 90
                          ? 'bg-rose-500'
                          : usedPctNum > 50
                          ? 'bg-amber-500'
                          : 'bg-emerald-500';

                      return (
                        <tr key={item.tcNo} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2 px-2 text-center text-slate-400 text-[11px]">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-2 font-mono font-bold text-slate-900 whitespace-nowrap">
                            {item.tcNo}
                          </td>
                          <td className="py-2 px-2 text-slate-700 max-w-[140px] truncate" title={item.supplierName || ''}>
                            {item.supplierName ? (
                              <span className="font-medium text-slate-800">{item.supplierName}</span>
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">— Not Specified —</span>
                            )}
                          </td>
                          <td className="py-2 px-2">
                            <span
                              className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-bold border ${stdClass}`}
                            >
                              {item.standard}
                            </span>
                          </td>
                          <td className="py-2 px-2 font-mono text-[11px] text-slate-700 max-w-[155px] truncate" title={item.lotNo}>
                            {item.lotNo}
                          </td>
                          <td className="py-2 px-2 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                            {item.shipmentDate ? (
                              <span>{item.shipmentDate}</span>
                            ) : (
                              <span className="text-slate-400 italic font-sans">—</span>
                            )}
                          </td>
                          <td className="py-2 px-2 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {fmt(item.totalInward)}
                          </td>
                          <td className="py-2 px-2 text-right font-mono text-amber-800 font-medium whitespace-nowrap">
                            {fmt(usedQty)}
                          </td>
                          <td className="py-2 px-2 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                            {fmt(item.currentBalance)}
                          </td>
                          <td className="py-2 px-2">
                            <div className="flex items-center space-x-1.5">
                              <div className="flex-1 bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                <div
                                  className={`${barColor} h-1.5 rounded-full`}
                                  style={{ width: `${usedPctNum.toFixed(1)}%` }}
                                />
                              </div>
                              <span className="font-mono text-[10px] text-slate-600 w-9 text-right">
                                {usedPctNum.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                          <td className="py-2 px-2 text-center whitespace-nowrap">
                            <div className="inline-flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditPurchaseModal(item)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:text-emerald-800 bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded transition-colors cursor-pointer"
                                title={`Edit ${item.tcNo}`}
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Edit</span>
                              </button>

                              {confirmDeleteTcNo === item.tcNo ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePurchaseBatch(item.tcNo)}
                                    className="px-1.5 py-1 text-[10px] font-bold bg-rose-600 hover:bg-rose-700 text-white rounded cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteTcNo(null)}
                                    className="px-1.5 py-1 text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (linkedCount > 0) {
                                      handleDeletePurchaseBatch(item.tcNo);
                                    } else {
                                      setConfirmDeleteTcNo(item.tcNo);
                                    }
                                  }}
                                  className={`p-1 rounded border transition-colors cursor-pointer ${
                                    linkedCount > 0
                                      ? 'text-slate-300 border-slate-200 hover:text-rose-500'
                                      : 'text-slate-400 border-slate-200 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200'
                                  }`}
                                  title={
                                    linkedCount > 0
                                      ? `${linkedCount} ledger row(s) linked — delete ledger rows first`
                                      : `Delete Purchase TC ${item.tcNo}`
                                  }
                                  aria-label={`Delete Purchase TC ${item.tcNo}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredPurchaseBatches.length === 0 && (
                      <tr>
                        <td colSpan={11} className="py-6 text-center text-slate-400 text-xs">
                          No Purchase TC materials match your filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {filteredPurchaseBatches.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-50 border-t border-slate-200 font-mono text-[11px] font-bold text-slate-800">
                        <td colSpan={6} className="py-2 px-2 font-sans text-slate-600">
                          Total ({filteredPurchaseBatches.length} Material Batches)
                        </td>
                        <td className="py-2 px-2 text-right">
                          {fmt(filteredPurchaseBatches.reduce((s, p) => s + p.totalInward, 0))}
                        </td>
                        <td className="py-2 px-2 text-right text-amber-800">
                          {fmt(
                            filteredPurchaseBatches.reduce(
                              (s, p) => s + roundMassKg(p.totalInward - p.currentBalance),
                              0
                            )
                          )}
                        </td>
                        <td className="py-2 px-2 text-right text-emerald-700">
                          {fmt(filteredPurchaseBatches.reduce((s, p) => s + p.currentBalance, 0))}
                        </td>
                        <td colSpan={2} />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          )}
        </section>

        {/* Main Mass Balance Ledger Table Container */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden w-full">
          {/* Search, Filters and Toolbar */}
          <div className="p-2 sm:p-2.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap gap-2 items-center justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              {/* Text Search */}
              <div className="relative w-full sm:w-56">
                <span className="absolute inset-y-0 left-0 flex items-center pl-2.5 pointer-events-none text-slate-400">
                  <Search className="w-3.5 h-3.5" />
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search TC, Lot, Buyer..."
                  className="w-full text-xs pl-8 pr-2.5 py-1.5 bg-white rounded-md border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              {/* Filter by Standard */}
              <select
                value={standardFilter}
                onChange={(e) => setStandardFilter(e.target.value as any)}
                className="text-xs py-1.5 px-2 bg-white rounded-md border border-slate-300 text-slate-700 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              >
                <option value="ALL">All Standards</option>
                <option value="RCS">RCS Standard</option>
                <option value="GRS">GRS Standard</option>
              </select>

              {/* Filter by Specific Purchase TC */}
              <select
                value={purchaseTcFilter}
                onChange={(e) => setPurchaseTcFilter(e.target.value)}
                className="text-xs py-1.5 px-2 bg-white rounded-md border border-slate-300 text-slate-700 focus:ring-1 focus:ring-emerald-500 focus:outline-none font-mono"
              >
                <option value="ALL">All Purchase TCs</option>
                {purchaseLedger.map((p) => (
                  <option key={p.tcNo} value={p.tcNo}>
                    TC {p.tcNo} ({p.standard})
                  </option>
                ))}
              </select>

              {/* Filter by Specific Sold TC */}
              <select
                value={soldTcFilter}
                onChange={(e) => setSoldTcFilter(e.target.value)}
                className="text-xs py-1.5 px-2 bg-white rounded-md border border-slate-300 text-slate-700 focus:ring-1 focus:ring-emerald-500 focus:outline-none font-mono"
              >
                <option value="ALL">All Sold TCs</option>
                <option value="PENDING">Pending TC (Not Issued)</option>
                {uniqueSoldTcsInLedger.map((tc) => (
                  <option key={tc} value={tc}>
                    Sold TC: {tc}
                  </option>
                ))}
              </select>

              {/* Filter by TC Status */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="text-xs py-1.5 px-2 bg-white rounded-md border border-slate-300 text-slate-700 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              >
                <option value="ALL">All Outward Status</option>
                <option value="Certified">Sold TC Issued</option>
                <option value="Pending">Pending TC (Not Applied)</option>
              </select>
            </div>

            <div className="text-[11px] text-slate-500 flex items-center justify-between md:justify-end gap-1.5 font-medium">
              <span>
                Showing <strong className="font-bold text-slate-800">{filteredLedger.length}</strong> entries
              </span>
            </div>
          </div>

          {/* Ledger Table (Exact Match with 14 Columns from Excel, Fluid High-Density) */}
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 font-semibold uppercase tracking-wider border-b border-slate-200 whitespace-nowrap text-[11px]">
                  <th className="py-2 px-2.5 text-center w-8">#</th>
                  <th className="py-2 px-2.5">Purchase TC No</th>
                  <th className="py-2 px-2.5">Standard</th>
                  <th className="py-2 px-2.5">Lot No</th>
                  <th className="py-2 px-2.5 text-right">Opening Stock (Kg)</th>
                  <th className="py-2 px-2.5 text-right text-emerald-900 bg-emerald-100/60 font-bold border-x border-emerald-200">
                    <span className="inline-flex items-center gap-1">
                      Output Qty (Kg){' '}
                      <span className="text-[8px] bg-emerald-300 text-emerald-950 px-1 rounded">
                        USER INPUT
                      </span>
                    </span>
                  </th>
                  <th className="py-2 px-2.5 text-right text-amber-800 bg-amber-50/50">
                    Input Used (Kg){' '}
                    <span className="text-[8px] text-amber-600 font-normal">[Auto]</span>
                  </th>
                  <th className="py-2 px-2.5 text-right text-rose-700">
                    Loss {lossRate.toFixed(0)}% (Kg){' '}
                    <span className="text-[8px] text-rose-500 font-normal">[Auto]</span>
                  </th>
                  <th className="py-2 px-2.5 text-right font-bold text-slate-900 bg-slate-50">
                    Remaining Stock (Kg)
                  </th>
                  <th className="py-2 px-2.5 text-right text-slate-800">Sold Qty (Kg)</th>
                  {/* The user's exact requested column */}
                  <th className="py-2 px-2.5 text-right bg-amber-50/80 text-amber-900 font-bold border-x border-amber-200">
                    Sold but not applied for TC yet (Kg)
                  </th>
                  <th className="py-2 px-2.5">Sold TC Number</th>
                  <th className="py-2 px-2.5 text-center">Status</th>
                  <th className="py-2 px-2.5 text-center w-24">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filteredLedger.map((row, idx) => {
                  const isPending = row.status === 'Pending' || !row.soldTc;
                  const stdClass =
                    row.standard === 'GRS'
                      ? 'bg-purple-100 text-purple-800 border-purple-200'
                      : 'bg-blue-100 text-blue-800 border-blue-200';

                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-50/80 transition-colors border-b border-slate-100 font-mono text-xs"
                    >
                      <td className="py-2 px-2.5 text-center text-slate-400 font-sans text-[11px]">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-2.5 font-semibold text-slate-900">{row.purchaseTc}</td>
                      <td className="py-2 px-2.5 font-sans">
                        <span
                          className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-bold border ${stdClass}`}
                        >
                          {row.standard}
                        </span>
                      </td>
                      <td
                        className="py-2 px-2.5 text-slate-600 font-sans truncate max-w-[140px]"
                        title={row.lotNo}
                      >
                        {row.lotNo}
                      </td>
                      <td className="py-2 px-2.5 text-right text-slate-600">
                        {fmt(row.openingQty)}
                      </td>
                      <td className="py-2 px-2.5 text-right text-emerald-950 font-bold bg-emerald-50/70 border-x border-emerald-100">
                        {fmt(row.outputQty)}
                      </td>
                      <td className="py-2 px-2.5 text-right text-amber-800 font-medium bg-amber-50/30">
                        {fmt(row.inputQty)}
                      </td>
                      <td className="py-2 px-2.5 text-right text-rose-600">{fmt(row.lossQty)}</td>
                      <td className="py-2 px-2.5 text-right font-bold text-slate-900 bg-slate-50/70">
                        {fmt(row.remainingStock)}
                      </td>
                      <td className="py-2 px-2.5 text-right text-slate-800">{fmt(row.soldQty)}</td>

                      {/* Exact requested column: Sold but not applied for TC yet */}
                      <td
                        className={`py-2 px-2.5 text-right font-bold border-x border-amber-100 ${
                          row.pendingSoldQty > 0
                            ? 'bg-amber-100/70 text-amber-900'
                            : 'bg-amber-50/20 text-slate-400'
                        }`}
                      >
                        {fmt(row.pendingSoldQty)}
                      </td>

                      <td className="py-2 px-2.5 font-sans">
                        {row.soldTc ? (
                          <div className="flex flex-col items-start gap-0.5">
                            <span className="font-mono text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                              {row.soldTc}
                            </span>
                            {row.buyer && (
                              <span className="text-[9px] text-slate-500 font-sans truncate max-w-[120px]" title={row.buyer}>
                                {row.buyer}
                              </span>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openAssignModal(row)}
                            className="inline-flex items-center space-x-1 text-[10px] text-amber-700 hover:text-amber-800 font-semibold bg-amber-50 hover:bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Assign TC</span>
                          </button>
                        )}
                      </td>

                      <td className="py-2 px-2.5 text-center font-sans">
                        {isPending ? (
                          <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mr-1 animate-pulse" />
                            Pending TC
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1" />
                            Certified
                          </span>
                        )}
                      </td>

                      <td className="py-2 px-2.5 text-center font-sans whitespace-nowrap">
                        <div className="inline-flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditLedgerModal(row)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:text-emerald-800 bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded transition-colors cursor-pointer"
                            title={`Edit entry #${idx + 1}${row.soldTc ? ` (${row.soldTc})` : ''}`}
                            aria-label={`Edit entry ${idx + 1}`}
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteLedgerRow(row.id)}
                            className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 p-1 rounded border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                            title="Delete Row & Restore Stock"
                            aria-label={`Delete entry ${idx + 1}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Empty State */}
          {filteredLedger.length === 0 && (
            <div className="py-12 text-center text-slate-400">
              <PackageOpen className="w-12 h-12 mx-auto stroke-[1.5] mb-2 text-slate-300" />
              <p className="text-sm font-medium text-slate-500">
                No mass balance transactions match your criteria.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* Modal 1: Register or Edit Purchase TC (Inward Stock)                      */}
      {/* ========================================================================= */}
      {isPurchaseModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden transform transition-all animate-in fade-in duration-150">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center space-x-2">
                {editingPurchaseTcNo ? (
                  <Pencil className="w-5 h-5 text-emerald-600" />
                ) : (
                  <FilePlus2 className="w-5 h-5 text-emerald-600" />
                )}
                <h3 className="text-sm font-bold text-slate-800">
                  {editingPurchaseTcNo ? 'Edit Purchase TC Material' : 'Add Inward Purchase TC'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsPurchaseModalOpen(false);
                  setEditingPurchaseTcNo(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePurchaseSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Supplier Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Supplier / Mill Name"
                  value={ptcSupplier}
                  onChange={(e) => setPtcSupplier(e.target.value)}
                  className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Purchase TC Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 04628981"
                  value={ptcNumber}
                  onChange={(e) => setPtcNumber(e.target.value)}
                  className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Standard <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={ptcStandard}
                    onChange={(e) => setPtcStandard(e.target.value as any)}
                    required
                    className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  >
                    <option value="RCS">RCS (Recycled Claim)</option>
                    <option value="GRS">GRS (Global Recycled)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Lot / Batch No <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. STM/EXP/GER117/2025"
                    value={ptcLotNo}
                    onChange={(e) => setPtcLotNo(e.target.value)}
                    className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Shipment Date
                  </label>
                  <input
                    type="date"
                    aria-label="Shipment Date"
                    value={ptcShipmentDate}
                    onChange={(e) => setPtcShipmentDate(e.target.value)}
                    className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Certified Purchase Net Weight (Kg) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={editingPurchaseTcNo && editingBatchConsumedInput > 0 ? editingBatchConsumedInput : 0.01}
                    required
                    placeholder="e.g. 70500.00"
                    value={ptcQuantity}
                    onChange={(e) => setPtcQuantity(e.target.value)}
                    className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
                  />
                </div>
              </div>
              {editingPurchaseTcNo && (
                  <div className="mt-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] space-y-1">
                    <div className="flex justify-between font-mono">
                      <span className="text-slate-500 font-sans">Already Consumed Input:</span>
                      <span className="font-semibold text-amber-800">
                        {fmt(editingBatchConsumedInput)} Kg
                      </span>
                    </div>
                    <div className="flex justify-between font-mono">
                      <span className="text-slate-500 font-sans">Updated Remaining Stock:</span>
                      <span
                        className={`font-bold ${
                          (parseFloat(ptcQuantity) || 0) + 0.005 < editingBatchConsumedInput
                            ? 'text-rose-600'
                            : 'text-emerald-700'
                        }`}
                      >
                        {fmt(Math.max(0, (parseFloat(ptcQuantity) || 0) - editingBatchConsumedInput))} Kg
                      </span>
                    </div>
                  </div>
                )}

              <div className="pt-3 border-t border-slate-200 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsPurchaseModalOpen(false);
                    setEditingPurchaseTcNo(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs cursor-pointer"
                >
                  {editingPurchaseTcNo ? 'Update Purchase TC' : 'Save Purchase Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* Modal 2: Output Entry (USER ONLY ENTERS OUTPUT QTY)                       */}
      {/* ========================================================================= */}
      {isOutputModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden transform transition-all animate-in fade-in duration-150">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center space-x-2">
                {editingLedgerId !== null ? (
                  <Pencil className="w-5 h-5 text-emerald-600" />
                ) : (
                  <PackageCheck className="w-5 h-5 text-emerald-600" />
                )}
                <div>
                  <h3 className="text-sm font-bold text-slate-800">
                    {editingLedgerId !== null ? 'Edit Production Output Entry' : 'Record Production Output'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {editingLedgerId !== null
                      ? 'Output Qty ba TC edit korun • Remaining stock automatic recalculate hobe'
                      : 'Shudhu Output Qty enter korun • System baki shob calculate korbe'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsOutputModalOpen(false);
                  setEditingLedgerId(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleOutputSubmit} className="p-5 space-y-4">
              {/* 1. Select Source Purchase TC */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Purchase TC <span className="text-rose-500">*</span>
                </label>
                <select
                  value={selectedSourceTc}
                  onChange={(e) => setSelectedSourceTc(e.target.value)}
                  required
                  className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
                >
                  {purchaseLedger.map((item) => (
                    <option key={item.tcNo} value={item.tcNo}>
                      TC {item.tcNo} ({item.standard}) &bull; Stock: {fmt(item.currentBalance)} Kg
                    </option>
                  ))}
                </select>
                <div className="flex justify-between items-center text-[11px] mt-1 font-mono">
                  <span className="text-slate-500">Available Stock:</span>
                  <span className="font-bold text-emerald-700">
                    {fmt(liveCalc.currentStock)} Kg
                  </span>
                </div>
              </div>

              {/* 2. Primary Required Field: Output Qty */}
              <div className="bg-emerald-50/70 p-3.5 rounded-xl border border-emerald-200">
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  Output Qty (Net weight in Kgs) <span className="text-rose-500">*</span>
                  <span className="text-[11px] font-normal text-emerald-700 ml-1">
                    (Shipped / Produced Finished Goods)
                  </span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="e.g. 898.66"
                  value={userOutputQty}
                  onChange={(e) => setUserOutputQty(e.target.value)}
                  className="w-full text-base font-bold py-2 px-3 rounded-lg border border-emerald-300 bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono text-slate-900"
                />
              </div>

              {/* Live Calculation Feedback Box */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                  <span>Automated Formula Calculation</span>
                  <span className="text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded text-[10px] font-semibold">
                    Loss @ {lossRate.toFixed(1)}%
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-white p-2 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-500 font-medium">
                      Input Used (Output / {((100 - lossRate) / 100).toFixed(2)})
                    </span>
                    <div className="text-sm font-bold text-amber-700 font-mono mt-0.5">
                      {fmt(liveCalc.inputQty)} Kg
                    </div>
                  </div>
                  <div className="bg-white p-2 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-500 font-medium">
                      Process Loss {lossRate.toFixed(0)}% (Input - Output)
                    </span>
                    <div className="text-sm font-bold text-rose-600 font-mono mt-0.5">
                      {fmt(liveCalc.lossQty)} Kg
                    </div>
                  </div>
                  <div className="bg-white p-2 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-500 font-medium">
                      Sold Qty (= Output)
                    </span>
                    <div className="text-sm font-bold text-slate-800 font-mono mt-0.5">
                      {fmt(liveCalc.soldQty)} Kg
                    </div>
                  </div>
                  <div className="bg-white p-2 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-500 font-medium">
                      Remaining Raw Stock
                    </span>
                    <div className="text-sm font-bold text-emerald-700 font-mono mt-0.5">
                      {fmt(liveCalc.remainingStock)} Kg
                    </div>
                  </div>
                </div>

                {/* Over-Allocation Warning */}
                {liveCalc.isOverAllocated && (
                  <div className="text-rose-700 text-xs font-semibold bg-rose-50 border border-rose-200 p-2.5 rounded-lg flex items-center space-x-2">
                    <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>
                      Insufficient Stock! Calculated input exceeds available purchase stock.
                    </span>
                  </div>
                )}
              </div>

              {/* 3. Sold TC Details & Pending Toggle */}
              <div className="space-y-3 pt-1">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Sold TC Number
                    </label>
                    <span className="text-[10px] text-amber-700 font-medium bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                      Faka rakhle automatic "Pending TC"-te jabe
                    </span>
                  </div>
                  {/* Database TC Quick Selector */}
                  {availableDatabaseTcs.length > 0 && (
                    <div className="mb-2">
                      <label className="block text-[11px] font-medium text-emerald-800 mb-0.5">
                        Database Theke Select Korun ({availableDatabaseTcs.length} TCs):
                      </label>
                      <select
                        value={userSoldTC}
                        onChange={(e) => {
                          const val = e.target.value;
                          setUserSoldTC(val);
                          const found = availableDatabaseTcs.find((t) => t.tcNumber === val);
                          if (found && found.invoiceNumber && !userLotRef) {
                            setUserLotRef(found.invoiceNumber);
                          }
                        }}
                        className="w-full text-xs py-1.5 px-2.5 rounded-lg border border-emerald-300 bg-emerald-50/70 text-emerald-900 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      >
                        <option value="">-- Choose from Database TC List (or type below) --</option>
                        {availableDatabaseTcs.map((item) => (
                          <option key={item.tcNumber} value={item.tcNumber}>
                            {item.tcNumber} {item.buyer ? `— ${item.buyer}` : ''} {item.invoiceNumber ? `(${item.invoiceNumber})` : ''} [{item.standard}]
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <input
                        type="text"
                        list="database-sold-tc-list"
                        placeholder="e.g. CUC-04754082 (Select above or type)"
                        value={userSoldTC}
                        onChange={(e) => {
                          const val = e.target.value;
                          setUserSoldTC(val);
                          const found = availableDatabaseTcs.find(
                            (t) => t.tcNumber.toLowerCase() === val.toLowerCase()
                          );
                          if (found && found.invoiceNumber && !userLotRef) {
                            setUserLotRef(found.invoiceNumber);
                          }
                        }}
                        className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
                      />
                    </div>
                    <div>
                      <select
                        aria-label="Sold TC Standard"
                        value={userSoldStandard}
                        onChange={(e) => setUserSoldStandard(e.target.value as 'RCS' | 'GRS')}
                        className="w-full text-xs py-2 px-2.5 rounded-lg border border-slate-300 bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none font-semibold"
                        title="Name of Standard for Sold TC"
                      >
                        <option value="RCS">RCS</option>
                        <option value="GRS">GRS</option>
                      </select>
                    </div>
                  </div>
                  <datalist id="database-sold-tc-list">
                    {availableDatabaseTcs.map((t) => (
                      <option key={t.tcNumber} value={t.tcNumber}>
                        {t.tcNumber} - {t.buyer || t.customer || ''} {t.invoiceNumber ? `(${t.invoiceNumber})` : ''} [{t.standard}]
                      </option>
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Invoice / Delivery Lot Ref
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. INV-2026-091"
                    value={userLotRef}
                    onChange={(e) => setUserLotRef(e.target.value)}
                    className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsOutputModalOpen(false);
                    setEditingLedgerId(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={liveCalc.isOverAllocated || liveCalc.outputQty <= 0}
                  className={`px-4 py-2 text-xs font-semibold text-white rounded-lg shadow-xs transition-colors cursor-pointer ${
                    liveCalc.isOverAllocated || liveCalc.outputQty <= 0
                      ? 'bg-slate-400 cursor-not-allowed'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {editingLedgerId !== null ? 'Update Entry' : 'Save & Deduct Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* Modal 3: Quick Assign / Update Sold TC Number                              */}
      {/* ========================================================================= */}
      {isAssignModalOpen && assigningRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full shadow-2xl border border-slate-200 overflow-hidden transform transition-all animate-in fade-in duration-150">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center space-x-2">
                <BadgeCheck className="w-5 h-5 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-800">Assign Sold TC Number</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAssignModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAssignTCSubmit} className="p-5 space-y-4">
              <div>
                <div className="text-xs text-slate-600 mb-2">
                  Output Qty:{' '}
                  <strong className="font-mono text-slate-900">
                    {fmt(assigningRow.outputQty)} Kg ({assigningRow.standard})
                  </strong>
                </div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select or Enter Issued Sold TC Number <span className="text-rose-500">*</span>
                </label>

                {/* Database TC Quick Selector */}
                {availableDatabaseTcs.length > 0 && (
                  <div className="mb-2">
                    <label className="block text-[11px] font-medium text-emerald-800 mb-0.5">
                      Database Theke Select Korun ({availableDatabaseTcs.length} TCs):
                    </label>
                    <select
                      value={assignSoldTcInput}
                      onChange={(e) => setAssignSoldTcInput(e.target.value)}
                      className="w-full text-xs py-1.5 px-2.5 rounded-lg border border-emerald-300 bg-emerald-50/70 text-emerald-900 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    >
                      <option value="">-- Choose from Database TC List (or type below) --</option>
                      {availableDatabaseTcs.map((item) => (
                        <option key={item.tcNumber} value={item.tcNumber}>
                          {item.tcNumber} {item.buyer ? `— ${item.buyer}` : ''} {item.invoiceNumber ? `(${item.invoiceNumber})` : ''} [{item.standard}]
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <input
                      type="text"
                      required
                      list="assign-database-sold-tc-list"
                      placeholder="e.g. CUC-04754082"
                      value={assignSoldTcInput}
                      onChange={(e) => setAssignSoldTcInput(e.target.value)}
                      className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
                    />
                  </div>
                  <div>
                    <select
                      aria-label="Assign Sold TC Standard"
                      value={assignSoldStandard}
                      onChange={(e) => setAssignSoldStandard(e.target.value as 'RCS' | 'GRS')}
                      className="w-full text-xs py-2 px-2.5 rounded-lg border border-slate-300 bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none font-semibold"
                    >
                      <option value="RCS">RCS</option>
                      <option value="GRS">GRS</option>
                    </select>
                  </div>
                </div>
                <datalist id="assign-database-sold-tc-list">
                  {availableDatabaseTcs.map((t) => (
                    <option key={t.tcNumber} value={t.tcNumber}>
                      {t.tcNumber} - {t.buyer || t.customer || ''} {t.invoiceNumber ? `(${t.invoiceNumber})` : ''} [{t.standard}]
                    </option>
                  ))}
                </datalist>
                <p className="text-[11px] text-slate-500 mt-1.5">
                  TC number assign korle "Sold but not applied" column-ti automatic{' '}
                  <strong>0</strong> hoye jabe ebong status <strong>Certified</strong> hobe।
                </p>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAssignModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs cursor-pointer"
                >
                  Update TC
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* Toast Notification                                                        */}
      {/* ========================================================================= */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 transform transition-all duration-300 px-4 py-3 rounded-xl shadow-xl flex items-center space-x-3 text-xs border ${
            toast.isError
              ? 'bg-rose-900 text-white border-rose-700'
              : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          {toast.isError ? (
            <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
          ) : (
            <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span className="font-medium">{toast.msg}</span>
        </div>
      )}
    </div>
  );
};
