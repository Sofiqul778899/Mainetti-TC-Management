import { PIData, computeAutomatedTcStatus } from '../types/tc';

export interface GoogleSheetsExportResult {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  rowCount: number;
}

export interface LinkedSheetConfig {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  lastSyncedAt: string;
  autoSync: boolean;
}

const LINKED_SHEET_KEY = 'mainetti_tc_linked_google_sheet_v1';

export const IS_GOOGLE_SHEETS_ENABLED = false;

export const getSavedLinkedSheet = (): LinkedSheetConfig | null => {
  return null;
};

export const syncLinkedSheetFromFirestore = async (): Promise<LinkedSheetConfig | null> => {
  return null;
};

export const saveLinkedSheetConfig = (_config: LinkedSheetConfig | null) => {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(LINKED_SHEET_KEY);
    }
  } catch {
    // ignore
  }
};

export const extractSpreadsheetIdFromUrlOrId = (input: string): string => {
  const trimmed = input.trim();
  // Regex to extract from standard Google Sheet URL: https://docs.google.com/spreadsheets/d/{ID}/edit...
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    return match[1];
  }
  return trimmed;
};

// Format rows helper
const formatSheetRows = (data: PIData[]) => {
  const masterHeaders = [
    'Order Date',
    'PI Number',
    'Invoice Number',
    'Invoice Date',
    'Challan Number',
    'Model',
    'Standard',
    'Buyer',
    'Garment Factory / Customer',
    'Contact Person',
    'Order Qty (PCS)',
    'Delivery Qty (PCS)',
    'Balance Qty (PCS)',
    'Delivery Status',
    'TC Request Date',
    'Received Commercial Doc Date',
    'Draft TC Date',
    'Draft Confirmation Date',
    'Revision Qty',
    'Final TC Apply Date',
    'Final TC Received Date',
    'TC Number',
    'TC Status',
    'TC Cost (USD)',
    'PI Age (Days)',
    'Certification Body',
    'Notes / Reason',
  ];

  const masterRows = data.map((item) => {
    const rawOrderQ = item.orderQuantity ?? item.quantityPcs ?? 0;
    let safeOrderQty = rawOrderQ <= 1 ? 0 : rawOrderQ;
    const delivQty =
      safeOrderQty === 0
        ? 0
        : item.deliveryQuantity !== undefined && item.deliveryQuantity > 1
        ? item.deliveryQuantity
        : item.deliveryStatus === 'Delivered'
        ? safeOrderQty
        : item.deliveryStatus === 'In Transit'
        ? Math.floor(safeOrderQty * 0.8)
        : 0;
    // Rule: If balance is 1, subtract 1 from order quantity so balance is 0
    if (safeOrderQty > 0 && safeOrderQty - delivQty === 1) {
      safeOrderQty = safeOrderQty - 1;
    }
    const balQty = Math.max(0, safeOrderQty - delivQty);

    const autoStatus = computeAutomatedTcStatus({
      tcRequestDate: item.tcRequestDate,
      receivedCommercialDocDate: item.receivedCommercialDocDate,
      draftTcDate: item.draftTcDate,
      draftConfirmationDate: item.draftConfirmationDate,
      revisionQty: item.revisionQty,
      finalTcApplyDate: item.finalTcApplyDate,
      finalTcReceivedDate: item.finalTcReceivedDate,
      tcNumber: item.tcNumber,
    });
    const finalStatus = autoStatus !== 'Not Requested' ? autoStatus : (item.tcStatus || 'Not Requested');

    return [
      item.orderDate || '',
      item.piNumber || '',
      item.invoiceNumber || '',
      item.invoiceDate || '',
      item.lastChallanNumber || '',
      item.model || (item.productItems && item.productItems[0]?.modelProduct) || (item.productDescription !== 'TRANSACTION CERTIFICATE COST' ? item.productDescription : 'POLYBAGS'),
      item.standard || 'GRS',
      item.buyer || '',
      item.customer || '',
      item.contactPerson || 'System',
      safeOrderQty,
      delivQty,
      balQty,
      item.deliveryStatus || 'Pending',
      item.tcRequestDate || '',
      item.receivedCommercialDocDate || '',
      item.draftTcDate || '',
      item.draftConfirmationDate || '',
      item.revisionQty || '',
      item.finalTcApplyDate || '',
      item.finalTcReceivedDate || '',
      item.tcNumber || '',
      finalStatus,
      item.tcCost || 0,
      item.piAgeDays || 0,
      item.certBody || 'Control Union',
      item.notes || item.attentionReason || '',
    ];
  });

  const buyerMap: Record<
    string,
    {
      buyer: string;
      piCount: number;
      orderQty: number;
      delivQty: number;
      balQty: number;
      tcCost: number;
      issued: number;
      pending: number;
      overdue: number;
    }
  > = {};

  data.forEach((item) => {
    const b = item.buyer || 'Unknown';
    const rawOrderQ = item.orderQuantity ?? item.quantityPcs ?? 0;
    let safeOrderQty = rawOrderQ <= 1 ? 0 : rawOrderQ;
    const delivQty =
      safeOrderQty === 0
        ? 0
        : item.deliveryQuantity !== undefined && item.deliveryQuantity > 1
        ? item.deliveryQuantity
        : item.deliveryStatus === 'Delivered'
        ? safeOrderQty
        : item.deliveryStatus === 'In Transit'
        ? Math.floor(safeOrderQty * 0.8)
        : 0;
    if (safeOrderQty > 0 && safeOrderQty - delivQty === 1) {
      safeOrderQty = safeOrderQty - 1;
    }
    const balQty = Math.max(0, safeOrderQty - delivQty);

    if (!buyerMap[b]) {
      buyerMap[b] = {
        buyer: b,
        piCount: 0,
        orderQty: 0,
        delivQty: 0,
        balQty: 0,
        tcCost: 0,
        issued: 0,
        pending: 0,
        overdue: 0,
      };
    }
    buyerMap[b].piCount += 1;
    buyerMap[b].orderQty += safeOrderQty;
    buyerMap[b].delivQty += delivQty;
    buyerMap[b].balQty += balQty;
    buyerMap[b].tcCost += item.tcCost;
    if (item.tcStatus === 'Issued') buyerMap[b].issued += 1;
    else if (item.tcStatus === 'Overdue') buyerMap[b].overdue += 1;
    else buyerMap[b].pending += 1;
  });

  const summaryHeaders = [
    'Buyer Name',
    'Total PIs',
    'Total Order Qty (PCS)',
    'Total Delivered Qty (PCS)',
    'Total Balance Qty (PCS)',
    'Total TC Cost (USD)',
    'Issued Count',
    'Pending Count',
    'Overdue Count',
  ];

  const summaryRows = Object.values(buyerMap).map((b) => [
    b.buyer,
    b.piCount,
    b.orderQty,
    b.delivQty,
    b.balQty,
    b.tcCost,
    b.issued,
    b.pending,
    b.overdue,
  ]);

  return { masterHeaders, masterRows, summaryHeaders, summaryRows };
};

/**
 * Sync data to an EXISTING Google Spreadsheet (Maintains Permanent Link & Single Tab)
 */
export const syncDataToExistingSpreadsheet = async (
  accessToken: string,
  spreadsheetId: string,
  data: PIData[]
): Promise<GoogleSheetsExportResult> => {
  if (!accessToken) {
    throw new Error('Google access token is required. Please sign in with Google first.');
  }

  // 1. Fetch metadata to inspect existing sheet tabs
  const metaRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!metaRes.ok) {
    const errText = await metaRes.text();
    throw new Error(`Cannot access spreadsheet (${spreadsheetId}): ${errText}`);
  }

  const metadata = await metaRes.json();
  const existingSheets: Array<{ properties: { sheetId: number; title: string } }> =
    metadata.sheets || [];

  // Find the primary sheet tab
  const primarySheet =
    existingSheets.find(
      (s) =>
        s.properties.title.toLowerCase() === 'tc master records' ||
        s.properties.title.toLowerCase() === 'mainetti tc records' ||
        s.properties.title === 'Sheet1'
    ) || existingSheets[0];

  const primaryTitle = primarySheet ? primarySheet.properties.title : 'TC Master Records';
  const primarySheetId = primarySheet ? primarySheet.properties.sheetId : 0;

  const { masterHeaders, masterRows } = formatSheetRows(data);

  // Clear previous values first to prevent orphaned rows
  try {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/'${primaryTitle}'!A1:Z10000:clear`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
  } catch (clearErr) {
    console.warn('Optional clear step skipped:', clearErr);
  }

  // Update single tab with fresh data
  const valuesBatchResponse = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `'${primaryTitle}'!A1`,
            values: [masterHeaders, ...masterRows],
          },
        ],
      }),
    }
  );

  if (!valuesBatchResponse.ok) {
    const errBody = await valuesBatchResponse.text();
    throw new Error(`Failed to update spreadsheet data: ${errBody}`);
  }

  // Ensure header is styled nicely
  try {
    await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            repeatCell: {
              range: {
                sheetId: primarySheetId,
                startRowIndex: 0,
                endRowIndex: 1,
              },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 11 / 255, green: 27 / 255, blue: 61 / 255 },
                  textFormat: {
                    foregroundColor: { red: 1, green: 1, blue: 1 },
                    bold: true,
                    fontSize: 10,
                  },
                },
              },
              fields: 'userEnteredFormat(backgroundColor,textFormat)',
            },
          },
        ],
      }),
    });
  } catch (styleErr) {
    console.warn('Styling step skipped:', styleErr);
  }

  const now = new Date().toLocaleString();
  const title = metadata.properties?.title || 'Mainetti TC Master Database';
  const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  // Persist updated configuration
  const currentSaved = getSavedLinkedSheet();
  saveLinkedSheetConfig({
    spreadsheetId,
    spreadsheetUrl,
    title,
    lastSyncedAt: now,
    autoSync: currentSaved?.autoSync ?? true,
  });

  return {
    spreadsheetId,
    spreadsheetUrl,
    title,
    rowCount: data.length,
  };
};

/**
 * Create a new spreadsheet (only if not already linked) and permanently link it
 */
export const exportDataToGoogleSheets = async (
  accessToken: string,
  data: PIData[],
  customTitle?: string
): Promise<GoogleSheetsExportResult> => {
  if (!accessToken) {
    throw new Error('Google access token is required. Please sign in with Google first.');
  }

  // If a spreadsheet is already linked, reuse that same single sheet instead of creating duplicates!
  const existingLinked = getSavedLinkedSheet();
  if (existingLinked && existingLinked.spreadsheetId) {
    return syncDataToExistingSpreadsheet(accessToken, existingLinked.spreadsheetId, data);
  }

  const title = customTitle || `Mainetti TC Master Database`;

  // 1. Create a single clean Spreadsheet with 1 single sheet
  const createResponse = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title,
      },
      sheets: [
        {
          properties: {
            title: 'TC Master Records',
            gridProperties: {
              frozenRowCount: 1,
            },
          },
        },
      ],
    }),
  });

  if (!createResponse.ok) {
    const errBody = await createResponse.text();
    throw new Error(`Failed to create Google Sheet: ${errBody}`);
  }

  const createResult = await createResponse.json();
  const spreadsheetId = createResult.spreadsheetId;
  const tcSheetId = createResult.sheets?.[0]?.properties?.sheetId ?? 0;

  const { masterHeaders, masterRows } = formatSheetRows(data);

  // 2. Batch Update Values
  const valuesBatchResponse = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `'TC Master Records'!A1`,
            values: [masterHeaders, ...masterRows],
          },
        ],
      }),
    }
  );

  if (!valuesBatchResponse.ok) {
    const errBody = await valuesBatchResponse.text();
    console.error('Failed to populate spreadsheet data:', errBody);
  }

  // 3. Apply header formatting (Mainetti Blue #0B1B3D + Bold White text)
  try {
    await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            repeatCell: {
              range: {
                sheetId: tcSheetId,
                startRowIndex: 0,
                endRowIndex: 1,
              },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 11 / 255, green: 27 / 255, blue: 61 / 255 },
                  textFormat: {
                    foregroundColor: { red: 1, green: 1, blue: 1 },
                    bold: true,
                    fontSize: 10,
                  },
                },
              },
              fields: 'userEnteredFormat(backgroundColor,textFormat)',
            },
          },
          {
            autoResizeDimensions: {
              dimensions: {
                sheetId: tcSheetId,
                dimension: 'COLUMNS',
                startIndex: 0,
                endIndex: 14,
              },
            },
          },
        ],
      }),
    });
  } catch (formatErr) {
    console.warn('Styling batch update optional step skipped:', formatErr);
  }

  const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
  const now = new Date().toLocaleString();

  // Save permanent link configuration
  saveLinkedSheetConfig({
    spreadsheetId,
    spreadsheetUrl,
    title,
    lastSyncedAt: now,
    autoSync: true,
  });

  return {
    spreadsheetId,
    spreadsheetUrl,
    title,
    rowCount: data.length,
  };
};

/**
 * Import and pull live data FROM a Google Spreadsheet into PIData[]
 */
export const importDataFromGoogleSpreadsheet = async (
  accessToken: string,
  spreadsheetId: string
): Promise<{ data: PIData[]; title: string; rowCount: number }> => {
  if (!accessToken) {
    throw new Error('Google access token is required. Please sign in with Google first.');
  }

  // 1. Fetch metadata to find the primary tab
  const metaRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!metaRes.ok) {
    const errText = await metaRes.text();
    throw new Error(`Cannot access spreadsheet (${spreadsheetId}): ${errText}`);
  }

  const metadata = await metaRes.json();
  const existingSheets: Array<{ properties: { sheetId: number; title: string } }> =
    metadata.sheets || [];

  if (existingSheets.length === 0) {
    throw new Error('Spreadsheet has no sheets/tabs.');
  }

  const tcTab =
    existingSheets.find((s) => s.properties.title.toLowerCase() === 'tc master records') ||
    existingSheets[0];

  const targetTabTitle = tcTab.properties.title;

  // 2. Fetch all values from target sheet tab
  const valuesRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/'${targetTabTitle}'!A1:Z5000`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!valuesRes.ok) {
    const errText = await valuesRes.text();
    throw new Error(`Failed to fetch spreadsheet rows: ${errText}`);
  }

  const valuesData = await valuesRes.json();
  const rows: any[][] = valuesData.values || [];

  if (rows.length <= 1) {
    throw new Error(`The sheet '${targetTabTitle}' does not contain any data rows.`);
  }

  // 3. Match headers
  const headers = rows[0].map((h: any) => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, ''));
  const findCol = (keys: string[]): number => {
    for (const k of keys) {
      const idx = headers.findIndex((h) => h === k || h.includes(k) || k.includes(h));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const orderDateCol = findCol(['orderdate', 'date', 'podate']);
  const piCol = findCol(['pinumber', 'pino', 'pi', 'orderno']);
  const invoiceNumberCol = findCol(['invoicenumber', 'invoiceno', 'invno', 'invoice', 'inv']);
  const invoiceDateCol = findCol(['invoicedate', 'invdate', 'commercialinvoicedate', 'invdt', 'invoicedt']);
  const buyerCol = findCol(['buyer', 'brand', 'retailer']);
  const custCol = findCol(['customer', 'factory', 'vendor', 'garmentfactory']);
  const contactPersonCol = findCol(['contactperson', 'createdby', 'creator', 'createdbyname', 'user', 'contact']);
  const orderQtyCol = findCol(['orderqty', 'orderedqty', 'quantity', 'qty', 'orderquantity']);
  const delivQtyCol = findCol(['deliveryqty', 'deliveredqty', 'deliverdqty', 'delivqty', 'delivered']);
  const balQtyCol = findCol(['balanceqty', 'balqty', 'balance']);
  const delivStatusCol = findCol(['deliverystatus', 'delivery', 'shipstatus']);
  const tcStatusCol = findCol(['tcstatus', 'status']);
  const tcCostCol = findCol(['tccost', 'cost', 'fee', 'tcamount', 'amount']);
  const ageCol = findCol(['piage', 'age', 'days']);
  const standardCol = findCol(['standard', 'certstandard', 'scope']);
  const certBodyCol = findCol(['certbody', 'certificationbody', 'auditor']);
  const notesCol = findCol(['notes', 'reason', 'notesreason', 'remark']);
  const tcRequestDateCol = findCol(['tcrequestdate', 'requestdate', 'tcrequest', 'tcrequesteddate']);
  const receivedCommDocCol = findCol(['receivedcommercialdocdate', 'receivedcommercialdoc', 'commercialdocdate', 'docreceiveddate', 'commercialdoc']);
  const draftTcDateCol = findCol(['drafttcdate', 'draftdate', 'drafttcreceiveddate', 'drafttc']);
  const draftConfirmDateCol = findCol(['draftconfirmationdate', 'draftconfirmeddate', 'draftconfirmdate', 'draftconfirmation']);
  const revisionQtyCol = findCol(['revisionqty', 'revisionquantity', 'revqty', 'revisedqty']);
  const finalTcApplyDateCol = findCol(['finaltcapplydate', 'finalapplydate', 'applydate', 'finaltcapplicationdate']);
  const finalTcReceivedDateCol = findCol(['finaltcreceiveddate', 'finaltcdate', 'finalreceiveddate', 'tcreceiveddate']);
  const tcNumberCol = findCol(['tcnumber', 'tcno', 'certificatenumber', 'certificateno', 'certno']);

  const parseNum = (val: any): number => {
    if (!val) return 0;
    const clean = String(val).replace(/[^0-9.]/g, '');
    const num = parseFloat(clean);
    return isNaN(num) ? 0 : num;
  };

  const parsedItems: PIData[] = [];
  const dataRows = rows.slice(1);

  dataRows.forEach((row, idx) => {
    if (!row || row.every((c) => String(c || '').trim() === '')) return;

    const getCell = (colIdx: number, fallback = '') => {
      if (colIdx !== -1 && row[colIdx] !== undefined && row[colIdx] !== null) {
        const str = String(row[colIdx]).trim();
        return str.length > 0 ? str : fallback;
      }
      return fallback;
    };

    const piNumber = getCell(piCol, `PI-GS-${idx + 1}`);
    const invoiceNumber = getCell(invoiceNumberCol, '');
    const invoiceDate = getCell(invoiceDateCol, '');
    const buyer = getCell(buyerCol, 'Global Buyer');
    const customer = getCell(custCol, 'Partner Garment Factory');
    const contactPerson = getCell(contactPersonCol, 'System');
    const orderDate = getCell(orderDateCol, '2026-08-15');
    const rawOrderQ = parseNum(row[orderQtyCol]);
    let orderQ = rawOrderQ <= 1 ? 0 : rawOrderQ;
    const rawDelivQ = parseNum(row[delivQtyCol]);
    let delivQ =
      orderQ === 0
        ? 0
        : rawDelivQ > 1
        ? rawDelivQ
        : 0;

    // Rule: If balance is 1, subtract 1 from order quantity
    if (orderQ > 0 && orderQ - delivQ === 1) {
      orderQ = orderQ - 1;
    }
    const balQ = Math.max(0, orderQ - delivQ);

    const tcCost = parseNum(row[tcCostCol]) || 250;
    const delivStatus: any = getCell(delivStatusCol, 'In Transit');
    const piAgeDays = parseNum(row[ageCol]) || 20;
    const standard = getCell(standardCol, 'GRS 4.0');
    const certBody = getCell(certBodyCol, 'Control Union');
    const notes = getCell(notesCol, '');

    const tcRequestDate = getCell(tcRequestDateCol, '');
    const receivedCommercialDocDate = getCell(receivedCommDocCol, '');
    const draftTcDate = getCell(draftTcDateCol, '');
    const draftConfirmationDate = getCell(draftConfirmDateCol, '');
    const revisionQty = parseNum(row[revisionQtyCol]);
    const finalTcApplyDate = getCell(finalTcApplyDateCol, '');
    const finalTcReceivedDate = getCell(finalTcReceivedDateCol, '');
    const tcNumber = getCell(tcNumberCol, '');

    const autoStatus = computeAutomatedTcStatus({
      tcRequestDate: tcRequestDate || undefined,
      receivedCommercialDocDate: receivedCommercialDocDate || undefined,
      draftTcDate: draftTcDate || undefined,
      draftConfirmationDate: draftConfirmationDate || undefined,
      revisionQty: revisionQty > 0 ? revisionQty : undefined,
      finalTcApplyDate: finalTcApplyDate || undefined,
      finalTcReceivedDate: finalTcReceivedDate || undefined,
      tcNumber: tcNumber || undefined,
    });

    const rawTcStatus = getCell(tcStatusCol, '');
    const tcStatus = autoStatus !== 'Not Requested' ? autoStatus : (rawTcStatus || 'Not Requested');

    parsedItems.push({
      id: `${piNumber}-${idx}`,
      piNumber,
      invoiceNumber,
      invoiceDate: invoiceDate || undefined,
      buyer,
      customer,
      contactPerson,
      orderDate,
      expectedTcDate: '2026-09-20',
      piAgeDays,
      tcStatus: tcStatus as any,
      tcCost,
      paymentStatus: 'Pending',
      deliveryStatus: delivStatus,
      standard,
      certBody,
      quantityPcs: orderQ,
      orderQuantity: orderQ,
      deliveryQuantity: delivQ,
      balanceQuantity: balQ,
      productDescription: 'TRANSACTION CERTIFICATE COST',
      factoryUnit: 'Mainetti Sourcing Facility',
      poReference: `PO-${idx + 1000}`,
      season: 'FY2026 / Active',
      notes,
      tcRequestDate: tcRequestDate || undefined,
      receivedCommercialDocDate: receivedCommercialDocDate || undefined,
      draftTcDate: draftTcDate || undefined,
      draftConfirmationDate: draftConfirmationDate || undefined,
      revisionQty: revisionQty > 0 ? revisionQty : undefined,
      finalTcApplyDate: finalTcApplyDate || undefined,
      finalTcReceivedDate: finalTcReceivedDate || undefined,
      tcNumber: tcNumber || undefined,
    });
  });

  const title = metadata.properties?.title || 'Mainetti Google Sheet';

  return {
    data: parsedItems,
    title,
    rowCount: parsedItems.length,
  };
};

export interface MassBalancePurchaseRecord {
  tcNo: string;
  standard: 'RCS' | 'GRS' | string;
  totalInward: number;
  currentBalance: number;
  lotNo: string;
}

export interface MassBalanceLedgerRecord {
  id: number | string;
  date?: string;
  purchaseTc: string;
  standard: 'RCS' | 'GRS' | string;
  lotNo: string;
  buyer?: string;
  openingQty: number;
  outputQty: number;
  inputQty: number;
  lossQty: number;
  remainingStock: number;
  soldQty: number;
  pendingSoldQty: number;
  soldTc: string;
  status: 'Certified' | 'Pending' | string;
}

/**
 * Format headers and row matrices for Mass Balance Ledger & Stock Tabs
 */
export const formatMassBalanceSheetData = (
  purchases: MassBalancePurchaseRecord[],
  ledger: MassBalanceLedgerRecord[]
) => {
  const mbHeaders = [
    'Transaction ID',
    'Date',
    'Sold TC No',
    'Standard',
    'Lot / Ref No',
    'Buyer / Consignee',
    'Source Purchase TC No',
    'Opening Stock (Kg)',
    'Output Produced Qty (Kg)',
    'Sold but not applied for TC yet (Kg)',
    'Input Required (Kg)',
    'Process Loss (Kg)',
    'Remaining Stock (Kg)',
    'TC Status',
  ];

  const mbRows = ledger.map((item, idx) => [
    item.id || idx + 1,
    item.date || '2026-03-24',
    item.soldTc || 'PENDING',
    item.standard || 'RCS',
    item.lotNo || '',
    item.buyer || 'Mainetti Garments',
    item.purchaseTc || '',
    Number(item.openingQty || 0),
    Number(item.outputQty || 0),
    Number(item.pendingSoldQty || 0),
    Number(item.inputQty || 0),
    Number(item.lossQty || 0),
    Number(item.remainingStock || 0),
    item.status === 'Certified' ? 'Certified' : 'Pending TC',
  ]);

  const stockHeaders = [
    'Purchase TC No',
    'Standard',
    'Lot / Batch Reference',
    'Total Certified Inward (Kg)',
    'Current Stock Balance (Kg)',
    'Consumed Material (Kg)',
    'Stock Utilization Rate (%)',
  ];

  const stockRows = purchases.map((p) => {
    const totalInward = Number(p.totalInward || 0);
    const currentBalance = Number(p.currentBalance || 0);
    const consumed = Math.max(0, totalInward - currentBalance);
    const utilRate = totalInward > 0 ? ((consumed / totalInward) * 100).toFixed(1) + '%' : '0.0%';
    return [
      p.tcNo,
      p.standard,
      p.lotNo,
      totalInward,
      currentBalance,
      Number(consumed.toFixed(2)),
      utilRate,
    ];
  });

  return { mbHeaders, mbRows, stockHeaders, stockRows };
};

/**
 * Sync Mass Balance records into an existing Google Spreadsheet (creates dedicated tabs if missing)
 */
export const syncMassBalanceToSpreadsheet = async (
  accessToken: string,
  spreadsheetId: string,
  purchases: MassBalancePurchaseRecord[],
  ledger: MassBalanceLedgerRecord[]
): Promise<GoogleSheetsExportResult> => {
  if (!accessToken) {
    throw new Error('Google access token is required. Please sign in with Google first.');
  }

  // 1. Fetch metadata to check if target tabs already exist
  const metaRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!metaRes.ok) {
    const errText = await metaRes.text();
    throw new Error(`Cannot access Google Spreadsheet (${spreadsheetId}): ${errText}`);
  }

  const metadata = await metaRes.json();
  const existingSheets: Array<{ properties: { sheetId: number; title: string } }> =
    metadata.sheets || [];

  const mbTabName = 'Mass Balance Ledger';
  const stockTabName = 'Purchase TC Stock';

  const hasMbTab = existingSheets.some((s) => s.properties.title === mbTabName);
  const hasStockTab = existingSheets.some((s) => s.properties.title === stockTabName);

  // 2. Create missing tabs if needed
  const addSheetRequests: any[] = [];
  if (!hasMbTab) {
    addSheetRequests.push({
      addSheet: {
        properties: {
          title: mbTabName,
          gridProperties: { frozenRowCount: 1 },
        },
      },
    });
  }
  if (!hasStockTab) {
    addSheetRequests.push({
      addSheet: {
        properties: {
          title: stockTabName,
          gridProperties: { frozenRowCount: 1 },
        },
      },
    });
  }

  if (addSheetRequests.length > 0) {
    try {
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests: addSheetRequests }),
      });
    } catch (tabCreateErr) {
      console.warn('Tab creation notice:', tabCreateErr);
    }
  }

  const { mbHeaders, mbRows, stockHeaders, stockRows } = formatMassBalanceSheetData(purchases, ledger);

  // 3. Clear existing values to prevent orphaned rows
  try {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/'${mbTabName}'!A1:Z5000:clear`,
      { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } }
    );
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/'${stockTabName}'!A1:Z5000:clear`,
      { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } }
    );
  } catch (clearErr) {
    console.warn('Optional clear step skipped:', clearErr);
  }

  // 4. Populate rows in both tabs
  const batchUpdateRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `'${mbTabName}'!A1`,
            values: [mbHeaders, ...mbRows],
          },
          {
            range: `'${stockTabName}'!A1`,
            values: [stockHeaders, ...stockRows],
          },
        ],
      }),
    }
  );

  if (!batchUpdateRes.ok) {
    const errText = await batchUpdateRes.text();
    throw new Error(`Failed to update Mass Balance sheet data: ${errText}`);
  }

  const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
  const now = new Date().toLocaleString();
  const title = metadata.properties?.title || 'Mainetti TC Master Database';

  // Update saved config
  const currentSaved = getSavedLinkedSheet();
  saveLinkedSheetConfig({
    spreadsheetId,
    spreadsheetUrl,
    title,
    lastSyncedAt: now,
    autoSync: currentSaved?.autoSync ?? true,
  });

  return {
    spreadsheetId,
    spreadsheetUrl,
    title,
    rowCount: ledger.length,
  };
};

/**
 * Create a new Google Spreadsheet specifically for Mass Balance records
 */
export const exportMassBalanceToNewSpreadsheet = async (
  accessToken: string,
  purchases: MassBalancePurchaseRecord[],
  ledger: MassBalanceLedgerRecord[],
  customTitle?: string
): Promise<GoogleSheetsExportResult> => {
  if (!accessToken) {
    throw new Error('Google access token is required. Please sign in with Google first.');
  }

  // Check if a sheet is already linked; reuse it if present
  const existingLinked = getSavedLinkedSheet();
  if (existingLinked && existingLinked.spreadsheetId) {
    return syncMassBalanceToSpreadsheet(accessToken, existingLinked.spreadsheetId, purchases, ledger);
  }

  const title = customTitle || `Mainetti Mass Balance & TC Compliance Records`;

  // 1. Create spreadsheet with both tabs pre-configured
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [
        {
          properties: {
            title: 'Mass Balance Ledger',
            gridProperties: { frozenRowCount: 1 },
          },
        },
        {
          properties: {
            title: 'Purchase TC Stock',
            gridProperties: { frozenRowCount: 1 },
          },
        },
      ],
    }),
  });

  if (!createRes.ok) {
    const errBody = await createRes.text();
    throw new Error(`Failed to create Google Sheet: ${errBody}`);
  }

  const createData = await createRes.json();
  const spreadsheetId = createData.spreadsheetId;

  const { mbHeaders, mbRows, stockHeaders, stockRows } = formatMassBalanceSheetData(purchases, ledger);

  // 2. Populate data
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `'Mass Balance Ledger'!A1`,
            values: [mbHeaders, ...mbRows],
          },
          {
            range: `'Purchase TC Stock'!A1`,
            values: [stockHeaders, ...stockRows],
          },
        ],
      }),
    }
  );

  const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
  const now = new Date().toLocaleString();

  saveLinkedSheetConfig({
    spreadsheetId,
    spreadsheetUrl,
    title,
    lastSyncedAt: now,
    autoSync: true,
  });

  return {
    spreadsheetId,
    spreadsheetUrl,
    title,
    rowCount: ledger.length,
  };
};

