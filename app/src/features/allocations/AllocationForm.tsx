import { useMemo, useState, type SyntheticEvent } from 'react';
import { resetAllocationForm, saveAllocation } from '../../actions/allocations';
import { CLEAR_BUTTON, INPUT_NUMERIC, SAVE_BUTTON } from '../../components/classes';
import { Field } from '../../components/Field';
import { computeCoverage } from '../../domain/allocations';
import { focusField } from '../../lib/browser';
import { getState, patchAllocationDraft, useStore, type AllocationDraft } from '../../state/store';
import { addDraftItem, AllocationItems } from './AllocationItems';

export function AllocationForm() {
  const d = useStore(s => s.allocationDraft);
  const catalog = useStore(s => s.catalog);
  const receipts = useStore(s => s.receipts);
  const allocations = useStore(s => s.allocations);
  const editing = allocations.find(a => a.id === d.editId);
  const [error, setError] = useState('');
  // The allocation being edited is left out, so its own quantities do not count against it.
  const coverage = useMemo(() => computeCoverage(catalog, receipts, allocations, d.editId), [catalog, receipts, allocations, d.editId]);

  function patch(p: Partial<AllocationDraft>) {
    setError('');
    patchAllocationDraft(p);
  }

  function fail(message: string, fieldId: string) {
    setError(message);
    focusField(fieldId, { scroll: true });
  }

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    setError('');
    const phone = d.phoneNo.replace(/\D/g, '');
    if (!d.donorName.trim()) return fail('Please enter donor name.', 'alloc-donor');
    if (phone && phone.length !== 10) return fail('Phone number must be 10 digits.', 'alloc-phone');
    if (d.itemId && parseFloat(d.qty) > 0) addDraftItem(); // picked with a quantity but not yet added counts too
    if (getState().allocationDraft.materials.length === 0) return fail('Add at least one item with a quantity.', 'alloc-item-search');
    void saveAllocation();
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs">
      <div className="px-4 py-3.5 sm:px-5 border-b border-slate-200 bg-slate-50/70 rounded-t-[1rem] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`w-2.5 h-2.5 rounded-full ${editing ? 'bg-amber-500' : 'bg-brand-600'} shrink-0`}></span>
          <h2 id="alloc-form-heading" className="font-display font-bold text-sm sm:text-base text-slatex-900 truncate">
            {editing ? `Editing allocation · ${editing.donorName}` : 'New Material Allocation'}
          </h2>
        </div>
        <span className="text-[11px] text-slate-500 shrink-0">Promised, not yet received</span>
      </div>

      <form id="alloc-form" className="px-4 pb-4 pt-8 sm:px-5 sm:pb-5 sm:pt-9 space-y-4" noValidate onSubmit={submit}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field
            id="alloc-donor"
            type="text"
            label="Donor Name"
            mandatory
            list="donor-suggestions"
            placeholder="Enter donor name"
            autoComplete="off"
            value={d.donorName}
            onChange={e => patch({ donorName: e.target.value })}
          />
          <Field
            id="alloc-careof"
            type="text"
            label="Careoff"
            list="careoff-suggestions"
            placeholder="Select or type Careoff"
            autoComplete="off"
            value={d.careOf}
            onChange={e => patch({ careOf: e.target.value })}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field
            id="alloc-phone"
            type="tel"
            label="Phone"
            inputMode="numeric"
            maxLength={14}
            placeholder="10-digit mobile"
            className={INPUT_NUMERIC}
            value={d.phoneNo}
            onChange={e => patch({ phoneNo: e.target.value })}
          />
          <Field id="alloc-date" type="date" label="Date allocated" className="font-mono" value={d.date} onChange={e => patch({ date: e.target.value })} />
        </div>
        <AllocationItems coverage={coverage} />
        <Field
          id="alloc-notes"
          type="text"
          label="Notes"
          placeholder="e.g. Will bring on 20 Dec morning"
          value={d.notes}
          onChange={e => patch({ notes: e.target.value })}
        />
        {error && (
          <p id="alloc-error" className="text-xs text-red-600 font-medium" role="alert">
            {error}
          </p>
        )}
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <button type="submit" id="alloc-submit-btn" className={SAVE_BUTTON}>
            {editing ? 'Update allocation' : 'Save allocation'}
          </button>
          <button
            type="button"
            className={CLEAR_BUTTON}
            onClick={() => {
              setError('');
              resetAllocationForm();
            }}
          >
            Clear
          </button>
        </div>
      </form>
    </div>
  );
}
