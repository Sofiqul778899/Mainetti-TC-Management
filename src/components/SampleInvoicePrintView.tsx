import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Printer, Edit3, RefreshCw, FileText, ArrowLeft, Database } from 'lucide-react';
import type { SampleCustomer, SampleInvoice } from '../types/sampleDelivery';
import { getMainettiLogoDataUrl } from '../assets/mainettiLogo';
import { loadSampleCustomersLocal } from '../utils/sampleCustomers';
import { loadSampleInvoicesLocal } from '../utils/sampleInvoices';
import { fetchSampleCustomersApi, fetchSampleInvoicesApi } from '../utils/sampleDeliveryApi';

interface SampleInvoicePrintViewProps {
  selectedInvoiceId?: string | null;
  onSelectInvoice?: (invoiceId: string) => void;
  onEditInvoice?: (invoiceId: string) => void;
  onOpenRegister?: () => void;
  onCreateInvoice?: () => void;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  BDT: '৳',
  HKD: 'HK$',
  CNY: '¥',
};

function getCurrencySymbol(currency: string): string {
  const code = (currency || 'USD').toUpperCase();
  return CURRENCY_SYMBOLS[code] || code;
}

function formatInvoiceDateShort(isoDate: string): string {
  const trimmed = (isoDate || '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;
  const [, yyyy, mm, dd] = match;
  return `${dd}-${mm}-${yyyy.slice(-2)}`;
}

function formatMoney(amount: number): string {
  return Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatKg(val: number): string {
  return Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  });
}

export const SampleInvoicePrintView: React.FC<SampleInvoicePrintViewProps> = ({
  selectedInvoiceId,
  onSelectInvoice,
  onEditInvoice,
  onOpenRegister,
  onCreateInvoice,
}) => {
  const [invoices, setInvoices] = useState<SampleInvoice[]>([]);
  const [customers, setCustomers] = useState<SampleCustomer[]>([]);
  const [activeId, setActiveId] = useState<string>(selectedInvoiceId || '');
  const [storageMode, setStorageMode] = useState<'loading' | 'sql' | 'local'>('loading');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const logoDataUrl = useMemo(() => getMainettiLogoDataUrl(), []);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    const [invRes, custRes] = await Promise.all([
      fetchSampleInvoicesApi(),
      fetchSampleCustomersApi(),
    ]);

    let nextInvoices: SampleInvoice[] = [];
    let nextCustomers: SampleCustomer[] = [];

    if (invRes.ok && invRes.sqlConnected && invRes.schemaReady) {
      nextInvoices = invRes.invoices;
      nextCustomers = custRes.ok ? custRes.customers : [];
      setStorageMode('sql');
    } else {
      nextInvoices = loadSampleInvoicesLocal();
      nextCustomers = loadSampleCustomersLocal();
      setStorageMode('local');
    }

    setInvoices(nextInvoices);
    setCustomers(nextCustomers);

    const target =
      (selectedInvoiceId && nextInvoices.find((i) => i.id === selectedInvoiceId)?.id) ||
      (activeId && nextInvoices.find((i) => i.id === activeId)?.id) ||
      nextInvoices[0]?.id ||
      '';
    setActiveId(target);
    setIsLoading(false);
  }, [selectedInvoiceId, activeId]);

  useEffect(() => {
    loadData();
  }, [selectedInvoiceId]); // eslint-disable-line react-hooks/exhaustive-deps

  const invoice = useMemo(
    () => invoices.find((i) => i.id === activeId) || invoices[0] || null,
    [invoices, activeId]
  );

  const customerMeta = useMemo(() => {
    if (!invoice) return null;
    return customers.find((c) => c.id === invoice.customerId) || null;
  }, [customers, invoice]);

  const currencySymbol = invoice ? getCurrencySymbol(invoice.currency) : '$';

  const contactLine = useMemo(() => {
    if (!customerMeta) return '';
    const parts: string[] = [];
    if (customerMeta.email) parts.push(customerMeta.email);
    if (customerMeta.phone) parts.push(`Office: ${customerMeta.phone}`);
    if (customerMeta.mobile) parts.push(`Mobile: ${customerMeta.mobile}`);
    return parts.join(' | ');
  }, [customerMeta]);

  const spacerHeightMm = invoice
    ? Math.max(18, 112 - Math.max(0, invoice.items.length - 1) * 9)
    : 112;

  const handleSelectChange = (id: string) => {
    setActiveId(id);
    onSelectInvoice?.(id);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-3">
      {/* Screen-only toolbar (hidden when printing) */}
      <div className="print:hidden bg-white border border-slate-200 rounded-sm px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-sm bg-[#0b1b3d] text-white flex items-center justify-center shrink-0">
            <Printer className="w-4 h-4 text-blue-200" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-black uppercase tracking-wide text-[#0b1b3d]">
                Sample Invoice — Print / PDF
              </h1>
              <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-sm">
                <Database className="w-2.5 h-2.5" />
                {storageMode === 'sql' ? 'SQL Server' : 'Local Preview Storage'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          {invoices.length > 0 && (
            <select
              aria-label="Select invoice to print"
              value={invoice?.id || ''}
              onChange={(e) => handleSelectChange(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-300 rounded-sm px-2.5 py-1.5 text-slate-800 cursor-pointer max-w-[240px]"
            >
              {invoices.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  #{inv.invoiceNo} — {inv.customerCompany} ({inv.invoiceDate})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={loadData}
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
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Register</span>
            </button>
          )}

          {invoice && onEditInvoice && (
            <button
              type="button"
              onClick={() => onEditInvoice(invoice.id)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-[#0b1b3d] text-[#0b1b3d] hover:bg-blue-50 rounded-sm cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
          )}

          <button
            type="button"
            onClick={handlePrint}
            disabled={!invoice}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wide bg-[#0b1b3d] hover:bg-[#162d59] text-white rounded-sm cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      {/* Empty State */}
      {!isLoading && !invoice ? (
        <div className="bg-white border border-slate-200 rounded-sm p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-sm bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto">
            <FileText className="w-6 h-6 text-slate-400" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-[#0b1b3d]">No sample invoices available to print</h2>
            <p className="text-xs text-slate-500">Create a Sample Invoice first to preview and print the A4 document.</p>
          </div>
          {onCreateInvoice && (
            <button
              type="button"
              onClick={onCreateInvoice}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0b1b3d] text-white text-xs font-bold uppercase rounded-sm cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Create Sample Invoice</span>
            </button>
          )}
        </div>
      ) : invoice ? (
        <div className="overflow-x-auto pb-6 flex justify-center">
          <div className="border border-slate-300 shadow-xl print:border-0 print:shadow-none">
            {/* A4 Printable Sheet — matching exact PDF layout & fields */}
            <div
              id="printable-sample-invoice-sheet"
              className="bg-white text-black w-[210mm] min-h-[297mm] px-[16mm] py-[16mm] flex flex-col justify-between shrink-0 box-border"
              style={{ fontFamily: "'Calibri', 'Plus Jakarta Sans', Arial, sans-serif" }}
            >
              <div>
                {/* Top Header: Mainetti Logo (left) + SAMPLE INVOICE title (right) */}
                <div className="flex items-center justify-between gap-4 pt-1 pb-6">
                  <div className="shrink-0">
                    {logoDataUrl ? (
                      <img
                        src={logoDataUrl}
                        alt="Mainetti Retail Solutions Worldwide"
                        className="h-[15mm] w-auto object-contain block"
                      />
                    ) : (
                      <div className="text-2xl font-black tracking-widest text-[#9e1b32] uppercase">
                        MAINETTI
                      </div>
                    )}
                  </div>

                  <h2 className="text-[22pt] font-bold uppercase tracking-wide text-black pr-2">
                    SAMPLE INVOICE
                  </h2>
                </div>

                {/* Company Address Block (matching PDF) */}
                <div className="text-[10.5pt] font-bold text-black leading-[1.6] pb-6">
                  <div className="uppercase">MAINETTI PACKAGING BANGLADESH PVT LTD</div>
                  <div className="uppercase">VATARKHOLA, NAOGAON BAZAR DHAMRAI, DHAKA</div>
                  <div className="uppercase">BANGLADESH</div>
                  <div>+8802-8419621</div>
                  <div>www.mainetti.com</div>
                </div>

                {/* Attention/Address Box (left) + Invoice No/Date Box (right) */}
                <div className="flex items-start justify-between gap-6 pb-6">
                  {/* Left Box */}
                  <table className="w-[57%] border-collapse border border-black text-[9.5pt] leading-[1.35]">
                    <tbody>
                      <tr>
                        <td className="border border-black px-2 py-1.5 font-bold uppercase align-top w-[30%] whitespace-nowrap">
                          ATTENTION:
                        </td>
                        <td className="border border-black px-2 py-1.5 font-bold text-black align-top break-words">
                          {invoice.customerContact || '—'}
                        </td>
                      </tr>
                      <tr>
                        <td
                          rowSpan={contactLine ? 2 : 1}
                          className="border border-black px-2 py-2 font-bold uppercase align-middle whitespace-nowrap"
                        >
                          ADDRESS:
                        </td>
                        <td className="border border-black px-2 py-1.5 font-bold text-black align-top">
                          <div>{invoice.customerCompany}</div>
                          {invoice.customerAddress && (
                            <div className="mt-2.5 whitespace-pre-line font-bold">
                              {invoice.customerAddress}
                            </div>
                          )}
                          {invoice.customerCountry && (
                            <div className="font-bold">{invoice.customerCountry}</div>
                          )}
                        </td>
                      </tr>
                      {contactLine && (
                        <tr>
                          <td className="border border-black px-2 py-1 text-[9pt] text-[#1d4ed8] underline break-words leading-[1.3]">
                            {contactLine}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>

                  {/* Right Box */}
                  <table className="w-[36%] border-collapse border border-black text-[9.5pt]">
                    <tbody>
                      <tr>
                        <td className="border border-black px-2.5 py-1.5 font-bold uppercase whitespace-nowrap">
                          INVOICE NO:
                        </td>
                        <td className="border border-black px-2.5 py-1.5 font-bold text-right whitespace-nowrap">
                          {invoice.invoiceNo}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-black px-2.5 py-1.5 font-bold uppercase whitespace-nowrap">
                          DATE:
                        </td>
                        <td className="border border-black px-2.5 py-1.5 font-bold text-right whitespace-nowrap">
                          {formatInvoiceDateShort(invoice.invoiceDate)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Main Line-Items Table with subtle centered Mainetti watermark */}
                <div className="relative">
                  {logoDataUrl && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none select-none absolute inset-0 flex items-center justify-center pt-6"
                    >
                      <img
                        src={logoDataUrl}
                        alt=""
                        className="w-[92mm] h-auto object-contain opacity-[0.14]"
                      />
                    </div>
                  )}

                  <table className="relative w-full border-collapse border-x border-t border-black text-[9.5pt] text-black">
                    <thead>
                      <tr className="text-[9pt] font-bold uppercase">
                        <th className="border border-black px-1.5 py-1.5 w-[9%] text-center whitespace-nowrap">
                          SL NO
                        </th>
                        <th className="border border-black px-2 py-1.5 w-[35%] text-center whitespace-nowrap">
                          PRODUCT NAME/DESCRIPTION
                        </th>
                        <th className="border border-black px-1.5 py-1.5 w-[8%] text-center">
                          QTY
                        </th>
                        <th className="border border-black px-1.5 py-1.5 w-[9%] text-center">
                          UNIT
                        </th>
                        <th className="border border-black px-1.5 py-1.5 w-[7%] text-center">
                          BOX
                        </th>
                        <th className="border border-black px-1.5 py-1.5 w-[9%] text-center">
                          KG
                        </th>
                        <th className="border border-black px-1.5 py-1.5 w-[11.5%] text-center whitespace-nowrap">
                          UNIT PRICE
                        </th>
                        <th className="border border-black px-1.5 py-1.5 w-[11.5%] text-center">
                          TOTAL
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {invoice.items.map((item, idx) => (
                        <tr key={item.id || idx} className="align-top">
                          <td className="border-x border-black px-1.5 py-2 text-center font-bold">
                            {idx + 1}
                          </td>
                          <td className="border-x border-black px-2 py-2 text-center font-bold uppercase break-words">
                            {item.description}
                          </td>
                          <td className="border-x border-black px-1.5 py-2 text-center font-bold">
                            {item.qty.toLocaleString('en-US', { maximumFractionDigits: 3 })}
                          </td>
                          <td className="border-x border-black px-1.5 py-2 text-center font-bold uppercase">
                            {item.unit}
                          </td>
                          <td className="border-x border-black px-1.5 py-2 text-center font-bold">
                            {item.boxes}
                          </td>
                          <td className="border-x border-black px-1.5 py-2 text-center font-bold">
                            {formatKg(item.kg)}
                          </td>
                          <td className="border-x border-black px-1.5 py-2 font-bold whitespace-nowrap">
                            <div className="flex items-center justify-between gap-1">
                              <span>{currencySymbol}</span>
                              <span>{formatMoney(item.unitPrice)}</span>
                            </div>
                          </td>
                          <td className="border-x border-black px-1.5 py-2 font-bold whitespace-nowrap">
                            <div className="flex items-center justify-between gap-1">
                              <span>{currencySymbol}</span>
                              <span>{formatMoney(item.lineTotal)}</span>
                            </div>
                          </td>
                        </tr>
                      ))}

                      {/* Adaptive open vertical body keeping single-page A4 proportion */}
                      <tr style={{ height: `${spacerHeightMm}mm` }}>
                        <td className="border-x border-black" />
                        <td className="border-x border-black" />
                        <td className="border-x border-black" />
                        <td className="border-x border-black" />
                        <td className="border-x border-black" />
                        <td className="border-x border-black" />
                        <td className="border-x border-black" />
                        <td className="border-x border-black" />
                      </tr>
                    </tbody>

                    <tfoot>
                      <tr className="font-bold text-black">
                        <td
                          colSpan={2}
                          className="border-x border-t border-black border-b-[4px] border-b-[#b81420] border-double px-2 py-1.5 text-center uppercase"
                        >
                          TOTAL
                        </td>
                        <td className="border-x border-t border-black border-b-[4px] border-b-[#b81420] border-double px-1.5 py-1.5 text-center">
                          {invoice.totalQty.toLocaleString('en-US', { maximumFractionDigits: 3 })}
                        </td>
                        <td className="border-x border-t border-black border-b-[4px] border-b-[#b81420] border-double px-1.5 py-1.5 text-center" />
                        <td className="border-x border-t border-black border-b-[4px] border-b-[#b81420] border-double px-1.5 py-1.5 text-center">
                          {invoice.totalBoxes}
                        </td>
                        <td className="border-x border-t border-black border-b-[4px] border-b-[#b81420] border-double px-1.5 py-1.5 text-center">
                          {formatKg(invoice.totalKg)}
                        </td>
                        <td className="border-x border-t border-black border-b-[4px] border-b-[#b81420] border-double px-1.5 py-1.5" />
                        <td className="border-x border-t border-black border-b-[4px] border-b-[#b81420] border-double px-1.5 py-1.5 whitespace-nowrap">
                          <div className="flex items-center justify-between gap-1">
                            <span>{currencySymbol}</span>
                            <span>{formatMoney(invoice.grandTotal)}</span>
                          </div>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Single right-aligned Authorized Signature (matching PDF) */}
                <div className="pt-[28mm] flex justify-end">
                  <div className="w-[62mm] text-center">
                    <div className="border-t border-black pt-1 text-[9.5pt] font-bold uppercase text-black">
                      AUTHORIZED SIGNATURE
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
