import type { FieldChangeRecord, PIData, PIProductItem } from '../src/types/tc.ts';

export interface NormalizedProductItem extends PIProductItem {
  id: string;
  piId: string;
  piNumber: string;
  slNo: number;
}

export interface NormalizedChangeHistory extends FieldChangeRecord {
  piId: string;
}

export interface PreparedPiPersistencePayload {
  pis: PIData[];
  productItems: NormalizedProductItem[];
  changeHistory: NormalizedChangeHistory[];
  skippedCount: number;
  deduplicatedCount: number;
}

export function truncateSqlStr(val: unknown, maxLen: number): string {
  if (val === null || val === undefined) return '';
  return String(val).slice(0, maxLen);
}

export function makeUniqueTruncatedId(
  preferredRaw: string,
  fallbackPrefix: string,
  maxLen: number,
  usedIds: Set<string>
): string {
  const baseRaw = (preferredRaw || '').trim() || fallbackPrefix;
  let candidate = baseRaw.slice(0, maxLen);
  if (!usedIds.has(candidate)) {
    usedIds.add(candidate);
    return candidate;
  }

  let counter = 2;
  while (true) {
    const suffix = `_${counter}`;
    const stemLen = Math.max(1, maxLen - suffix.length);
    candidate = `${baseRaw.slice(0, stemLen)}${suffix}`;
    if (!usedIds.has(candidate)) {
      usedIds.add(candidate);
      return candidate;
    }
    counter++;
  }
}

function mergeTwoPiRecords(primary: PIData, duplicate: PIData): PIData {
  const merged: PIData = { ...primary };
  const mergedRecord = merged as unknown as Record<string, unknown>;
  const duplicateRecord = duplicate as unknown as Record<string, unknown>;

  for (const [key, val] of Object.entries(duplicateRecord)) {
    if (key === 'id' || key === 'piNumber' || key === 'productItems' || key === 'changeHistory') {
      continue;
    }
    if (val === undefined || val === null) continue;
    if (typeof val === 'string' && val.trim() === '') continue;
    mergedRecord[key] = val;
  }

  const combinedItems = [
    ...(Array.isArray(primary.productItems) ? primary.productItems : []),
    ...(Array.isArray(duplicate.productItems) ? duplicate.productItems : []),
  ];
  merged.productItems = combinedItems;

  const combinedHistory = [
    ...(Array.isArray(primary.changeHistory) ? primary.changeHistory : []),
    ...(Array.isArray(duplicate.changeHistory) ? duplicate.changeHistory : []),
  ];
  merged.changeHistory = combinedHistory;

  return merged;
}

/**
 * Normalizes, deduplicates, and flattens PIData[] for safe SQL Server persistence.
 * Guarantees:
 * - No empty id or piNumber
 * - Unique id (<= 100 chars) and case-insensitive unique piNumber (<= 100 chars)
 * - Globally unique pi_product_items.id (<= 120 chars) so PK constraints never fail
 */
export function preparePisForSqlPersistence(rawPis: PIData[]): PreparedPiPersistencePayload {
  const byNormPi = new Map<string, number>();
  const consolidatedPis: PIData[] = [];
  let skippedCount = 0;
  let deduplicatedCount = 0;

  for (const raw of rawPis) {
    if (!raw || typeof raw !== 'object') {
      skippedCount++;
      continue;
    }
    const piNumber = truncateSqlStr(String(raw.piNumber || '').trim(), 100);
    if (!piNumber) {
      skippedCount++;
      continue;
    }

    const normPi = piNumber.toUpperCase();
    const existingIdx = byNormPi.get(normPi);
    if (existingIdx !== undefined) {
      consolidatedPis[existingIdx] = mergeTwoPiRecords(consolidatedPis[existingIdx], {
        ...raw,
        piNumber,
      });
      deduplicatedCount++;
    } else {
      byNormPi.set(normPi, consolidatedPis.length);
      consolidatedPis.push({
        ...raw,
        piNumber,
      });
    }
  }

  const usedPiIds = new Set<string>();
  const usedItemIds = new Set<string>();
  const pis: PIData[] = [];
  const productItems: NormalizedProductItem[] = [];
  const changeHistory: NormalizedChangeHistory[] = [];

  for (let i = 0; i < consolidatedPis.length; i++) {
    const pi = consolidatedPis[i];
    const uniquePiId = makeUniqueTruncatedId(
      String(pi.id || '').trim(),
      `pi_${pi.piNumber}_${i + 1}`,
      100,
      usedPiIds
    );

    const normalizedPi: PIData = {
      ...pi,
      id: uniquePiId,
    };
    pis.push(normalizedPi);

    if (Array.isArray(pi.productItems)) {
      for (let itemIdx = 0; itemIdx < pi.productItems.length; itemIdx++) {
        const item = pi.productItems[itemIdx];
        if (!item || typeof item !== 'object') continue;
        const uniqueItemId = makeUniqueTruncatedId(
          String(item.id || '').trim(),
          `${uniquePiId}_item_${itemIdx + 1}`,
          120,
          usedItemIds
        );
        const parsedSlNo = Number(item.slNo);
        productItems.push({
          ...item,
          id: uniqueItemId,
          piId: uniquePiId,
          piNumber: truncateSqlStr(item.piNumber || pi.piNumber, 100),
          slNo: Number.isFinite(parsedSlNo) && parsedSlNo > 0 ? Math.trunc(parsedSlNo) : itemIdx + 1,
        });
      }
    }

    if (Array.isArray(pi.changeHistory)) {
      for (const h of pi.changeHistory) {
        if (!h || typeof h !== 'object') continue;
        changeHistory.push({
          piId: uniquePiId,
          timestamp: truncateSqlStr(h.timestamp, 64),
          fieldLabel: truncateSqlStr(h.fieldLabel, 128),
          oldValue: h.oldValue,
          newValue: h.newValue,
        });
      }
    }
  }

  return {
    pis,
    productItems,
    changeHistory,
    skippedCount,
    deduplicatedCount,
  };
}

export function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  if (chunkSize <= 0) {
    throw new Error('chunkSize must be greater than 0');
  }
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}
