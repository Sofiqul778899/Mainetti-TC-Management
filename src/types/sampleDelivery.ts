export interface SampleCustomer {
  id: string;
  company: string;
  contactPerson: string;
  designation: string;
  address: string;
  country: string;
  email: string;
  phone: string;
  mobile: string;
  createdBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface SampleCustomerInput {
  company: string;
  contactPerson: string;
  designation: string;
  address: string;
  country: string;
  email: string;
  phone: string;
  mobile: string;
}

export type SampleCustomerSortKey =
  | 'company'
  | 'contactPerson'
  | 'designation'
  | 'country'
  | 'email'
  | 'phone'
  | 'mobile'
  | 'updatedAt';

export type SampleInvoiceStatus = 'Pending' | 'In Transit' | 'Delivered' | 'Delayed';

export interface SampleInvoiceItem {
  id: string;
  lineNo: number;
  description: string;
  qty: number;
  unit: string;
  boxes: number;
  kg: number;
  unitPrice: number;
  lineTotal: number;
}

export interface SampleInvoiceItemInput {
  id?: string;
  description: string;
  qty: number;
  unit: string;
  boxes: number;
  kg: number;
  unitPrice: number;
}

export interface SampleInvoice {
  id: string;
  invoiceNo: string;
  invoiceSeq: number | null;
  invoiceDate: string;
  customerId: string;
  customerCompany: string;
  customerContact: string;
  customerAddress: string;
  customerCountry: string;
  courierName: string;
  awbNumber: string;
  expectedDeliveryDate: string;
  actualDeliveryDate: string;
  currency: string;
  totalQty: number;
  totalBoxes: number;
  totalKg: number;
  grandTotal: number;
  status: SampleInvoiceStatus;
  remarks: string;
  items: SampleInvoiceItem[];
  createdBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface SampleInvoiceInput {
  invoiceNo: string;
  invoiceDate: string;
  customerId: string;
  customerCompany: string;
  customerContact: string;
  customerAddress: string;
  customerCountry: string;
  courierName: string;
  awbNumber: string;
  expectedDeliveryDate: string;
  actualDeliveryDate: string;
  currency: string;
  remarks: string;
  items: SampleInvoiceItemInput[];
}

export type SampleInvoiceSortKey =
  | 'invoiceNo'
  | 'invoiceDate'
  | 'customerCompany'
  | 'courierName'
  | 'expectedDeliveryDate'
  | 'actualDeliveryDate'
  | 'totalQty'
  | 'totalBoxes'
  | 'totalKg'
  | 'grandTotal'
  | 'status';

export const SAMPLE_CURRENCIES = ['USD', 'EUR', 'GBP', 'BDT', 'HKD', 'CNY'] as const;

export const SAMPLE_UNITS = ['PCS', 'SET', 'PACK', 'ROLL', 'KG', 'BOX', 'DOZ', 'MTR'] as const;

export const SAMPLE_COURIERS = [
  'DHL',
  'FedEx',
  'UPS',
  'Aramex',
  'TNT',
  'EMS',
  'DPD',
  'Blue Dart',
  'Sundarban Courier',
  'SA Paribahan',
  'Hand Carry',
] as const;
