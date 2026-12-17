import React, { useState, useMemo, useRef } from 'react';
import {
  PIData,
  TCStatus,
  computeAutomatedTcStatus,
  computeActionableWaitingStatus,
  calculatePiAgeDays,
  getDraftToConfirmDays,
  isCancelledStatus,
  isCancelledOrder,
  isCancelledPi,
} from '../types/tc';
import { BatchUpdateModal } from './BatchUpdateModal';
import { DeclarationModal } from './DeclarationModal';
import { ColumnReorderModal } from './ColumnReorderModal';
import {
  DEFAULT_TABLE_COLUMN_ORDERS,
  TableColumnLayout,
  getVisibleColumnIds,
  normalizeTableLayout,
  reorderColumnIds,
  showAllColumnsLayout,
  toggleColumnVisibility,
} from '../utils/tableColumnLayouts';
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  ChevronRight,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  Pin,
  Zap,
  Layers,
  SlidersHorizontal,
  GripVertical,
} from 'lucide-react';

interface PendingAttentionTableProps {
  data: PIData[];
  onSelectPI: (pi: PIData) => void;
  selectedPiId?: string;
  onExport?: () => void;
  onSaveToGoogleSheets?: () => void;
  onBatchUpdatePIs?: (ids: string[], updates: Partial<PIData>) => void;
  isFullPage?: boolean;
  isAdmin?: boolean;
  tableLayout?: TableColumnLayout;
  onUpdateTableLayout?: (next: TableColumnLayout) => void;
  onResetTableLayout?: () => void;
}

type SortField =
  | 'orderDate'
  | 'piAgeDays'
  | 'piNumber'
  | 'invoiceNumber'
  | 'invoiceDate'
  | 'lastChallanNumber'
  | 'model'
  | 'buyer'
  | 'customer'
  | 'contactPerson'
  | 'orderQuantity'
  | 'deliveryQuantity'
  | 'balanceQuantity'
  | 'deliveryStatus'
  | 'tcRequestDate'
  | 'receivedCommercialDocDate'
  | 'draftTcDate'
  | 'draftConfirmationDate'
  | 'draftConfirmDays'
  | 'revisionQty'
  | 'finalTcApplyDate'
  | 'finalTcReceivedDate'
  | 'tcNumber'
  | 'tcStatus';

export type TcMasterColumnId =
  | 'orderDate'
  | 'piAgeDays'
  | 'piNumber'
  | 'invoiceNumber'
  | 'invoiceDate'
  | 'lastChallanNumber'
  | 'model'
  | 'buyer'
  | 'customer'
  | 'contactPerson'
  | 'orderQuantity'
  | 'deliveryQuantity'
  | 'balanceQuantity'
  | 'deliveryStatus'
  | 'tcRequestDate'
  | 'receivedCommercialDocDate'
  | 'draftTcDate'
  | 'draftConfirmationDate'
  | 'draftConfirmDays'
  | 'finalTcApplyDate'
  | 'finalTcReceivedDate'
  | 'tcNumber'
  | 'tcStatus';

export interface TcColumnMeta {
  id: TcMasterColumnId;
  label: string;
  sortField: SortField;
  align?: 'left' | 'center' | 'right';
  title?: string;
}

export const ALL_TC_COLUMNS: TcColumnMeta[] = [
  { id: 'orderDate', label: 'Order Date', sortField: 'orderDate', align: 'left' },
  { id: 'piAgeDays', label: 'Age (Days)', sortField: 'piAgeDays', align: 'center' },
  { id: 'piNumber', label: 'PI No', sortField: 'piNumber', align: 'left' },
  { id: 'invoiceNumber', label: 'Invoice Number', sortField: 'invoiceNumber', align: 'left' },
  { id: 'invoiceDate', label: 'Invoice Date', sortField: 'invoiceDate', align: 'left' },
  { id: 'lastChallanNumber', label: 'Challan No', sortField: 'lastChallanNumber', align: 'left', title: 'Delivery Challan Number from Delivery Report' },
  { id: 'model', label: 'Model', sortField: 'model', align: 'left', title: 'Product Model / Item Model' },
  { id: 'buyer', label: 'Buyer', sortField: 'buyer', align: 'left' },
  { id: 'customer', label: 'Customer', sortField: 'customer', align: 'left' },
  { id: 'contactPerson', label: 'Contact Person', sortField: 'contactPerson', align: 'left' },
  { id: 'orderQuantity', label: 'Order Qty', sortField: 'orderQuantity', align: 'right' },
  { id: 'deliveryQuantity', label: 'Delivery Qty', sortField: 'deliveryQuantity', align: 'right' },
  { id: 'balanceQuantity', label: 'Balance Qty', sortField: 'balanceQuantity', align: 'right' },
  { id: 'deliveryStatus', label: 'Delivery Status', sortField: 'deliveryStatus', align: 'left' },
  { id: 'tcRequestDate', label: 'TC Request Date', sortField: 'tcRequestDate', align: 'left' },
  { id: 'receivedCommercialDocDate', label: 'Rec Comm Doc Date', sortField: 'receivedCommercialDocDate', align: 'left' },
  { id: 'draftTcDate', label: 'Draft TC Date', sortField: 'draftTcDate', align: 'left' },
  { id: 'draftConfirmationDate', label: 'Draft Confirm Date', sortField: 'draftConfirmationDate', align: 'left' },
  { id: 'draftConfirmDays', label: 'Draft Confirm Days', sortField: 'draftConfirmDays', align: 'center', title: 'Days from Draft TC Date until Draft Confirmation Date' },
  { id: 'finalTcApplyDate', label: 'Final TC Apply Date', sortField: 'finalTcApplyDate', align: 'left' },
  { id: 'finalTcReceivedDate', label: 'Final TC Rec Date', sortField: 'finalTcReceivedDate', align: 'left' },
  { id: 'tcNumber', label: 'TC Number', sortField: 'tcNumber', align: 'left' },
  { id: 'tcStatus', label: 'TC Status (Auto)', sortField: 'tcStatus', align: 'left' },
];

const DEFAULT_TC_COLUMN_ORDER: TcMasterColumnId[] = [
  ...(DEFAULT_TABLE_COLUMN_ORDERS.tc_master as TcMasterColumnId[]),
];
const STORAGE_KEY_TC_COLUMNS = 'tc_master_column_order_v2';

export const PendingAttentionTable: React.FC<PendingAttentionTableProps> = ({
  data,
  onSelectPI,
  selectedPiId,
  onExport,
  onSaveToGoogleSheets,
  onBatchUpdatePIs,
  isFullPage = false,
  isAdmin = false,
  tableLayout,
  onUpdateTableLayout,
  onResetTableLayout,
}) => {
  const [viewMode, setViewMode] = useState<'all' | 'not_requested' | 'attention' | 'completed'>('all');
  const [sortField, setSortField] = useState<SortField>('orderDate');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [tableSearch, setTableSearch] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState<boolean>(false);
  const [isDeclarationModalOpen, setIsDeclarationModalOpen] = useState<boolean>(false);
  const [isColumnModalOpen, setIsColumnModalOpen] = useState<boolean>(false);

  // Fallback local column layout when standalone
  const [localLayout, setLocalLayout] = useState<TableColumnLayout>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_TC_COLUMNS);
      if (saved) {
        return normalizeTableLayout(JSON.parse(saved), DEFAULT_TC_COLUMN_ORDER);
      }
    } catch {
      // ignore storage read error
    }
    return { order: [...DEFAULT_TC_COLUMN_ORDER], hidden: [] };
  });

  const activeLayout = useMemo(
    () =>
      tableLayout
        ? normalizeTableLayout(tableLayout, DEFAULT_TC_COLUMN_ORDER)
        : normalizeTableLayout(localLayout, DEFAULT_TC_COLUMN_ORDER),
    [tableLayout, localLayout]
  );

  const columnOrder = activeLayout.order as TcMasterColumnId[];
  const hiddenColumns = activeLayout.hidden;
  const visibleColumns = useMemo(
    () => getVisibleColumnIds(activeLayout, DEFAULT_TC_COLUMN_ORDER) as TcMasterColumnId[],
    [activeLayout]
  );

  const [draggedColId, setDraggedColId] = useState<TcMasterColumnId | null>(null);
  const [dropTargetColId, setDropTargetColId] = useState<TcMasterColumnId | null>(null);

  const tableContainerRef = useRef<HTMLDivElement>(null);

  const applyLayoutUpdate = (nextLayout: TableColumnLayout) => {
    if (!isAdmin) return;
    if (onUpdateTableLayout) {
      onUpdateTableLayout(nextLayout);
    } else {
      setLocalLayout(nextLayout);
      try {
        localStorage.setItem(STORAGE_KEY_TC_COLUMNS, JSON.stringify(nextLayout));
      } catch {
        // ignore storage error
      }
    }
  };

  const handleSetColumnOrder = (newOrder: string[]) => {
    applyLayoutUpdate(reorderColumnIds(activeLayout, newOrder, DEFAULT_TC_COLUMN_ORDER));
  };

  const handleToggleColumnVisibility = (colId: string) => {
    applyLayoutUpdate(toggleColumnVisibility(activeLayout, colId, DEFAULT_TC_COLUMN_ORDER));
  };

  const handleShowAllColumns = () => {
    applyLayoutUpdate(showAllColumnsLayout(activeLayout, DEFAULT_TC_COLUMN_ORDER));
  };

  const handleResetColumnOrder = () => {
    if (!isAdmin) return;
    if (onResetTableLayout) {
      onResetTableLayout();
    } else {
      const def = { order: [...DEFAULT_TC_COLUMN_ORDER], hidden: [] };
      setLocalLayout(def);
      try {
        localStorage.removeItem(STORAGE_KEY_TC_COLUMNS);
      } catch {
        // ignore
      }
    }
  };

  const shiftColumn = (colId: TcMasterColumnId, direction: 'left' | 'right') => {
    if (!isAdmin) return;
    const visIdx = visibleColumns.indexOf(colId);
    if (visIdx === -1) return;
    const targetVisIdx = direction === 'left' ? visIdx - 1 : visIdx + 1;
    if (targetVisIdx < 0 || targetVisIdx >= visibleColumns.length) return;

    const neighborId = visibleColumns[targetVisIdx];
    const srcOrderIdx = columnOrder.indexOf(colId);
    const dstOrderIdx = columnOrder.indexOf(neighborId);
    if (srcOrderIdx === -1 || dstOrderIdx === -1) return;

    const newOrder = [...columnOrder];
    const [moved] = newOrder.splice(srcOrderIdx, 1);
    newOrder.splice(dstOrderIdx, 0, moved);
    handleSetColumnOrder(newOrder);
  };

  const declarationOverdueCount = useMemo(() => {
    const today = new Date().getTime();
    return data.filter((item) => {
      const autoSt = computeAutomatedTcStatus(item);
      const effectiveSt = autoSt !== 'Not Requested' ? autoSt : (item.tcStatus || 'Not Requested');
      if (effectiveSt === 'Final TC Received' || effectiveSt === 'Issued' || item.finalTcReceivedDate) return false;
      if (!item.invoiceDate) return false;
      const dTime = new Date(item.invoiceDate).getTime();
      if (isNaN(dTime)) return false;
      return Math.floor((today - dTime) / (1000 * 60 * 60 * 24)) > 90;
    }).length;
  }, [data]);

  const handleScroll = (direction: 'left' | 'right' | 'start' | 'end') => {
    if (tableContainerRef.current) {
      if (direction === 'start') {
        tableContainerRef.current.scrollTo({ left: 0, behavior: 'smooth' });
      } else if (direction === 'end') {
        tableContainerRef.current.scrollTo({
          left: tableContainerRef.current.scrollWidth,
          behavior: 'smooth',
        });
      } else {
        const offset = direction === 'left' ? -380 : 380;
        tableContainerRef.current.scrollBy({ left: offset, behavior: 'smooth' });
      }
    }
  };

  // Status Badge Renderer strictly based on actionable waiting stage & automated status:
  const renderStatusBadge = (status: TCStatus, item?: PIData) => {
    if (item) {
      const actionable = computeActionableWaitingStatus(item);
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs text-[11px] font-bold border shadow-2xs ${actionable.badgeBg} ${actionable.badgeText} ${actionable.badgeBorder}`}
          title={actionable.actionText}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${actionable.dotColor} shrink-0`} />
          <span>{actionable.statusLabel}</span>
        </span>
      );
    }

    switch (status) {
      case 'Final TC Received':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 shadow-2xs">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
            <span>Final TC Completed</span>
          </span>
        );
      case 'Final TC Applied':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs text-[11px] font-semibold bg-teal-50 text-teal-800 border border-teal-300">
            <span className="w-1.5 h-1.5 rounded-full bg-teal-600 shrink-0" />
            <span>Waiting for Final Release</span>
          </span>
        );
      case 'Draft Confirmed':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs text-[11px] font-semibold bg-purple-50 text-purple-800 border border-purple-300">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-600 shrink-0" />
            <span>Waiting for Final Apply</span>
          </span>
        );
      case 'Draft TC Received':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs text-[11px] font-semibold bg-blue-50 text-blue-800 border border-blue-300">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
            <span>Waiting for Confirmation</span>
          </span>
        );
      case 'Commercial Doc Received':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs text-[11px] font-semibold bg-cyan-50 text-cyan-800 border border-cyan-300">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-600 shrink-0" />
            <span>Waiting for Draft TC</span>
          </span>
        );
      case 'TC Requested':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-300">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600 shrink-0" />
            <span>Waiting for Comm Doc</span>
          </span>
        );
      case 'Overdue':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs text-[11px] font-bold bg-red-50 text-red-700 border border-red-300 animate-pulse">
            <span className="w-1.5 h-1.5 rounded-full bg-red-600 shrink-0" />
            <span>Overdue Alert</span>
          </span>
        );
      case 'Not Requested':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-300">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
            <span>Waiting for TC Request</span>
          </span>
        );
    }
  };

  // Filter based on sub-tab and exclude cancelled records
  const filteredData = useMemo(() => {
    let list = data.filter(
      (item) =>
        !isCancelledOrder(item) &&
        !isCancelledPi(item.piNumber) &&
        !isCancelledStatus(item.orderStatus) &&
        !isCancelledStatus(item.deliveryStatus) &&
        !isCancelledStatus(item.tcStatus)
    );

    if (viewMode === 'not_requested') {
      list = list.filter((item) => computeAutomatedTcStatus(item) === 'Not Requested');
    } else if (viewMode === 'attention') {
      list = list.filter((item) => {
        const auto = computeAutomatedTcStatus(item);
        return auto !== 'Not Requested' && auto !== 'Final TC Received';
      });
    } else if (viewMode === 'completed') {
      list = list.filter((item) => computeAutomatedTcStatus(item) === 'Final TC Received');
    }

    if (tableSearch.trim()) {
      const q = tableSearch.toLowerCase().trim();
      list = list.filter(
        (i) =>
          (i.piNumber && i.piNumber.toLowerCase().includes(q)) ||
          (i.invoiceNumber && i.invoiceNumber.toLowerCase().includes(q)) ||
          (i.lastChallanNumber && i.lastChallanNumber.toLowerCase().includes(q)) ||
          (i.allChallanNumbers && i.allChallanNumbers.some((c) => c.toLowerCase().includes(q))) ||
          (i.model && i.model.toLowerCase().includes(q)) ||
          (i.productDescription && i.productDescription.toLowerCase().includes(q)) ||
          (i.tcNumber && i.tcNumber.toLowerCase().includes(q)) ||
          (i.buyer && i.buyer.toLowerCase().includes(q)) ||
          (i.customer && i.customer.toLowerCase().includes(q)) ||
          (i.contactPerson && i.contactPerson.toLowerCase().includes(q)) ||
          (i.standard && i.standard.toLowerCase().includes(q)) ||
          (i.deliveryStatus && i.deliveryStatus.toLowerCase().includes(q)) ||
          (i.orderDate && i.orderDate.toLowerCase().includes(q)) ||
          (i.tcRequestDate && i.tcRequestDate.toLowerCase().includes(q)) ||
          (i.receivedCommercialDocDate && i.receivedCommercialDocDate.toLowerCase().includes(q)) ||
          (i.draftTcDate && i.draftTcDate.toLowerCase().includes(q)) ||
          (i.draftConfirmationDate && i.draftConfirmationDate.toLowerCase().includes(q)) ||
          (i.finalTcApplyDate && i.finalTcApplyDate.toLowerCase().includes(q)) ||
          (i.finalTcReceivedDate && i.finalTcReceivedDate.toLowerCase().includes(q)) ||
          computeAutomatedTcStatus(i).toLowerCase().includes(q)
      );
    }

    // Sort
    list.sort((a, b) => {
      const getQty = (item: PIData, type: 'order' | 'deliv' | 'bal') => {
        const rawO = item.orderQuantity ?? item.quantityPcs ?? 0;
        let orderQ = rawO <= 1 ? 0 : rawO;
        const delivQ =
          orderQ === 0
            ? 0
            : item.deliveryQuantity !== undefined && item.deliveryQuantity > 1
            ? item.deliveryQuantity
            : item.deliveryStatus === 'Delivered'
            ? orderQ
            : item.deliveryStatus === 'In Transit'
            ? Math.floor(orderQ * 0.8)
            : 0;
        if (orderQ > 0 && orderQ - delivQ === 1) {
          orderQ = orderQ - 1;
        }
        const balQ = Math.max(0, orderQ - delivQ);
        if (type === 'order') return orderQ;
        if (type === 'deliv') return delivQ;
        return balQ;
      };

      let valA: any = a[sortField as keyof PIData] ?? '';
      let valB: any = b[sortField as keyof PIData] ?? '';

      if (sortField === 'piAgeDays') {
        valA = calculatePiAgeDays(a.orderDate, a.piAgeDays);
        valB = calculatePiAgeDays(b.orderDate, b.piAgeDays);
      } else if (sortField === 'orderQuantity') {
        valA = getQty(a, 'order');
        valB = getQty(b, 'order');
      } else if (sortField === 'deliveryQuantity') {
        valA = getQty(a, 'deliv');
        valB = getQty(b, 'deliv');
      } else if (sortField === 'balanceQuantity') {
        valA = getQty(a, 'bal');
        valB = getQty(b, 'bal');
      } else if (sortField === 'draftConfirmDays' || sortField === 'revisionQty') {
        valA = getDraftToConfirmDays(a).days ?? -1;
        valB = getDraftToConfirmDays(b).days ?? -1;
      } else if (sortField === 'tcStatus') {
        valA = computeAutomatedTcStatus(a);
        valB = computeAutomatedTcStatus(b);
      }

      if (typeof valA === 'string') {
        valA = valA.toLowerCase();
        valB = valB.toLowerCase();
      }

      if (valA < valB) return sortAsc ? -1 : 1;
      if (valA > valB) return sortAsc ? 1 : -1;
      return 0;
    });

    return list;
  }, [data, viewMode, tableSearch, sortField, sortAsc]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const completedCount = data.filter((d) => {
    const auto = computeAutomatedTcStatus(d);
    const st = auto !== 'Not Requested' ? auto : d.tcStatus;
    return st === 'Final TC Received' || st === 'Issued';
  }).length;

  const inProgressCount = data.length - completedCount;

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-60" />;
    }
    return sortAsc ? (
      <ArrowUp className="w-3 h-3 text-[#1e3a8a] font-bold" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[#1e3a8a] font-bold" />
    );
  };

  const allFilteredIds = useMemo(() => filteredData.map((p) => p.id), [filteredData]);
  const isAllSelected = allFilteredIds.length > 0 && allFilteredIds.every((id) => selectedIds.includes(id));

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(allFilteredIds);
    }
  };

  const toggleSelectRow = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const renderColumnCell = (colId: TcMasterColumnId, pi: PIData, idx: number) => {
    const rawOrderQ = pi.orderQuantity ?? pi.quantityPcs ?? 0;
    let orderQ = rawOrderQ <= 1 ? 0 : rawOrderQ;
    const delivQ =
      orderQ === 0
        ? 0
        : pi.deliveryQuantity !== undefined && pi.deliveryQuantity > 1
        ? pi.deliveryQuantity
        : pi.deliveryStatus === 'Delivered'
        ? orderQ
        : pi.deliveryStatus === 'In Transit'
        ? Math.floor(orderQ * 0.8)
        : 0;
    if (orderQ > 0 && orderQ - delivQ === 1) {
      orderQ = orderQ - 1;
    }
    const balQ = Math.max(0, orderQ - delivQ);
    const ageDays = calculatePiAgeDays(pi.orderDate, pi.piAgeDays);
    const confirmInfo = getDraftToConfirmDays(pi);
    const autoStatus = computeAutomatedTcStatus(pi);
    const currentStatus = autoStatus !== 'Not Requested' ? autoStatus : (pi.tcStatus || 'Not Requested');

    switch (colId) {
      case 'orderDate':
        return (
          <td key={colId} className="py-1.5 px-2.5 font-mono text-[11px] whitespace-nowrap text-slate-700 border-r border-slate-100">
            {pi.orderDate || '-'}
          </td>
        );
      case 'piAgeDays':
        return (
          <td key={colId} className="py-1.5 px-2.5 text-center font-mono text-[11px] whitespace-nowrap text-slate-600 border-r border-slate-100">
            {ageDays}d
          </td>
        );
      case 'piNumber':
        return (
          <td key={colId} className="py-1.5 px-2.5 font-bold font-mono text-blue-700 whitespace-nowrap border-r border-slate-100">
            {pi.piNumber}
          </td>
        );
      case 'invoiceNumber':
        return (
          <td key={colId} className="py-1.5 px-2.5 font-mono text-[11px] whitespace-nowrap text-slate-700 border-r border-slate-100">
            {pi.invoiceNumber || '-'}
          </td>
        );
      case 'invoiceDate':
        return (
          <td key={colId} className="py-1.5 px-2.5 font-mono text-[11px] whitespace-nowrap text-slate-600 border-r border-slate-100">
            {pi.invoiceDate || '-'}
          </td>
        );
      case 'lastChallanNumber':
        return (
          <td key={colId} className="py-1.5 px-2.5 font-mono text-[11px] whitespace-nowrap text-slate-600 border-r border-slate-100">
            {pi.lastChallanNumber || (pi.allChallanNumbers && pi.allChallanNumbers[0]) || '-'}
          </td>
        );
      case 'model':
        return (
          <td key={colId} className="py-1.5 px-2.5 text-[11px] max-w-[140px] truncate text-slate-700 border-r border-slate-100" title={pi.model || pi.productDescription}>
            {pi.model || pi.productDescription || '-'}
          </td>
        );
      case 'buyer':
        return (
          <td key={colId} className="py-1.5 px-2.5 font-semibold text-slate-900 whitespace-nowrap border-r border-slate-100">
            {pi.buyer || '-'}
          </td>
        );
      case 'customer':
        return (
          <td key={colId} className="py-1.5 px-2.5 text-slate-600 whitespace-nowrap text-[11px] border-r border-slate-100">
            {pi.customer || '-'}
          </td>
        );
      case 'contactPerson':
        return (
          <td key={colId} className="py-1.5 px-2.5 text-slate-600 whitespace-nowrap text-[11px] border-r border-slate-100">
            {pi.contactPerson || '-'}
          </td>
        );
      case 'orderQuantity':
        return (
          <td key={colId} className="py-1.5 px-2.5 text-right font-mono text-slate-900 font-semibold border-r border-slate-100">
            {orderQ.toLocaleString()}
          </td>
        );
      case 'deliveryQuantity':
        return (
          <td key={colId} className="py-1.5 px-2.5 text-right font-mono text-emerald-700 border-r border-slate-100">
            {delivQ.toLocaleString()}
          </td>
        );
      case 'balanceQuantity':
        return (
          <td key={colId} className="py-1.5 px-2.5 text-right font-mono text-amber-700 border-r border-slate-100">
            {balQ.toLocaleString()}
          </td>
        );
      case 'deliveryStatus':
        return (
          <td key={colId} className="py-1.5 px-2.5 text-[11px] whitespace-nowrap text-slate-700 border-r border-slate-100">
            {pi.deliveryStatus || '-'}
          </td>
        );
      case 'tcRequestDate':
        return (
          <td key={colId} className="py-1.5 px-2.5 font-mono text-[11px] whitespace-nowrap text-slate-600 border-r border-slate-100">
            {pi.tcRequestDate || '-'}
          </td>
        );
      case 'receivedCommercialDocDate':
        return (
          <td key={colId} className="py-1.5 px-2.5 font-mono text-[11px] whitespace-nowrap text-slate-600 border-r border-slate-100">
            {pi.receivedCommercialDocDate || '-'}
          </td>
        );
      case 'draftTcDate':
        return (
          <td key={colId} className="py-1.5 px-2.5 font-mono text-[11px] whitespace-nowrap text-slate-600 border-r border-slate-100">
            {pi.draftTcDate || '-'}
          </td>
        );
      case 'draftConfirmationDate':
        return (
          <td key={colId} className="py-1.5 px-2.5 font-mono text-[11px] whitespace-nowrap text-slate-600 border-r border-slate-100">
            {pi.draftConfirmationDate || '-'}
          </td>
        );
      case 'draftConfirmDays':
        return (
          <td key={colId} className="py-1.5 px-2.5 text-center font-mono text-[11px] whitespace-nowrap text-amber-700 border-r border-slate-100">
            {confirmInfo.label}
          </td>
        );
      case 'finalTcApplyDate':
        return (
          <td key={colId} className="py-1.5 px-2.5 font-mono text-[11px] whitespace-nowrap text-slate-600 border-r border-slate-100">
            {pi.finalTcApplyDate || '-'}
          </td>
        );
      case 'finalTcReceivedDate':
        return (
          <td key={colId} className="py-1.5 px-2.5 font-mono text-[11px] whitespace-nowrap text-slate-600 border-r border-slate-100">
            {pi.finalTcReceivedDate || '-'}
          </td>
        );
      case 'tcNumber':
        return (
          <td key={colId} className="py-1.5 px-2.5 font-mono text-[11px] font-semibold text-blue-900 whitespace-nowrap border-r border-slate-100">
            {pi.tcNumber || '-'}
          </td>
        );
      case 'tcStatus':
        return (
          <td key={colId} className="py-1.5 px-2.5 whitespace-nowrap border-r border-slate-100">
            {renderStatusBadge(currentStatus, pi)}
          </td>
        );
      default:
        return (
          <td key={colId} className="py-1.5 px-2.5 text-slate-600 border-r border-slate-100">
            -
          </td>
        );
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-sm shadow-xs overflow-hidden">
      {/* Batch Action Floating Header when rows selected */}
      {selectedIds.length > 0 && (
        <div className="bg-[#0b1b3d] text-white px-4 py-2 border-b border-blue-400/30 flex items-center justify-between gap-3 text-xs font-mono animate-fadeIn">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-bold text-blue-100 text-xs">
              ⚡ {selectedIds.length} PIs Selected
            </span>
            <span className="text-slate-400 text-[11px] hidden sm:inline">
              (Apply same Invoice Number or TC Dates at once)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsBatchModalOpen(true)}
              className="px-3.5 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-[11px] uppercase tracking-wider rounded-xs transition-all cursor-pointer shadow-sm flex items-center gap-1.5"
            >
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span>Batch Update ({selectedIds.length} PIs)</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-slate-300 hover:text-white px-2 py-1 text-xs font-sans hover:bg-white/10 rounded-xs transition-colors cursor-pointer"
            >
              Clear Selection
            </button>
          </div>
        </div>
      )}

      {/* Table Sub-Header Controls */}
      <div className="px-2.5 py-1.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
        {/* Left: View Tabs */}
        <div className="flex flex-wrap items-center gap-1 bg-slate-200/70 p-0.5 rounded-sm">
          <button
            type="button"
            onClick={() => setViewMode('all')}
            className={`px-2 py-0.5 text-xs font-semibold rounded-xs transition-colors cursor-pointer flex items-center gap-1 ${
              viewMode === 'all'
                ? 'bg-white text-[#0b1b3d] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>All PIs</span>
            <span className="font-mono text-[10px] bg-slate-100 text-slate-800 px-1 rounded-xs">
              {data.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('attention')}
            className={`px-2 py-0.5 text-xs font-semibold rounded-xs transition-colors cursor-pointer flex items-center gap-1 ${
              viewMode === 'attention'
                ? 'bg-white text-[#0b1b3d] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-3 h-3 text-amber-600" />
            <span>TC In Progress</span>
            <span className="font-mono text-[10px] bg-amber-100 text-amber-900 px-1 rounded-xs">
              {inProgressCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('completed')}
            className={`px-2 py-0.5 text-xs font-semibold rounded-xs transition-colors cursor-pointer flex items-center gap-1 ${
              viewMode === 'completed'
                ? 'bg-white text-[#0b1b3d] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            <span>Final TC Received</span>
            <span className="font-mono text-[10px] bg-emerald-100 text-emerald-900 px-1 rounded-xs">
              {completedCount}
            </span>
          </button>
        </div>

        {/* Right Controls: Scroll Bar Helpers + Search + Export (Always visible) */}
        <div className="flex flex-wrap items-center gap-1.5 grow sm:grow-0 justify-end ml-auto">
          {/* Scroll Navigation Toolbar */}
          <div className="flex items-center gap-0.5 bg-white border border-slate-300 rounded-sm p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => handleScroll('start')}
              className="p-0.5 text-slate-600 hover:text-[#0b1b3d] hover:bg-slate-100 rounded-xs transition-colors cursor-pointer"
              title="Scroll to Start (Left)"
            >
              <ChevronsLeft className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => handleScroll('left')}
              className="p-0.5 text-slate-600 hover:text-[#0b1b3d] hover:bg-slate-100 rounded-xs transition-colors cursor-pointer flex items-center gap-0.5 text-[10px] font-semibold px-1"
              title="Scroll Left"
            >
              <ChevronLeft className="w-3 h-3" />
              <span className="hidden xl:inline">Scroll Left</span>
            </button>
            <div className="h-3 w-px bg-slate-200 mx-0.5" />
            <button
              type="button"
              onClick={() => handleScroll('right')}
              className="p-0.5 text-slate-600 hover:text-[#0b1b3d] hover:bg-slate-100 rounded-xs transition-colors cursor-pointer flex items-center gap-0.5 text-[10px] font-semibold px-1"
              title="Scroll Right"
            >
              <span className="hidden xl:inline">Scroll Right</span>
              <ChevronRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => handleScroll('end')}
              className="p-0.5 text-slate-600 hover:text-[#0b1b3d] hover:bg-slate-100 rounded-xs transition-colors cursor-pointer"
              title="Scroll to End (Right / TC Status)"
            >
              <ChevronsRight className="w-3 h-3" />
            </button>
          </div>

          {/* In-Table Search */}
          <div className="relative">
            <input
              type="text"
              placeholder="Search PI, Inv #, TC #..."
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              className="py-0.5 px-2 text-xs bg-white border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d] w-36 sm:w-44"
            />
            {tableSearch && (
              <button
                type="button"
                onClick={() => setTableSearch('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
              >
                ✕
              </button>
            )}
          </div>

          {/* Declaration 90D/180D Analysis Modal Opener */}
          <button
            type="button"
            onClick={() => setIsDeclarationModalOpen(true)}
            className="flex items-center gap-1 px-2 py-0.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-300 rounded-sm shadow-2xs transition-colors cursor-pointer"
            title="Open 90 & 180 Days Over Orders in Dedicated Modal View"
          >
            <Layers className="w-3 h-3 text-blue-700" />
            <span>90D/180D Modal</span>
            {declarationOverdueCount > 0 && (
              <span className="font-mono text-[9px] bg-red-600 text-white font-bold px-1 py-0.2 rounded-full">
                {declarationOverdueCount}
              </span>
            )}
          </button>

          {/* Admin-Only Columns Configure Modal Button */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setIsColumnModalOpen(true)}
              className="flex items-center gap-1 px-2 py-0.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-sm shadow-2xs transition-colors cursor-pointer"
              title="Show, hide, or reorder table columns (Admin only)"
            >
              <SlidersHorizontal className="w-3 h-3 text-blue-900" />
              <span>Columns</span>
              {hiddenColumns.length > 0 && (
                <span className="font-mono text-[9px] bg-blue-100 text-blue-900 font-bold px-1 rounded-xs">
                  {visibleColumns.length}/{ALL_TC_COLUMNS.length}
                </span>
              )}
            </button>
          )}

          {onSaveToGoogleSheets && (
            <button
              type="button"
              onClick={onSaveToGoogleSheets}
              className="flex items-center gap-1 px-2 py-0.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-sm shadow-2xs transition-colors cursor-pointer"
              title="Save & Sync to Google Sheets"
            >
              <FileSpreadsheet className="w-3 h-3 text-emerald-700" />
              <span className="hidden sm:inline">Google Sheets</span>
            </button>
          )}

          {onExport && (
            <button
              type="button"
              onClick={onExport}
              className="flex items-center gap-1 px-1.5 py-0.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-sm transition-colors cursor-pointer"
              title="Export CSV"
            >
              <span>CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Table View with Scrollbar & Frozen Headers + Reorderable Columns */}
      <div
        ref={tableContainerRef}
        className={`overflow-x-auto overflow-y-auto table-scrollbar relative border-b border-slate-200 ${
          isFullPage
            ? 'h-[calc(100vh-215px)] max-h-[calc(100vh-215px)] min-h-[420px]'
            : 'max-h-[calc(100vh-220px)] min-h-[460px]'
        }`}
      >
        <table
          className={`w-full text-left border-collapse ${
            visibleColumns.length > 14
              ? 'min-w-[1620px]'
              : visibleColumns.length > 8
              ? 'min-w-[1040px]'
              : 'min-w-full'
          }`}
        >
          <thead className="sticky top-0 z-30 shadow-[0_2px_4px_rgba(0,0,0,0.15)]">
            <tr className="bg-[#0b1b3d] text-white text-[10px] font-bold uppercase tracking-wider select-none">
              {/* 0. CHECKBOX - FROZEN TOP & LEFT */}
              <th className="py-1.5 px-2 text-center border-r border-[#1a386b] whitespace-nowrap sticky top-0 left-0 z-40 bg-[#0b1b3d] w-9 shadow-[2px_2px_4px_-1px_rgba(0,0,0,0.25)]">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={toggleSelectAll}
                  className="w-3.5 h-3.5 accent-blue-500 rounded-xs cursor-pointer"
                  title={isAllSelected ? 'Deselect All' : 'Select All Filtered PIs'}
                />
              </th>

              {/* DYNAMIC VISIBLE COLUMNS */}
              {visibleColumns.map((colId, index) => {
                const meta = ALL_TC_COLUMNS.find((c) => c.id === colId);
                if (!meta) return null;
                const isDragging = isAdmin && draggedColId === colId;
                const isDropTarget = isAdmin && dropTargetColId === colId;

                return (
                  <th
                    key={colId}
                    draggable={isAdmin}
                    onDragStart={(e) => {
                      if (!isAdmin) return;
                      e.dataTransfer.setData('text/plain', colId);
                      setDraggedColId(colId);
                    }}
                    onDragOver={(e) => {
                      if (!isAdmin) return;
                      e.preventDefault();
                      if (draggedColId && draggedColId !== colId) {
                        setDropTargetColId(colId);
                      }
                    }}
                    onDragLeave={() => {
                      if (!isAdmin) return;
                      if (dropTargetColId === colId) setDropTargetColId(null);
                    }}
                    onDrop={(e) => {
                      if (!isAdmin) return;
                      e.preventDefault();
                      const srcId = (e.dataTransfer.getData('text/plain') || draggedColId) as TcMasterColumnId;
                      if (srcId && srcId !== colId) {
                        const srcIdx = columnOrder.indexOf(srcId);
                        const dropIdx = columnOrder.indexOf(colId);
                        if (srcIdx !== -1 && dropIdx !== -1) {
                          const newOrder = [...columnOrder];
                          const [moved] = newOrder.splice(srcIdx, 1);
                          newOrder.splice(dropIdx, 0, moved);
                          handleSetColumnOrder(newOrder);
                        }
                      }
                      setDraggedColId(null);
                      setDropTargetColId(null);
                    }}
                    onDragEnd={() => {
                      setDraggedColId(null);
                      setDropTargetColId(null);
                    }}
                    className={`py-1.5 px-2.5 hover:bg-[#132c5e] transition-all border-r border-[#1a386b] whitespace-nowrap sticky top-0 z-30 bg-[#0b1b3d] select-none group/col ${
                      isAdmin ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                    } ${
                      meta.align === 'center' ? 'text-center' : meta.align === 'right' ? 'text-right' : 'text-left'
                    } ${
                      isDragging ? 'opacity-30 bg-blue-900/60' : ''
                    } ${
                      isDropTarget ? 'border-l-4 border-l-amber-400 bg-[#132c5e] ring-1 ring-amber-400' : ''
                    }`}
                    title={
                      meta.title ||
                      (isAdmin
                        ? `Click to sort by ${meta.label}. Drag header or click arrows to reorder.`
                        : `Click to sort by ${meta.label}`)
                    }
                  >
                    <div
                      className={`flex items-center gap-1 ${
                        meta.align === 'center' ? 'justify-center' : meta.align === 'right' ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {/* Admin-Only Quick Shift Arrows on Hover */}
                      {isAdmin && (
                        <div className="opacity-0 group-hover/col:opacity-100 flex items-center transition-opacity shrink-0 mr-0.5">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              shiftColumn(colId, 'left');
                            }}
                            aria-label={`Move ${meta.label} left`}
                            className="p-0.5 hover:bg-white/20 text-amber-300 disabled:opacity-20 rounded cursor-pointer"
                            title="Move Left"
                          >
                            <ChevronLeft className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={index === visibleColumns.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              shiftColumn(colId, 'right');
                            }}
                            aria-label={`Move ${meta.label} right`}
                            className="p-0.5 hover:bg-white/20 text-amber-300 disabled:opacity-20 rounded cursor-pointer"
                            title="Move Right"
                          >
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        </div>
                      )}

                      <span
                        onClick={() => handleSort(meta.sortField)}
                        className="cursor-pointer font-bold hover:text-blue-200"
                      >
                        {meta.label}
                      </span>
                      <span onClick={() => handleSort(meta.sortField)} className="cursor-pointer">
                        {renderSortIcon(meta.sortField)}
                      </span>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 text-xs">
            {filteredData.length === 0 ? (
              <tr>
                <td colSpan={visibleColumns.length + 1} className="py-8 text-center text-slate-500 bg-slate-50/50">
                  <div className="flex flex-col items-center justify-center gap-1">
                    <CheckCircle2 className="w-6 h-6 text-slate-400" />
                    <span className="font-semibold text-slate-700">No PIs match the selected view criteria</span>
                    <span className="text-[11px] text-slate-400">Try adjusting your filters above</span>
                  </div>
                </td>
              </tr>
            ) : (
              filteredData.map((pi, idx) => {
                const isSelected = selectedPiId === pi.id;
                const isBatchSelected = selectedIds.includes(pi.id);
                const autoStatus = computeAutomatedTcStatus(pi);
                const currentStatus = autoStatus !== 'Not Requested' ? autoStatus : (pi.tcStatus || 'Not Requested');
                const isFinalReceived = Boolean(
                  (pi.finalTcReceivedDate && pi.finalTcReceivedDate.trim() !== '') ||
                  currentStatus === 'Final TC Received' ||
                  currentStatus === 'Issued'
                );

                return (
                  <tr
                    key={pi.id}
                    onClick={() => onSelectPI(pi)}
                    className={`transition-colors cursor-pointer group ${
                      isBatchSelected
                        ? 'bg-blue-100/80 hover:bg-blue-100 font-medium'
                        : isSelected
                        ? 'bg-blue-50/90 hover:bg-blue-100/80 font-medium'
                        : isFinalReceived
                        ? 'bg-emerald-50/60 hover:bg-emerald-100/70'
                        : idx % 2 === 0
                        ? 'bg-white hover:bg-slate-50'
                        : 'bg-[#fafbfc] hover:bg-slate-50'
                    }`}
                  >
                    {/* 0. CHECKBOX - FROZEN LEFT */}
                    <td
                      className={`py-1.5 px-2 text-center border-r border-slate-100 sticky left-0 z-10 w-9 shadow-[2px_0_4px_-1px_rgba(0,0,0,0.06)] ${
                        isBatchSelected
                          ? 'bg-blue-100'
                          : isSelected
                          ? 'bg-blue-50'
                          : isFinalReceived
                          ? 'bg-[#ecfdf5]'
                          : idx % 2 === 0
                          ? 'bg-white'
                          : 'bg-[#fafbfc]'
                      }`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={isBatchSelected}
                        onChange={(e) => toggleSelectRow(pi.id, e as any)}
                        className="w-3.5 h-3.5 accent-[#0b1b3d] rounded-xs cursor-pointer"
                      />
                    </td>

                    {/* DYNAMIC VISIBLE ROW CELLS */}
                    {visibleColumns.map((colId) => renderColumnCell(colId, pi, idx))}
                  </tr>
                );
              })
            )}
          </tbody>
          {filteredData.length > 0 && (() => {
            const totals = filteredData.reduce(
              (acc, item) => {
                const rawOrderQ = item.orderQuantity ?? item.quantityPcs ?? 0;
                let orderQ = rawOrderQ <= 1 ? 0 : rawOrderQ;
                const delivQ =
                  orderQ === 0
                    ? 0
                    : item.deliveryQuantity !== undefined && item.deliveryQuantity > 1
                    ? item.deliveryQuantity
                    : item.deliveryStatus === 'Delivered'
                    ? orderQ
                    : item.deliveryStatus === 'In Transit'
                    ? Math.floor(orderQ * 0.8)
                    : 0;

                // Rule: If balance is 1, subtract 1 from order quantity
                if (orderQ > 0 && orderQ - delivQ === 1) {
                  orderQ = orderQ - 1;
                }
                const balQ = Math.max(0, orderQ - delivQ);

                acc.totalOrder += orderQ;
                acc.totalDeliv += delivQ;
                acc.totalBal += balQ;
                acc.totalCost += item.tcCost;
                const confirmInfo = getDraftToConfirmDays(item);
                if (confirmInfo.days !== null) {
                  acc.confirmDaysSum += confirmInfo.days;
                  acc.confirmDaysCount += 1;
                }
                return acc;
              },
              { totalOrder: 0, totalDeliv: 0, totalBal: 0, totalCost: 0, confirmDaysSum: 0, confirmDaysCount: 0 }
            );
            const avgConfirmDays =
              totals.confirmDaysCount > 0
                ? `${(totals.confirmDaysSum / totals.confirmDaysCount).toFixed(1)}d Avg`
                : '-';

            const metricCols = new Set<TcMasterColumnId>([
              'orderQuantity',
              'deliveryQuantity',
              'balanceQuantity',
              'draftConfirmDays',
              'tcStatus',
            ]);
            const firstMetricIndex = visibleColumns.findIndex((c) => metricCols.has(c));
            const leadingSpan =
              1 + (firstMetricIndex === -1 ? visibleColumns.length : firstMetricIndex);
            const remainingCols =
              firstMetricIndex === -1 ? [] : visibleColumns.slice(firstMetricIndex);

            return (
              <tfoot className="bg-[#0b1b3d] text-white font-mono text-[10px] font-bold border-t-2 border-[#132c5e] sticky bottom-0 z-30 shadow-[0_-2px_6px_rgba(0,0,0,0.25)]">
                <tr>
                  <td
                    colSpan={leadingSpan}
                    className="py-1.5 px-2.5 uppercase tracking-wider text-left border-r border-[#1a386b] sticky bottom-0 left-0 z-40 bg-[#0b1b3d] shadow-[2px_-2px_4px_rgba(0,0,0,0.25)] whitespace-nowrap"
                  >
                    TOTAL SUMMARY ({filteredData.length} PIs)
                  </td>
                  {remainingCols.map((colId, rIdx) => {
                    const isLastCol = rIdx === remainingCols.length - 1;
                    if (colId === 'orderQuantity') {
                      return (
                        <td key={colId} className="py-1.5 px-2.5 text-right tabular-nums text-white border-r border-[#1a386b]">
                          {totals.totalOrder.toLocaleString()}
                        </td>
                      );
                    }
                    if (colId === 'deliveryQuantity') {
                      return (
                        <td key={colId} className="py-1.5 px-2.5 text-right tabular-nums text-emerald-300 border-r border-[#1a386b]">
                          {totals.totalDeliv.toLocaleString()}
                        </td>
                      );
                    }
                    if (colId === 'balanceQuantity') {
                      return (
                        <td key={colId} className="py-1.5 px-2.5 text-right tabular-nums text-amber-300 border-r border-[#1a386b]">
                          {totals.totalBal.toLocaleString()}
                        </td>
                      );
                    }
                    if (colId === 'draftConfirmDays') {
                      return (
                        <td key={colId} className="py-1.5 px-2.5 text-center tabular-nums text-amber-300 border-r border-[#1a386b]">
                          {avgConfirmDays}
                        </td>
                      );
                    }
                    if (colId === 'tcStatus') {
                      return (
                        <td
                          key={colId}
                          className={`py-1.5 px-3 text-right font-mono text-[10px] text-emerald-300 font-bold whitespace-nowrap bg-[#0b1b3d] border-l border-[#1a386b] ${
                            isLastCol
                              ? 'sticky bottom-0 right-0 z-40 shadow-[-6px_-2px_10px_-2px_rgba(0,0,0,0.35)]'
                              : 'border-r border-[#1a386b]'
                          }`}
                        >
                          Live Status Frozen
                        </td>
                      );
                    }
                    return (
                      <td
                        key={colId}
                        className="py-1.5 px-2.5 border-r border-[#1a386b] text-center text-slate-400 font-sans text-[10px]"
                      >
                        -
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            );
          })()}
        </table>
      </div>

      {/* Table Footer Bar */}
      <div className="p-1.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-500 gap-1.5">
        <div className="flex items-center gap-2 text-[10px]">
          <span>Showing <strong className="text-slate-800">{filteredData.length}</strong> records</span>
          <span>·</span>
          <span>
            {visibleColumns.length} of {ALL_TC_COLUMNS.length} columns visible
          </span>
        </div>

        <div className="flex items-center gap-3 font-mono text-[11px]">
          <span>
            Total Order Qty:{' '}
            <strong className="text-slate-900">
              {filteredData
                .reduce((acc, i) => {
                  const rawOrderQ = i.orderQuantity ?? i.quantityPcs ?? 0;
                  let orderQ = rawOrderQ <= 1 ? 0 : rawOrderQ;
                  const delivQ =
                    orderQ === 0
                      ? 0
                      : i.deliveryQuantity !== undefined && i.deliveryQuantity > 1
                      ? i.deliveryQuantity
                      : i.deliveryStatus === 'Delivered'
                      ? orderQ
                      : i.deliveryStatus === 'In Transit'
                      ? Math.floor(orderQ * 0.8)
                      : 0;
                  if (orderQ > 0 && orderQ - delivQ === 1) {
                    orderQ = orderQ - 1;
                  }
                  return acc + orderQ;
                }, 0)
                .toLocaleString()}
            </strong>
          </span>
          <span>·</span>
          <span>
            Total TC Cost:{' '}
            <strong className="text-[#0b1b3d]">
              ${filteredData.reduce((acc, i) => acc + i.tcCost, 0).toLocaleString()} USD
            </strong>
          </span>
        </div>
      </div>

      {/* Batch / Bulk Update Modal */}
      <BatchUpdateModal
        isOpen={isBatchModalOpen}
        onClose={() => setIsBatchModalOpen(false)}
        selectedPIs={data.filter((p) => selectedIds.includes(p.id))}
        onApplyBatchUpdate={(ids, updates) => {
          if (onBatchUpdatePIs) {
            onBatchUpdatePIs(ids, updates);
          }
          setSelectedIds([]);
        }}
      />

      {/* 90 Days & 180 Days Over Declaration Results Modal */}
      <DeclarationModal
        isOpen={isDeclarationModalOpen}
        onClose={() => setIsDeclarationModalOpen(false)}
        data={data}
        onSelectPI={onSelectPI}
      />

      {/* Admin-Only Column Configuration Modal (Show/Hide & Reorder) */}
      {isAdmin && (
        <ColumnReorderModal
          isOpen={isColumnModalOpen}
          onClose={() => setIsColumnModalOpen(false)}
          columns={ALL_TC_COLUMNS.map((c) => ({ id: c.id, label: c.label }))}
          columnOrder={columnOrder}
          hiddenColumns={hiddenColumns}
          onReorder={handleSetColumnOrder}
          onToggleVisibility={handleToggleColumnVisibility}
          onShowAll={handleShowAllColumns}
          onReset={handleResetColumnOrder}
          title="Configure TC Master Columns"
        />
      )}
    </div>
  );
};
