import { toDisplayDate } from '../domain/format';
import { findingId, type Finding, type Issue, type ReceiptPatch } from '../domain/issues';
import { setHubDismissed } from '../state/persist';
import { getState, patchReceiptDraft, toast } from '../state/store';
import { markAllocationConverted } from './allocations';
import { editReceipt } from './receipts';

/** Opens the receipt with the likely correction filled in. The person checks it and presses Save. */
export function editWithSuggestion(serialNo: number, patch: ReceiptPatch): void {
  editReceipt(serialNo);
  const { date, ...rest } = patch;
  patchReceiptDraft({ ...rest, ...(date ? { date: toDisplayDate(date) } : {}) });
  toast('The suggestion is filled in. Check it, then save the receipt.', 'info');
}

/** Marks the allocation as received on a receipt that is already in the register. */
export async function linkAllocation(allocationId: string, serialNo: number): Promise<void> {
  const { receipts, allocations } = getState();
  const receipt = receipts.find(r => r.serialNo === serialNo);
  const allocation = allocations.find(a => a.id === allocationId);
  if (!receipt || allocation?.status !== 'Pledged') {
    toast('This has changed since the list was made. Please look again.', 'error');
    return;
  }
  await markAllocationConverted(allocationId, receipt);
}

export function dismissFinding(issue: Issue, finding: Finding): void {
  setHubDismissed([...new Set([...getState().hubDismissed, findingId(issue, finding)])]);
}

export function restoreFinding(issue: Issue, finding: Finding): void {
  const id = findingId(issue, finding);
  setHubDismissed(getState().hubDismissed.filter(x => x !== id));
}
