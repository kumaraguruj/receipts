export interface Material {
  itemId: number | null;
  name: string;
  qty: number;
  unit: string;
}

export interface Receipt {
  serialNo: number;
  receiptNo: string;
  /** ISO yyyy-mm-dd */
  date: string;
  donorName: string;
  careOf: string;
  address: string;
  reference: string;
  phoneNo: string;
  mode: string;
  amount: number;
  materials: Material[];
}

export interface ReceiptWithBalance extends Receipt {
  runningValue: number;
}

export interface CatalogItem {
  id: number;
  en: string;
  ta: string;
  required: number;
  unit: string;
  aliases: string[];
  /** "Current requirement" from the sheet; absent in the built-in list. */
  current?: number | null;
  category?: string;
  rate?: number | null;
}

export type RequirementStatus = 'PENDING' | 'PARTIAL' | 'FULFILLED';

export interface RequirementProgress extends CatalogItem {
  received: number;
  pending: number;
  status: RequirementStatus;
}

/** The sheet stores "Pledged"; the app shows it as "Allocated". */
export type AllocationStatus = 'Pledged' | 'Converted' | 'Cancelled';

export interface Allocation {
  id: string;
  date: string;
  donorName: string;
  careOf: string;
  phoneNo: string;
  materials: Material[];
  status: AllocationStatus;
  receiptNo: string;
  receiptSerial: number | null;
  notes: string;
  updatedAt: string;
}

export interface Coverage extends RequirementProgress {
  pledged: number;
  pledgeCount: number;
  /** pending minus pledged; negative when over-allocated */
  free: number;
}

export interface SheetConfig {
  spreadsheetId: string;
  sheetName: string;
  clientId: string;
  autoSync: boolean;
  publicReadOnly: boolean;
}

interface OpMeta {
  ts: number;
  attempts: number;
  lastError: string;
}

export type ReceiptOp = OpMeta &
  ({ type: 'upsert'; serialNo: number; record: Receipt; isNew: boolean } | { type: 'delete'; serialNo: number; isNew?: boolean; record?: undefined });

export type AllocationOp = OpMeta & ({ type: 'upsert'; id: string; record: Allocation } | { type: 'delete'; id: string; record?: undefined });

export type WhatsAppMode = 'deeplink' | 'cloud_api' | 'webhook';

export interface WhatsAppConfig {
  mode: WhatsAppMode;
  phoneId: string;
  templateName: string;
  templateLang: string;
  accessToken: string;
  webhookUrl: string;
  webhookToken: string;
}

export interface Snapshot {
  id: number;
  createdAt: string;
  count: number;
  totalAmt: number;
  data: Receipt[];
}
