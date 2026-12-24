import { formatINR, getTodayISO, isISODate, toDisplayDate, toISODate } from '../domain/format';
import { findDuplicateReceiptNo, maxSerial, NO_FILTERS } from '../domain/receipts';
import { catalogItemFor, computeProgress } from '../domain/requirements';
import type { Receipt } from '../domain/types';
import { focusField, scrollToTop } from '../lib/browser';
import { setReceipts } from '../state/persist';
import { emptyReceiptDraft, getState, patchReceiptDraft, setState, toast, type TabId } from '../state/store';
import { flushReceipts, pullFromSheet, queueReceiptOp } from '../sync/receiptSync';
import { syncAllocations } from '../sync/allocationSync';
import { canRead, canWrite } from '../sync/connection';
import { markAllocationConverted } from './allocations';
import { autoSendReceipt } from './whatsapp';
import { setListPage } from '../state/paging';

export function openTab(tab: TabId): void {
  setState({ tab });
  if (tab === 'allocations' && canRead()) void syncAllocations(true);
}

/** Shows a whole receipt book: other filters are cleared so they cannot hide any of its receipts. */
export function openBookInRegister(bookNo: number): void {
  setState({ registerSearch: '', registerFilters: { ...NO_FILTERS, books: [String(bookNo)] } });
  setListPage('all-receipts', null); // the same book may have been left on a later page
  openTab('all-receipts');
  setTimeout(() => window.scrollTo(0, 0), 0);
}

export const resetReceiptForm = (): void => setState({ receiptDraft: emptyReceiptDraft() });

export interface DraftErrors {
  receiptNo?: string;
  donorName?: string;
  phoneNo?: string;
}

/** Reports the first problem only, in the order the form checks them. */
export function validateReceiptDraft(): DraftErrors {
  const { receiptDraft: d, receipts } = getState();
  const phone = d.phoneNo.replace(/\D/g, '');
  if (!d.donorName.trim()) return { donorName: 'Please enter donor name.' };
  if (phone && phone.length !== 10) return { phoneNo: 'Enter a valid 10-digit mobile number.' };
  if (!d.receiptNo.trim()) return { receiptNo: 'Please enter receipt number.' };
  const dup = findDuplicateReceiptNo(receipts, d.receiptNo, d.editSerial);
  if (dup) {
    toast(`Not saved: Receipt No ${dup.receiptNo} already exists (#${dup.serialNo} ${dup.donorName}).`, 'error');
    return { receiptNo: duplicateMessage(dup) };
  }
  return {};
}

export const duplicateMessage = (dup: Receipt): string =>
  `Receipt No ${dup.receiptNo} is already used by #${dup.serialNo} ${dup.donorName} (${toDisplayDate(dup.date)}).`;

/** Sends a queued receipt change and says what happened. Returns the serial the sheet settled on. */
async function sendSavedReceipt(serialNo: number): Promise<number> {
  const { config } = getState();
  if (!config.spreadsheetId) {
    toast(`Saved Receipt #${serialNo} locally!`);
    return serialNo;
  }
  if (!canWrite()) {
    toast(`Saved Receipt #${serialNo} on this device only. It goes to the Google Sheet once you sign in.`, 'info');
    return serialNo;
  }
  const result = await flushReceipts();
  const mine = result.written.find(w => w.type === 'upsert' && w.from === serialNo);
  const finalSerial = mine?.serialNo ?? serialNo;
  if (result.ok) {
    const moved = finalSerial !== serialNo ? ` (another device took #${serialNo}, so this is #${finalSerial})` : '';
    toast(`Saved Receipt #${finalSerial} & synced to Google Sheet${moved}`);
  } else if (mine) {
    toast(`Saved Receipt #${finalSerial} to Google Sheet. ${result.pending} older change(s) still pending: ${result.error}`, 'info');
  } else {
    toast(`Saved #${serialNo} on this device, but NOT written to Google Sheet: ${result.error}. It will retry automatically.`, 'error');
  }
  return finalSerial;
}

/** Saves a draft that has passed validateReceiptDraft. */
export async function saveReceipt(sendWhatsApp: boolean): Promise<void> {
  const { receiptDraft: d, receipts, config } = getState();
  const typedDate = toISODate(d.date);
  const isEdit = d.editSerial !== null && receipts.some(r => r.serialNo === d.editSerial);
  const record: Receipt = {
    serialNo: isEdit ? d.editSerial! : maxSerial(receipts) + 1,
    receiptNo: d.receiptNo.trim(),
    date: isISODate(typedDate) ? typedDate : getTodayISO(),
    donorName: d.donorName.trim(),
    careOf: d.careOf.trim(),
    address: d.address.trim(),
    reference: d.reference.trim(),
    phoneNo: d.phoneNo.replace(/\D/g, ''),
    mode: d.mode,
    amount: parseFloat(d.amount) || 0,
    materials: d.materials,
  };

  setReceipts(isEdit ? receipts.map(r => (r.serialNo === record.serialNo ? record : r)) : [...receipts, record]);
  if (config.spreadsheetId) queueReceiptOp({ type: 'upsert', record, isNew: !isEdit });
  resetReceiptForm();
  // Before the sheet write: opening WhatsApp counts as a popup unless it follows the tap directly.
  if (sendWhatsApp && record.phoneNo) void autoSendReceipt(record);

  const serialNo = await sendSavedReceipt(record.serialNo);
  if (d.allocationId && !isEdit) await markAllocationConverted(d.allocationId, { ...record, serialNo });
  await pullFromSheet(true);
}

export function editReceipt(serialNo: number): void {
  const r = getState().receipts.find(x => x.serialNo === serialNo);
  if (!r) return;
  setState({
    tab: 'receipts',
    receiptDraft: {
      ...emptyReceiptDraft(),
      editSerial: r.serialNo,
      receiptNo: r.receiptNo,
      date: toDisplayDate(r.date),
      donorName: r.donorName,
      careOf: r.careOf,
      address: r.address,
      reference: r.reference,
      phoneNo: r.phoneNo,
      amount: r.amount ? String(r.amount) : '',
      mode: r.mode,
      materials: r.materials,
    },
  });
  scrollToTop();
}

export function deletePrompt(r: Receipt): string {
  const amount = r.amount ? ` · ${formatINR(r.amount)}` : '';
  return `Delete Serial #${r.serialNo} (${r.donorName}${amount}) from the app and Google Sheet, and recalculate balances?`;
}

/** Serial numbers are permanent: deleting a row never renumbers the others. */
export async function deleteReceipt(serialNo: number): Promise<void> {
  const { receipts, config, receiptDraft } = getState();
  setReceipts(receipts.filter(r => r.serialNo !== serialNo));
  if (receiptDraft.editSerial === serialNo) resetReceiptForm();
  if (!config.spreadsheetId) {
    toast(`Deleted #${serialNo} locally!`);
    return;
  }
  queueReceiptOp({ type: 'delete', serialNo });
  if (!canWrite()) {
    toast(`Deleted #${serialNo} on this device. The Google Sheet row is deleted once you sign in.`, 'info');
    return;
  }
  const result = await flushReceipts();
  if (result.ok) toast(`Deleted #${serialNo} & synced to Google Sheet!`);
  else toast(`Deleted #${serialNo} on this device, but NOT from Google Sheet: ${result.error}. It will retry automatically.`, 'error');
  await pullFromSheet(true);
}

/** Starts a material receipt for one requirement, with what is still pending filled in. */
export function logDonation(itemId: number): void {
  const { catalog, receipts } = getState();
  const item = computeProgress(catalog, receipts).find(p => p.id === itemId);
  if (!item) return;
  setState({ tab: 'receipts' });
  patchReceiptDraft({ mode: 'Annadhanam', itemId, qty: String(item.pending > 0 ? item.pending : item.required) });
  focusField('donor-name');
  scrollToTop();
}

export function convertAllocation(id: string): void {
  const { allocations, catalog } = getState();
  const a = allocations.find(x => x.id === id);
  if (!a) return;
  if (a.status !== 'Pledged') {
    toast(`This allocation is already ${a.status.toLowerCase()}.`, 'info');
    return;
  }
  setState({
    tab: 'receipts',
    receiptDraft: {
      ...emptyReceiptDraft(),
      allocationId: a.id,
      donorName: a.donorName,
      careOf: a.careOf,
      phoneNo: a.phoneNo,
      mode: 'Annadhanam',
      materials: a.materials.map(m => {
        const item = catalogItemFor(catalog, m);
        return item ? { itemId: item.id, name: item.en, qty: m.qty, unit: item.unit } : m;
      }),
    },
  });
  scrollToTop();
  focusField('receipt-no');
}

export function cancelConversion(): void {
  resetReceiptForm();
  toast('Conversion cancelled. The allocation is still open.', 'info');
}
