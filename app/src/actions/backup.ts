import { escapeHTML, getTodayISO, toDisplayDate } from '../domain/format';
import { normalizeReceipts, withRunningBalance } from '../domain/receipts';
import { computeProgress, formatMaterials } from '../domain/requirements';
import type { Snapshot } from '../domain/types';
import { downloadText } from '../lib/browser';
import { KEYS, readLocalArray, writeLocal } from '../lib/storage';
import { setReceipts } from '../state/persist';
import { getState, setState, toast } from '../state/store';

const MAX_SNAPSHOTS = 10;

export function downloadJSONBackup(): void {
  const { receipts, catalog } = getState();
  const payload = {
    app: 'Receipts 2026 — Sri Ayyappa Swami Seva Sangam',
    exportedAt: new Date().toISOString(),
    receipts: withRunningBalance(receipts),
    requirements: computeProgress(catalog, receipts),
  };
  downloadText(JSON.stringify(payload, null, 2), `Receipts_2026_Full_Backup_${getTodayISO()}.json`, 'application/json');
  setState({ lastBackupAt: new Date().toLocaleTimeString('en-IN') });
  toast('Full local JSON backup downloaded!');
}

function htmlTable(title: string, headers: string[], rows: (string | number)[][]): string {
  const cells = (tag: string, values: (string | number)[]) =>
    `<tr>${values.map(v => `<${tag}>${typeof v === 'number' ? v : escapeHTML(v)}</${tag}>`).join('')}</tr>`;
  return `<h3>${escapeHTML(title)}</h3><table border="1">${cells('th', headers)}${rows.map(r => cells('td', r)).join('')}</table>`;
}

export function downloadExcelBackup(): void {
  const { receipts, catalog } = getState();
  const receiptTable = htmlTable(
    'Receipts 2026',
    ['Serial No', 'Receipt No', 'Date', 'Donor Name', 'Careoff', 'Address', 'Reference', 'Phone No', 'Mode', 'Amount', 'Materials', 'Running Value'],
    withRunningBalance(receipts).map(r => [
      r.serialNo,
      r.receiptNo,
      toDisplayDate(r.date),
      r.donorName,
      r.careOf,
      r.address,
      r.reference,
      r.phoneNo,
      r.mode,
      r.amount,
      formatMaterials(r.materials),
      r.runningValue,
    ]),
  );
  const reqTable = htmlTable(
    `Requirements (${catalog.length} Items)`,
    ['#', 'English', 'Tamil', 'Required', 'Received', 'Pending', 'Unit', 'Status'],
    computeProgress(catalog, receipts).map(i => [i.id, i.en, i.ta, i.required, i.received, i.pending, i.unit, i.status]),
  );
  downloadText(
    `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"></head><body>${receiptTable}<br/>${reqTable}</body></html>`,
    `Receipts_2026_Workbook_${getTodayISO()}.xls`,
    'application/vnd.ms-excel',
  );
  toast('Excel (.xls) workbook downloaded!');
}

export const loadSnapshots = (): Snapshot[] => readLocalArray<Snapshot>(KEYS.snapshots);

export function saveSnapshot(): Snapshot[] {
  const { receipts } = getState();
  const snapshots = [
    {
      id: Date.now(),
      createdAt: new Date().toLocaleString('en-IN'),
      count: receipts.length,
      totalAmt: receipts.reduce((s, r) => s + r.amount, 0),
      data: receipts,
    },
    ...loadSnapshots(),
  ].slice(0, MAX_SNAPSHOTS);
  if (writeLocal(KEYS.snapshots, snapshots)) toast('Saved snapshot to local browser vault!');
  else toast('Could not save local snapshot.', 'error');
  return loadSnapshots();
}

export function restoreSnapshot(snapshot: Snapshot): void {
  const receipts = normalizeReceipts(snapshot.data, getState().catalog);
  setReceipts(receipts);
  toast(`Restored snapshot (${receipts.length} rows)!`);
}

export async function restoreBackupFile(file: File): Promise<void> {
  try {
    const parsed = JSON.parse(await file.text()) as unknown;
    const rows = Array.isArray(parsed) ? parsed : (parsed as { receipts?: unknown } | null)?.receipts;
    if (!Array.isArray(rows)) throw new Error('Invalid backup format');
    const receipts = normalizeReceipts(rows, getState().catalog);
    setReceipts(receipts);
    toast(`Restored ${receipts.length} receipts from backup file!`);
  } catch {
    toast('Invalid JSON backup file.', 'error');
  }
}
