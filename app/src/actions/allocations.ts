import { newAllocationId, normalizeAllocation, shortDeliveries } from '../domain/allocations';
import { getTodayISO } from '../domain/format';
import { normalizeReceiptNo } from '../domain/receipts';
import { catalogItemFor } from '../domain/requirements';
import type { Allocation, AllocationStatus, Receipt } from '../domain/types';
import { setAllocations } from '../state/persist';
import { emptyAllocationDraft, getState, setState, toast } from '../state/store';
import { flushAllocations, queueAllocationOp } from '../sync/allocationSync';
import { canWrite } from '../sync/connection';
import { editReceipt } from './receipts';

async function persist(record: Allocation, done: string): Promise<Allocation> {
  const { allocations, catalog } = getState();
  const saved = normalizeAllocation({ ...record, updatedAt: new Date().toISOString() }, catalog);
  setAllocations(allocations.some(a => a.id === saved.id) ? allocations.map(a => (a.id === saved.id ? saved : a)) : [...allocations, saved]);
  queueAllocationOp({ type: 'upsert', id: saved.id, record: saved });
  if (!canWrite()) {
    toast(`${done} on this device. It goes to the sheet once you sign in.`, 'info');
    return saved;
  }
  const result = await flushAllocations();
  if (result.ok) toast(`${done} & synced to Google Sheet`);
  else toast(`${done} on this device, but NOT written to Google Sheet: ${result.error}. It will retry automatically.`, 'error');
  return saved;
}

export const resetAllocationForm = (): void => setState({ allocationDraft: emptyAllocationDraft() });

/** Saves a draft the form has already checked. */
export async function saveAllocation(): Promise<void> {
  const { allocationDraft: d, allocations } = getState();
  const prev = allocations.find(a => a.id === d.editId);
  const record: Allocation = {
    receiptNo: '',
    receiptSerial: null,
    updatedAt: '',
    ...prev,
    id: prev?.id ?? newAllocationId(),
    date: d.date || getTodayISO(),
    donorName: d.donorName.trim(),
    careOf: d.careOf.trim(),
    phoneNo: d.phoneNo.replace(/\D/g, ''),
    materials: d.materials,
    status: prev?.status ?? 'Pledged',
    notes: d.notes.trim(),
  };
  resetAllocationForm();
  setState({ allocStatus: record.status });
  await persist(record, prev ? 'Allocation updated' : 'Allocation saved');
}

export function editAllocation(id: string): void {
  const { allocations, catalog } = getState();
  const a = allocations.find(x => x.id === id);
  if (!a) return;
  setState({
    tab: 'allocations',
    allocationDraft: {
      ...emptyAllocationDraft(),
      editId: a.id,
      donorName: a.donorName,
      careOf: a.careOf,
      phoneNo: a.phoneNo,
      date: a.date,
      notes: a.notes,
      materials: a.materials.map(m => ({ ...m, itemId: catalogItemFor(catalog, m)?.id ?? m.itemId })),
    },
  });
  document.getElementById('view-allocations')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export async function setAllocationStatus(id: string, status: AllocationStatus): Promise<void> {
  const a = getState().allocations.find(x => x.id === id);
  if (!a) return;
  const unlinked = status === 'Pledged' ? { receiptNo: '', receiptSerial: null } : {};
  await persist({ ...a, ...unlinked, status }, status === 'Cancelled' ? 'Allocation cancelled' : 'Allocation reopened');
}

export async function deleteAllocation(id: string): Promise<void> {
  const { allocations, allocationDraft } = getState();
  setAllocations(allocations.filter(a => a.id !== id));
  queueAllocationOp({ type: 'delete', id });
  if (allocationDraft.editId === id) resetAllocationForm();
  if (!canWrite()) {
    toast('Allocation deleted on this device.', 'info');
    return;
  }
  const result = await flushAllocations();
  if (result.ok) toast('Allocation deleted & synced to Google Sheet');
  else toast(`Deleted on this device, but NOT from Google Sheet: ${result.error}. It will retry automatically.`, 'error');
}

/** After the receipt is saved: links it and notes anything that came in short. */
export async function markAllocationConverted(id: string, receipt: Receipt): Promise<void> {
  const { allocations, catalog } = getState();
  const a = allocations.find(x => x.id === id);
  if (!a) return;
  const short = shortDeliveries(a, receipt, catalog);
  const note = short.length ? `Received less: ${short.join(', ')}` : '';
  await persist(
    {
      ...a,
      status: 'Converted',
      receiptNo: receipt.receiptNo,
      receiptSerial: receipt.serialNo,
      notes: [a.notes, note].filter(Boolean).join(' | '),
    },
    `Allocation linked to Receipt No ${receipt.receiptNo}`,
  );
}

export function openAllocationReceipt(a: Allocation): void {
  const { receipts } = getState();
  const key = normalizeReceiptNo(a.receiptNo);
  const matches = receipts.filter(r => normalizeReceiptNo(r.receiptNo) === key);
  const found = matches.find(r => r.serialNo === a.receiptSerial) ?? matches[0];
  if (found) editReceipt(found.serialNo);
  else toast(`Receipt No ${a.receiptNo} is no longer in the register. Reopen the allocation if it should be converted again.`, 'error');
}
