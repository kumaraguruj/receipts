import { useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import { cancelConversion, duplicateMessage, resetReceiptForm, saveReceipt, validateReceiptDraft, type DraftErrors } from '../../actions/receipts';
import { getWhatsAppConfig } from '../../actions/whatsapp';
import { CLEAR_BUTTON, INPUT_NUMERIC, LABEL, SAVE_BUTTON } from '../../components/classes';
import { Field, Hint } from '../../components/Field';
import { CAREOFF_CATALOG } from '../../domain/catalog';
import { getTodayISO, isISODate, maskDateInput, plural, toDisplayDate, toISODate } from '../../domain/format';
import { findDuplicateReceiptNo, maxSerial, RECEIPT_MODES } from '../../domain/receipts';
import type { WhatsAppMode } from '../../domain/types';
import { focusField } from '../../lib/browser';
import { patchReceiptDraft, setState, useStore, type ReceiptDraft } from '../../state/store';
import { MaterialPicker } from './MaterialPicker';

const QUICK_AMOUNTS = [100, 500, 1000, 2500, 5000] as const;
const FIELD_IDS: Record<keyof DraftErrors, string> = { receiptNo: 'receipt-no', donorName: 'donor-name', phoneNo: 'phone-no' };
const WHATSAPP_LABEL: Record<WhatsAppMode, string> = { deeplink: 'Direct App', cloud_api: 'Meta Cloud API', webhook: 'Gateway' };
/** A double tap on Save must not be checked as a second, empty receipt. */
const DOUBLE_TAP_MS = 700;

function DateField({ value }: { value: string }) {
  const picker = useRef<HTMLInputElement>(null);
  const iso = toISODate(value);

  function openPicker() {
    const el = picker.current;
    if (!el) return;
    if ('showPicker' in el) el.showPicker();
    else (el as HTMLInputElement).click();
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label htmlFor="receipt-date" className={LABEL}>
          Date <span className="text-red-600">*</span>
        </label>
        <span className="text-[11px] font-mono text-slate-400">DD-MM-YYYY</span>
      </div>
      <div className="relative flex items-center">
        <input
          type="text"
          id="receipt-date"
          maxLength={10}
          inputMode="numeric"
          placeholder="DD-MM-YYYY"
          value={value}
          onChange={e => patchReceiptDraft({ date: maskDateInput(e.target.value) })}
          onBlur={() => {
            if (!value.trim()) patchReceiptDraft({ date: toDisplayDate(getTodayISO()) });
            else if (isISODate(iso)) patchReceiptDraft({ date: toDisplayDate(iso) });
          }}
          className="w-full min-h-[42px] pl-3 pr-10 py-2 rounded-lg bg-white border border-slate-300 text-sm font-mono text-slatex-900 placeholder-slate-400 focus:outline-none focus:border-brand-700 focus:ring-3 focus:ring-brand-700/15 transition tabular-nums"
        />
        <input
          ref={picker}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
          value={isISODate(iso) ? iso : getTodayISO()}
          onChange={e => {
            if (e.target.value) patchReceiptDraft({ date: toDisplayDate(e.target.value) });
          }}
        />
        <button
          type="button"
          title="Pick date from calendar"
          onClick={openPicker}
          className="absolute right-1.5 w-8 h-8 rounded-md flex items-center justify-center text-slate-500 hover:text-brand-700 hover:bg-slate-100 transition cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export function ReceiptForm() {
  const d = useStore(s => s.receiptDraft);
  const receipts = useStore(s => s.receipts);
  const converting = useStore(s => s.allocations.find(a => a.id === s.receiptDraft.allocationId));
  const autoWhatsApp = useStore(s => s.autoWhatsApp);
  useStore(s => s.whatsAppSetupOpen); // the setup button's label is read again when the setup closes
  const [errors, setErrors] = useState<DraftErrors>({});
  const savedAt = useRef(0);

  const editing = d.editSerial !== null;
  const duplicate = findDuplicateReceiptNo(receipts, d.receiptNo, d.editSerial);
  const amount = parseFloat(d.amount) || 0;

  function patch(p: Partial<ReceiptDraft>) {
    setErrors({});
    patchReceiptDraft(p);
  }

  function clear() {
    setErrors({});
    resetReceiptForm();
  }

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    if (Date.now() - savedAt.current < DOUBLE_TAP_MS) return;
    const problems = validateReceiptDraft();
    setErrors(problems);
    const first = Object.keys(problems)[0] as keyof DraftErrors | undefined;
    if (first) {
      focusField(FIELD_IDS[first], { scroll: true });
      return;
    }
    savedAt.current = Date.now();
    void saveReceipt(autoWhatsApp);
  }

  function onKeyDown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') submit(e);
  }

  return (
    <section className="lg:col-span-5 bg-white rounded-xl border border-slate-200 shadow-xs min-w-0">
      <div className="px-4 py-3.5 sm:px-5 border-b border-slate-200 bg-slate-50/70 rounded-t-[1rem] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`w-2.5 h-2.5 rounded-full ${editing ? 'bg-amber-500' : 'bg-brand-600'} shrink-0`}></span>
          <h2 id="form-heading" className="font-display font-bold text-sm sm:text-base text-slatex-900 truncate">
            {editing ? `Editing Receipt #${d.editSerial}` : converting ? 'Receipt from allocation' : 'New Receipt Entry'}
          </h2>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] font-medium text-slate-500">Serial</span>
          <span
            id="next-serial-badge"
            className="px-2.5 py-0.5 rounded-md bg-brand-50 text-brand-800 border border-brand-200 font-mono text-xs font-bold tabular-nums"
          >
            #{d.editSerial ?? maxSerial(receipts) + 1}
          </span>
        </div>
      </div>

      <form id="receipt-form" className="px-4 pb-4 pt-8 sm:px-5 sm:pb-5 sm:pt-9 space-y-4" noValidate onSubmit={submit} onKeyDown={onKeyDown}>
        {converting && (
          <div
            role="status"
            className="px-3 py-2.5 rounded-lg bg-brand-50 border border-brand-200 text-xs text-brand-900 flex items-start justify-between gap-3"
          >
            <span>
              Converting {converting.donorName}'s allocation ({plural(converting.materials.length, 'item')}). Enter the Receipt No and change quantities to what
              was actually received.
            </span>
            <button
              type="button"
              onClick={() => {
                setErrors({});
                cancelConversion();
              }}
              className="font-semibold underline shrink-0 cursor-pointer hover:text-brand-700"
            >
              Cancel
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field
            id="receipt-no"
            type="text"
            label="Receipt No"
            mandatory
            aside={<Hint>Book / Ref #</Hint>}
            placeholder="e.g. 001 or 250"
            className={INPUT_NUMERIC}
            value={d.receiptNo}
            onChange={e => patch({ receiptNo: e.target.value })}
            error={duplicate ? duplicateMessage(duplicate) : errors.receiptNo}
          />
          <DateField value={d.date} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field
            id="donor-name"
            type="text"
            label="Donor Name"
            mandatory
            list="donor-suggestions"
            placeholder="Enter donor name"
            value={d.donorName}
            onChange={e => patch({ donorName: e.target.value })}
            error={errors.donorName}
          />
          <Field
            id="care-of"
            type="text"
            label="Careoff"
            aside={<Hint>{CAREOFF_CATALOG.length} Careoffs</Hint>}
            list="careoff-suggestions"
            placeholder="Select or type Careoff"
            value={d.careOf}
            onChange={e => patch({ careOf: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field
            id="donor-address"
            type="text"
            label="Address"
            aside={<Hint>Street / Area / City</Hint>}
            list="address-suggestions"
            placeholder="Enter donor address"
            value={d.address}
            onChange={e => patch({ address: e.target.value })}
          />
          <Field
            id="receipt-reference"
            type="text"
            label="Reference"
            aside={<Hint>Ref / Remarks / UPI ID</Hint>}
            list="reference-suggestions"
            placeholder="Enter reference or remarks"
            value={d.reference}
            onChange={e => patch({ reference: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field
            id="phone-no"
            type="tel"
            label="Phone No"
            aside={<Hint>10-digit mobile</Hint>}
            maxLength={10}
            inputMode="numeric"
            placeholder="9876543210"
            className={INPUT_NUMERIC}
            value={d.phoneNo}
            onChange={e => patch({ phoneNo: e.target.value })}
            error={errors.phoneNo}
          />
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="amount" className={LABEL}>
                Amount (₹)
              </label>
              <button type="button" onClick={() => patch({ amount: '' })} className="text-[11px] text-slate-400 hover:text-slate-600 cursor-pointer">
                Reset ₹0
              </button>
            </div>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-500 font-semibold text-sm pointer-events-none">₹</span>
              <input
                type="number"
                id="amount"
                min="0"
                step="1"
                inputMode="numeric"
                placeholder="0"
                value={d.amount}
                onChange={e => patch({ amount: e.target.value })}
                className="w-full min-h-[42px] pl-7 pr-3 py-2 rounded-lg bg-white border border-slate-300 text-sm font-semibold text-slatex-900 placeholder-slate-400 focus:outline-none focus:border-brand-700 focus:ring-3 focus:ring-brand-700/15 transition tabular-nums"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[11px] font-medium text-slate-400 mr-0.5">Quick Add:</span>
          {QUICK_AMOUNTS.map(n => (
            <button
              key={n}
              type="button"
              onClick={() => patch({ amount: String(amount + n) })}
              className="min-h-[34px] px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 transition cursor-pointer tabular-nums"
            >
              +₹{n.toLocaleString('en-IN')}
            </button>
          ))}
        </div>

        <div>
          <span id="mode-label" className={`${LABEL} mb-2`}>
            Mode <span className="text-red-600">*</span>
          </span>
          <div id="mode-pill-group" role="group" aria-labelledby="mode-label" className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
            {RECEIPT_MODES.map((mode, i) => (
              <button
                key={mode}
                type="button"
                data-mode={mode}
                aria-pressed={d.mode === mode}
                onClick={() => patch({ mode })}
                className={`mode-pill ${i === RECEIPT_MODES.length - 1 ? 'col-span-2 sm:col-span-1' : ''} min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-semibold border transition cursor-pointer ${
                  d.mode === mode ? 'bg-brand-800 text-white border-brand-800 shadow-xs' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <MaterialPicker />

        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              id="auto-whatsapp-toggle"
              checked={autoWhatsApp}
              onChange={e => setState({ autoWhatsApp: e.target.checked })}
              className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
            />
            <span className="text-xs font-medium text-slate-700">Send WhatsApp thank-you automatically on save</span>
          </label>
          <button
            type="button"
            id="wa-setup-status-btn"
            onClick={() => setState({ whatsAppSetupOpen: true })}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-semibold text-emerald-800 transition cursor-pointer"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
            <span>WhatsApp Setup ({WHATSAPP_LABEL[getWhatsAppConfig().mode]})</span>
          </button>
        </div>

        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <button type="submit" id="submit-btn" className={SAVE_BUTTON}>
            {editing ? 'Update Receipt' : 'Add to sheet'}
          </button>
          <button type="button" id="clear-form-btn" onClick={clear} className={CLEAR_BUTTON}>
            Clear
          </button>
        </div>
        <p className="hidden md:block text-[11px] text-slate-400 text-right">
          Shortcut: <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-[10px]">Ctrl + Enter</kbd> to save
        </p>
      </form>
    </section>
  );
}
