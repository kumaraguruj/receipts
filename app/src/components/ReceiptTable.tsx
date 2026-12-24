import type { ReactNode } from 'react';
import { editReceipt } from '../actions/receipts';
import { formatINR, toDisplayDate } from '../domain/format';
import { modeBadgeClasses, receiptKey } from '../domain/receipts';
import { formatMaterials } from '../domain/requirements';
import type { Receipt, ReceiptWithBalance } from '../domain/types';
import { setState } from '../state/store';

export const ModeBadge = ({ mode }: { mode: string }) => (
  <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${modeBadgeClasses(mode)}`}>{mode}</span>
);

const ACTION = 'min-h-[30px] px-2.5 py-1 rounded-lg border text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1';

const Icon = ({ d }: { d: string }) => (
  <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);

const PENCIL =
  'M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487z';
const BIN =
  'M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0';

export function ReceiptActions({ receipt: r }: { receipt: Receipt }) {
  return (
    <div className="inline-flex items-center justify-end gap-1.5 shrink-0">
      <button
        type="button"
        title="Send WhatsApp Receipt"
        onClick={() => setState({ whatsAppReceipt: r })}
        className={`${ACTION} bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200`}
      >
        <span>WhatsApp</span>
      </button>
      <button
        type="button"
        title="Edit Receipt"
        onClick={() => editReceipt(r.serialNo)}
        className={`${ACTION} bg-brand-50 hover:bg-brand-100 text-brand-700 border-brand-200`}
      >
        <Icon d={PENCIL} />
        <span>Edit</span>
      </button>
      <button
        type="button"
        title="Delete Receipt"
        onClick={() => setState({ deleteSerial: r.serialNo })}
        className={`${ACTION} bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200`}
      >
        <Icon d={BIN} />
        <span>Delete</span>
      </button>
    </div>
  );
}

interface Column {
  title: string;
  /** Name in the stacked phone layout. */
  label: string;
  cell: (r: ReceiptWithBalance) => ReactNode;
  className?: string;
  right?: boolean;
  /** Takes the full card width on phones. */
  full?: boolean;
  isEmpty?: (r: ReceiptWithBalance) => boolean;
}

const text = (title: string, label: string, key: 'receiptNo' | 'careOf' | 'address' | 'reference' | 'phoneNo', className: string, full = false): Column => ({
  title,
  label,
  className,
  full,
  cell: r => r[key] || '—',
  isEmpty: r => !r[key],
});

const COLUMNS: readonly Column[] = [
  { title: 'A · S.No', label: 'S.No', cell: r => r.serialNo, className: 'font-mono text-xs font-bold text-slate-500 tabular-nums' },
  text('B · Rcpt', 'Rcpt', 'receiptNo', 'font-mono text-xs tabular-nums'),
  { title: 'C · Date', label: 'Date', cell: r => toDisplayDate(r.date), className: 'font-mono text-xs whitespace-nowrap tabular-nums' },
  { title: 'D · Donor Name', label: 'Donor Name', cell: r => r.donorName, className: 'font-semibold text-slatex-900', full: true, isEmpty: r => !r.donorName },
  text('E · Careoff', 'Careoff', 'careOf', 'text-slate-600'),
  text('F · Address', 'Address', 'address', 'text-slate-600', true),
  text('G · Reference', 'Reference', 'reference', 'text-slate-600', true),
  text('H · Phone', 'Phone', 'phoneNo', 'font-mono text-xs tabular-nums'),
  { title: 'I · Mode', label: 'Mode', cell: r => <ModeBadge mode={r.mode} /> },
  {
    title: 'J · Amount',
    label: 'Amount',
    cell: r => (r.amount > 0 ? formatINR(r.amount) : '—'),
    className: 'font-semibold tabular-nums',
    right: true,
    isEmpty: r => !(r.amount > 0),
  },
  {
    title: 'K · Materials',
    label: 'Materials',
    cell: r => formatMaterials(r.materials) || '—',
    className: 'text-xs text-amber-900',
    full: true,
    isEmpty: r => r.materials.length === 0,
  },
  { title: 'L · Balance', label: 'Balance', cell: r => formatINR(r.runningValue), className: 'font-mono text-xs text-slate-500 tabular-nums', right: true },
];

interface ReceiptTableProps {
  rows: readonly ReceiptWithBalance[];
  emptyText: string;
  /** Sizes that differ between the two registers. */
  minWidth: string;
  headPadding: string;
  foot?: ReactNode;
}

/** Sheet-style register. On phones each row becomes a card, labelled from data-label (see index.css). */
export function ReceiptTable({ rows, emptyText, minWidth, headPadding, foot }: ReceiptTableProps) {
  return (
    <table className={`rt w-full ${minWidth} text-left border-collapse`}>
      <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        <tr>
          {COLUMNS.map(c => (
            <th key={c.label} className={`${headPadding} px-3 ${c.right ? 'text-right' : ''}`}>
              {c.title}
            </th>
          ))}
          <th className={`${headPadding} px-3 text-right`}>Actions</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200 text-xs sm:text-sm">
        {rows.length === 0 && (
          <tr>
            <td colSpan={COLUMNS.length + 1} className="p-8 text-center text-xs text-slate-400">
              {emptyText}
            </td>
          </tr>
        )}
        {rows.map(r => (
          <tr key={receiptKey(r)} className="hover:bg-slate-50/80 transition">
            {COLUMNS.map(c => (
              <td
                key={c.label}
                data-label={c.label}
                className={`py-2.5 px-3 ${c.right ? 'text-right' : ''} ${c.className ?? ''} ${c.full ? 'rt-full' : ''} ${c.isEmpty?.(r) ? 'rt-empty' : ''}`}
              >
                {c.cell(r)}
              </td>
            ))}
            <td className="rt-actions py-2.5 px-3 text-right whitespace-nowrap">
              <ReceiptActions receipt={r} />
            </td>
          </tr>
        ))}
      </tbody>
      {foot}
    </table>
  );
}
