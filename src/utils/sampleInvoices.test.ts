import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateUniqueNextInvoiceNo,
  buildCarryOverItems,
  computeInvoiceDelayInfo,
  computeInvoiceItemTotal,
  computeInvoiceStatus,
  computeInvoiceTotals,
  filterAndSortSampleInvoices,
  hasDuplicateInvoiceNo,
  numberToWordsCurrency,
  suggestNextInvoiceNo,
  validateSampleInvoiceInput,
} from './sampleInvoices.ts';
import type { SampleInvoice } from '../types/sampleDelivery.ts';

describe('sampleInvoices helpers', () => {
  it('computes line totals and invoice totals accurately', () => {
    assert.equal(computeInvoiceItemTotal(25, 1.25), 31.25);
    assert.equal(computeInvoiceItemTotal(3, 0.335), 1.01);

    const totals = computeInvoiceTotals([
      { qty: 100, boxes: 2, kg: 12.5, unitPrice: 0.45 },
      { qty: 50, boxes: 1, kg: 4.25, unitPrice: 1.2 },
    ]);
    assert.deepEqual(totals, {
      totalQty: 150,
      totalBoxes: 3,
      totalKg: 16.75,
      grandTotal: 105,
    });
  });

  it('suggests invoice sequence starting at 66 and increments past existing numbers', () => {
    assert.equal(suggestNextInvoiceNo([]), '66');
    assert.equal(suggestNextInvoiceNo([], 70), '70');
    assert.equal(
      suggestNextInvoiceNo([
        { invoiceNo: '66', invoiceSeq: 66 },
        { invoiceNo: '68', invoiceSeq: 68 },
        { invoiceNo: 'CUSTOM-A', invoiceSeq: null },
      ]),
      '69'
    );
  });

  it('detects delayed shipments for both overdue open and late delivered invoices', () => {
    assert.deepEqual(computeInvoiceDelayInfo('2026-12-10', '', '2026-12-15'), {
      isDelayed: true,
      delayDays: 5,
    });
    assert.deepEqual(computeInvoiceDelayInfo('2026-12-10', '2026-12-12', '2026-12-20'), {
      isDelayed: true,
      delayDays: 2,
    });
    assert.deepEqual(computeInvoiceDelayInfo('2026-12-10', '2026-12-10', '2026-12-20'), {
      isDelayed: false,
      delayDays: 0,
    });
    assert.deepEqual(computeInvoiceDelayInfo('2026-12-25', '', '2026-12-20'), {
      isDelayed: false,
      delayDays: 0,
    });
  });

  it('computes invoice lifecycle statuses correctly', () => {
    assert.equal(computeInvoiceStatus({}, '2026-12-20'), 'Pending');
    assert.equal(computeInvoiceStatus({ awbNumber: '123456' }, '2026-12-20'), 'In Transit');
    assert.equal(
      computeInvoiceStatus({ awbNumber: '123456', expectedDeliveryDate: '2026-12-10' }, '2026-12-20'),
      'Delayed'
    );
    assert.equal(
      computeInvoiceStatus(
        { awbNumber: '123456', expectedDeliveryDate: '2026-12-10', actualDeliveryDate: '2026-12-11' },
        '2026-12-20'
      ),
      'Delivered'
    );
  });

  it('validates required invoice fields and line items', () => {
    const missing = validateSampleInvoiceInput({ invoiceNo: '', customerId: '', items: [] });
    assert.equal(missing.ok, false);
    if (!missing.ok) {
      assert.ok(missing.fieldErrors.invoiceNo);
      assert.ok(missing.fieldErrors.customerId);
      assert.ok(missing.fieldErrors.items);
    }

    const valid = validateSampleInvoiceInput({
      invoiceNo: '66',
      invoiceDate: '2026-12-21',
      customerId: 'sc_1',
      customerCompany: 'Primark Stores Ltd.',
      currency: 'usd',
      items: [{ description: 'Recycled Polybag Sample', qty: 10, unit: 'pcs', boxes: 1, kg: 2.5, unitPrice: 1.5 }],
    });
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.totals.grandTotal, 15);
      assert.equal(valid.invoiceSeq, 66);
      assert.equal(valid.value.currency, 'USD');
    }
  });

  it('filters Register by date, customer, courier, status, and search query', () => {
    const invoices: SampleInvoice[] = [
      {
        id: '1',
        invoiceNo: '66',
        invoiceSeq: 66,
        invoiceDate: '2026-12-01',
        customerId: 'c1',
        customerCompany: 'Primark',
        customerContact: 'Sarah',
        customerAddress: 'Reading',
        customerCountry: 'UK',
        courierName: 'DHL',
        awbNumber: 'DHL-100',
        expectedDeliveryDate: '2026-12-05',
        actualDeliveryDate: '',
        currency: 'USD',
        totalQty: 10,
        totalBoxes: 1,
        totalKg: 2,
        grandTotal: 25,
        status: 'Delayed',
        remarks: 'Urgent',
        items: [{ id: 'i1', lineNo: 1, description: 'GRS Bag', qty: 10, unit: 'PCS', boxes: 1, kg: 2, unitPrice: 2.5, lineTotal: 25 }],
      },
      {
        id: '2',
        invoiceNo: '67',
        invoiceSeq: 67,
        invoiceDate: '2026-12-15',
        customerId: 'c2',
        customerCompany: 'Mountain Warehouse',
        customerContact: 'David',
        customerAddress: 'London',
        customerCountry: 'UK',
        courierName: 'FedEx',
        awbNumber: 'FDX-200',
        expectedDeliveryDate: '2026-12-20',
        actualDeliveryDate: '2026-12-18',
        currency: 'USD',
        totalQty: 20,
        totalBoxes: 2,
        totalKg: 4,
        grandTotal: 60,
        status: 'Delivered',
        remarks: '',
        items: [{ id: 'i2', lineNo: 1, description: 'Hanger Tag', qty: 20, unit: 'PCS', boxes: 2, kg: 4, unitPrice: 3, lineTotal: 60 }],
      },
    ];

    assert.equal(hasDuplicateInvoiceNo(invoices, '66'), true);
    assert.equal(hasDuplicateInvoiceNo(invoices, '66', '1'), false);

    const delayed = filterAndSortSampleInvoices(invoices, {
      status: 'Delayed',
      referenceDate: '2026-12-20',
    });
    assert.equal(delayed.length, 1);
    assert.equal(delayed[0].invoiceNo, '66');

    const byCourier = filterAndSortSampleInvoices(invoices, {
      courierName: 'FedEx',
      referenceDate: '2026-12-20',
    });
    assert.equal(byCourier.length, 1);
    assert.equal(byCourier[0].invoiceNo, '67');

    const bySearch = filterAndSortSampleInvoices(invoices, {
      searchQuery: 'hanger',
      referenceDate: '2026-12-20',
    });
    assert.equal(bySearch.length, 1);
    assert.equal(bySearch[0].invoiceNo, '67');
  });

  it('converts currency amounts into English words cleanly', () => {
    assert.equal(
      numberToWordsCurrency(125.5, 'USD'),
      'US Dollars One Hundred Twenty Five and Fifty Cents Only'
    );
    assert.equal(
      numberToWordsCurrency(0, 'USD'),
      'US Dollars Zero Only'
    );
  });

  it('builds carry-over item templates preserving only description, qty, unit, and boxes', () => {
    const carried = buildCarryOverItems([
      {
        id: 'old-1',
        description: '  GRS Recycled Polybag  ',
        qty: 50,
        unit: 'pcs',
        boxes: 2,
        kg: 12.5,
        unitPrice: 1.75,
      },
      {
        id: 'old-2',
        description: '',
        qty: 0,
        unit: '',
        boxes: 0,
        kg: 0,
        unitPrice: 0,
      },
    ]);
    assert.deepEqual(carried, [
      {
        description: 'GRS Recycled Polybag',
        qty: 50,
        unit: 'PCS',
        boxes: 2,
      },
    ]);
  });

  it('allocates unique sequential invoice numbers starting at 66 and skips existing collisions', () => {
    assert.deepEqual(allocateUniqueNextInvoiceNo([]), { invoiceNo: '66', invoiceSeq: 66 });
    assert.deepEqual(allocateUniqueNextInvoiceNo([], 72), { invoiceNo: '72', invoiceSeq: 72 });
    assert.deepEqual(
      allocateUniqueNextInvoiceNo(
        [
          { invoiceNo: '66', invoiceSeq: 66 },
          { invoiceNo: '67', invoiceSeq: null },
          { invoiceNo: '68', invoiceSeq: 68 },
          { invoiceNo: 'LEGACY-X', invoiceSeq: null },
        ],
        66
      ),
      { invoiceNo: '69', invoiceSeq: 69 }
    );
    assert.deepEqual(
      allocateUniqueNextInvoiceNo([{ invoiceNo: '00070', invoiceSeq: null }], 70),
      { invoiceNo: '71', invoiceSeq: 71 }
    );
  });

  it('allows omitting invoiceNo when allowAutoInvoiceNo is enabled', () => {
    const res = validateSampleInvoiceInput(
      {
        invoiceNo: '',
        invoiceDate: '2026-12-21',
        customerId: 'sc_1',
        customerCompany: 'Primark Stores Ltd.',
        currency: 'USD',
        items: [{ description: 'Polybag', qty: 5, unit: 'PCS', boxes: 1, kg: 0, unitPrice: 0 }],
      },
      { allowAutoInvoiceNo: true }
    );
    assert.equal(res.ok, true);
  });
});
