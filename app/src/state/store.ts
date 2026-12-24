import { create } from 'zustand';
import type { CoverageMode } from '../domain/allocations';
import { BUILT_IN_CATALOG } from '../domain/catalog';
import type { Severity, SkippedRequirement } from '../domain/issues';
import { NO_FILTERS, type ReceiptFilters } from '../domain/receipts';
import type { Allocation, AllocationOp, AllocationStatus, CatalogItem, Material, Receipt, ReceiptOp, RequirementStatus, SheetConfig } from '../domain/types';
import type { ListId } from '../domain/paging';
import type { ListPage } from './paging';
import { getTodayISO, toDisplayDate } from '../domain/format';

export type TabId = 'receipts' | 'all-receipts' | 'dashboard' | 'requirements' | 'allocations' | 'hub' | 'export';
export type ToastType = 'success' | 'error' | 'info';

export interface ReceiptDraft {
  editSerial: number | null;
  /** Set while a material allocation is being turned into this receipt. */
  allocationId: string;
  receiptNo: string;
  /** As typed, dd-mm-yyyy */
  date: string;
  donorName: string;
  careOf: string;
  address: string;
  reference: string;
  phoneNo: string;
  amount: string;
  mode: string;
  materials: Material[];
  itemId: number | null;
  qty: string;
}

export interface AllocationDraft {
  editId: string;
  donorName: string;
  careOf: string;
  phoneNo: string;
  date: string;
  notes: string;
  materials: Material[];
  search: string;
  itemId: number | null;
  qty: string;
}

export const emptyReceiptDraft = (): ReceiptDraft => ({
  editSerial: null,
  allocationId: '',
  receiptNo: '',
  date: toDisplayDate(getTodayISO()),
  donorName: '',
  careOf: '',
  address: '',
  reference: '',
  phoneNo: '',
  amount: '',
  mode: 'Cash',
  materials: [],
  itemId: null,
  qty: '',
});

export const emptyAllocationDraft = (): AllocationDraft => ({
  editId: '',
  donorName: '',
  careOf: '',
  phoneNo: '',
  date: getTodayISO(),
  notes: '',
  materials: [],
  search: '',
  itemId: null,
  qty: '',
});

export const DEFAULT_CONFIG: SheetConfig = {
  spreadsheetId: '',
  sheetName: 'Receipts',
  clientId: '',
  autoSync: true,
  publicReadOnly: false,
};

export interface AppState {
  tab: TabId;
  receipts: Receipt[];
  allocations: Allocation[];
  catalog: readonly CatalogItem[];
  requirementsFromSheet: boolean;
  /** Requirements rows of the last sheet read that the app could not use. */
  skippedRequirements: readonly SkippedRequirement[];
  receiptOutbox: ReceiptOp[];
  allocationOutbox: AllocationOp[];

  config: SheetConfig;
  token: string | null;
  tokenExpiresAt: number;
  /** Signed in at some point in this tab, so a missing token means it expired. */
  hadSignIn: boolean;
  online: boolean;
  /** Failed sheet requests in a row, and the latest reason in plain words. */
  failures: number;
  lastError: string;
  diagnostic: { message: string; type: ToastType } | null;

  toasts: { id: number; message: string; type: ToastType }[];
  receiptDraft: ReceiptDraft;
  allocationDraft: AllocationDraft;
  deleteSerial: number | null;
  whatsAppReceipt: Receipt | null;
  whatsAppSetupOpen: boolean;
  /** Open WhatsApp with the thank-you message whenever a receipt is saved. */
  autoWhatsApp: boolean;
  lastBackupAt: string;

  /** View choices that survive switching tabs. */
  recentLimit: number;
  registerMode: 'feed' | 'table';
  registerSearch: string;
  registerFilters: ReceiptFilters;
  dashFilters: ReceiptFilters;
  dashAllCareoffs: boolean;
  dashEmptyBooks: boolean;
  reqSearch: string;
  reqStatus: RequirementStatus | 'ALL';
  allocStatus: AllocationStatus | 'All';
  allocSearch: string;
  coverageMode: CoverageMode;
  hubSeverity: Severity | 'all';
  hubDismissed: readonly string[];
  listPages: Partial<Record<ListId, ListPage>>;
  pageSizes: Partial<Record<ListId, number>>;
}

export const useStore = create<AppState>()(() => ({
  tab: 'receipts',
  receipts: [],
  allocations: [],
  catalog: BUILT_IN_CATALOG,
  requirementsFromSheet: false,
  skippedRequirements: [],
  receiptOutbox: [],
  allocationOutbox: [],
  config: DEFAULT_CONFIG,
  token: null,
  tokenExpiresAt: 0,
  hadSignIn: false,
  online: true,
  failures: 0,
  lastError: '',
  diagnostic: null,
  toasts: [],
  receiptDraft: emptyReceiptDraft(),
  allocationDraft: emptyAllocationDraft(),
  deleteSerial: null,
  whatsAppReceipt: null,
  whatsAppSetupOpen: false,
  autoWhatsApp: false,
  lastBackupAt: '',
  recentLimit: 5,
  registerMode: 'feed',
  registerSearch: '',
  registerFilters: NO_FILTERS,
  dashFilters: NO_FILTERS,
  dashAllCareoffs: false,
  dashEmptyBooks: true,
  reqSearch: '',
  reqStatus: 'ALL',
  allocStatus: 'Pledged',
  allocSearch: '',
  coverageMode: 'pledged',
  hubSeverity: 'all',
  hubDismissed: [],
  listPages: {},
  pageSizes: {},
}));

export const getState = useStore.getState;
export const setState = useStore.setState;

const TOAST_MS = 3500;
let toastId = 0;

export function toast(message: string, type: ToastType = 'success'): void {
  const id = ++toastId;
  setState(s => ({ toasts: [...s.toasts, { id, message, type }] }));
  setTimeout(() => setState(s => ({ toasts: s.toasts.filter(t => t.id !== id) })), TOAST_MS);
}

export const patchReceiptDraft = (patch: Partial<ReceiptDraft>): void => setState(s => ({ receiptDraft: { ...s.receiptDraft, ...patch } }));

export const patchAllocationDraft = (patch: Partial<AllocationDraft>): void => setState(s => ({ allocationDraft: { ...s.allocationDraft, ...patch } }));
