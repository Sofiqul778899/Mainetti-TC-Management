export type TableLayoutKey =
  | 'tc_master'
  | 'commercial_followup'
  | 'cs_followup'
  | 'tc_leadtime';

export const ALLOWED_TABLE_LAYOUT_KEYS: readonly TableLayoutKey[] = [
  'tc_master',
  'commercial_followup',
  'cs_followup',
  'tc_leadtime',
] as const;

export interface TableColumnLayout {
  order: string[];
  hidden: string[];
}

export type GlobalTableLayouts = Partial<Record<TableLayoutKey, TableColumnLayout>>;

export const DEFAULT_TABLE_COLUMN_ORDERS: Record<TableLayoutKey, readonly string[]> = {
  tc_master: [
    'orderDate',
    'piAgeDays',
    'piNumber',
    'invoiceNumber',
    'invoiceDate',
    'lastChallanNumber',
    'model',
    'buyer',
    'customer',
    'contactPerson',
    'orderQuantity',
    'deliveryQuantity',
    'balanceQuantity',
    'deliveryStatus',
    'tcRequestDate',
    'receivedCommercialDocDate',
    'draftTcDate',
    'draftConfirmationDate',
    'draftConfirmDays',
    'finalTcApplyDate',
    'finalTcReceivedDate',
    'tcNumber',
    'tcStatus',
  ],
  commercial_followup: [
    'orderDate',
    'piAgeDays',
    'piNumber',
    'buyer',
    'customer',
    'orderQuantity',
    'deliveryQuantity',
    'deliveryStatus',
    'tcRequestDate',
    'daysPending',
    'receivedCommercialDocDate',
  ],
  cs_followup: [
    'piNumber',
    'tcNumber',
    'buyer',
    'customer',
    'contactPerson',
    'orderQuantity',
    'draftTcDate',
    'daysWaiting',
    'piAgeDays',
    'status',
    'pushAction',
  ],
  tc_leadtime: [
    'orderDate',
    'piNumber',
    'buyer',
    'customer',
    'tcRequestDate',
    'stage1Days',
    'stage2Days',
    'stage3Days',
    'stage4Days',
    'stage5Days',
    'totalLeadDays',
    'signalLevel',
    'tcStatus',
  ],
};

export const GLOBAL_TABLE_LAYOUTS_STORAGE_KEY = 'mainetti_global_table_layouts_v1';

export const LEGACY_TABLE_LAYOUT_STORAGE_KEYS: Record<TableLayoutKey, string> = {
  tc_master: 'tc_master_column_order_v2',
  commercial_followup: 'commercial_followup_column_order_v1',
  cs_followup: 'cs_followup_column_order_v1',
  tc_leadtime: 'tc_leadtime_column_order_v1',
};

export function createDefaultTableLayout(defaultOrder: readonly string[]): TableColumnLayout {
  return {
    order: [...defaultOrder],
    hidden: [],
  };
}

export function normalizeTableLayout(
  raw: unknown,
  defaultOrder: readonly string[]
): TableColumnLayout {
  if (defaultOrder.length === 0) {
    return { order: [], hidden: [] };
  }

  const allowed = new Set(defaultOrder);
  let rawOrder: unknown[] = [];
  let rawHidden: unknown[] = [];

  if (Array.isArray(raw)) {
    rawOrder = raw;
  } else if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.order)) rawOrder = obj.order;
    if (Array.isArray(obj.hidden)) rawHidden = obj.hidden;
  }

  const order: string[] = [];
  const seenOrder = new Set<string>();
  for (const item of rawOrder) {
    if (typeof item === 'string' && allowed.has(item) && !seenOrder.has(item)) {
      seenOrder.add(item);
      order.push(item);
    }
  }
  for (const id of defaultOrder) {
    if (!seenOrder.has(id)) {
      seenOrder.add(id);
      order.push(id);
    }
  }

  const hiddenSet = new Set<string>();
  for (const item of rawHidden) {
    if (typeof item === 'string' && allowed.has(item)) {
      hiddenSet.add(item);
    }
  }

  // Ensure at least one column always remains visible
  if (hiddenSet.size >= order.length && order.length > 0) {
    hiddenSet.delete(order[0]);
  }

  return {
    order,
    hidden: order.filter((id) => hiddenSet.has(id)),
  };
}

export function getVisibleColumnIds(
  layout: TableColumnLayout,
  defaultOrder: readonly string[]
): string[] {
  const normalized = normalizeTableLayout(layout, defaultOrder);
  const hiddenSet = new Set(normalized.hidden);
  const visible = normalized.order.filter((id) => !hiddenSet.has(id));
  if (visible.length === 0 && normalized.order.length > 0) {
    return [normalized.order[0]];
  }
  return visible;
}

export function toggleColumnVisibility(
  layout: TableColumnLayout,
  colId: string,
  defaultOrder: readonly string[]
): TableColumnLayout {
  const normalized = normalizeTableLayout(layout, defaultOrder);
  if (!defaultOrder.includes(colId)) return normalized;

  const hiddenSet = new Set(normalized.hidden);
  if (hiddenSet.has(colId)) {
    hiddenSet.delete(colId);
  } else {
    const currentlyVisible = normalized.order.filter((id) => !hiddenSet.has(id));
    if (currentlyVisible.length <= 1) {
      return normalized;
    }
    hiddenSet.add(colId);
  }

  return {
    order: normalized.order,
    hidden: normalized.order.filter((id) => hiddenSet.has(id)),
  };
}

export function reorderColumnIds(
  layout: TableColumnLayout,
  newOrder: string[],
  defaultOrder: readonly string[]
): TableColumnLayout {
  const normalizedCurrent = normalizeTableLayout(layout, defaultOrder);
  return normalizeTableLayout(
    {
      order: newOrder,
      hidden: normalizedCurrent.hidden,
    },
    defaultOrder
  );
}

export function showAllColumnsLayout(
  layout: TableColumnLayout,
  defaultOrder: readonly string[]
): TableColumnLayout {
  const normalized = normalizeTableLayout(layout, defaultOrder);
  return {
    order: normalized.order,
    hidden: [],
  };
}

export function normalizeAllTableLayouts(raw: unknown): GlobalTableLayouts {
  const result: GlobalTableLayouts = {};
  if (!raw || typeof raw !== 'object') {
    return result;
  }
  const obj = raw as Record<string, unknown>;
  for (const key of ALLOWED_TABLE_LAYOUT_KEYS) {
    if (obj[key] !== undefined && obj[key] !== null) {
      result[key] = normalizeTableLayout(obj[key], DEFAULT_TABLE_COLUMN_ORDERS[key]);
    }
  }
  return result;
}

export function resolveTableLayout(
  layouts: GlobalTableLayouts | null | undefined,
  key: TableLayoutKey
): TableColumnLayout {
  const defaultOrder = DEFAULT_TABLE_COLUMN_ORDERS[key];
  const entry = layouts?.[key];
  return entry ? normalizeTableLayout(entry, defaultOrder) : createDefaultTableLayout(defaultOrder);
}

export function loadGlobalTableLayouts(): GlobalTableLayouts {
  if (typeof localStorage === 'undefined') {
    return {};
  }
  try {
    const raw = localStorage.getItem(GLOBAL_TABLE_LAYOUTS_STORAGE_KEY);
    if (raw) {
      return normalizeAllTableLayouts(JSON.parse(raw));
    }

    // One-time migration from legacy per-table order keys if present
    const migrated: GlobalTableLayouts = {};
    let foundLegacy = false;
    for (const key of ALLOWED_TABLE_LAYOUT_KEYS) {
      const legacyRaw = localStorage.getItem(LEGACY_TABLE_LAYOUT_STORAGE_KEYS[key]);
      if (legacyRaw) {
        try {
          const parsed = JSON.parse(legacyRaw);
          migrated[key] = normalizeTableLayout(parsed, DEFAULT_TABLE_COLUMN_ORDERS[key]);
          foundLegacy = true;
        } catch {
          // ignore malformed legacy value
        }
      }
    }
    if (foundLegacy) {
      localStorage.setItem(GLOBAL_TABLE_LAYOUTS_STORAGE_KEY, JSON.stringify(migrated));
    }
    return migrated;
  } catch {
    return {};
  }
}

export function saveGlobalTableLayouts(layouts: GlobalTableLayouts): GlobalTableLayouts {
  const normalized = normalizeAllTableLayouts(layouts);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(GLOBAL_TABLE_LAYOUTS_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore quota error
    }
  }
  return normalized;
}

export function clearGlobalTableLayouts(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(GLOBAL_TABLE_LAYOUTS_STORAGE_KEY);
    for (const key of ALLOWED_TABLE_LAYOUT_KEYS) {
      localStorage.removeItem(LEGACY_TABLE_LAYOUT_STORAGE_KEYS[key]);
    }
  } catch {
    // ignore storage errors
  }
}
