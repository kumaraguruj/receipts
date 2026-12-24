import { deletePrompt, deleteReceipt } from '../../actions/receipts';
import { Modal } from '../../components/Modal';
import { setState, useStore } from '../../state/store';

const BUTTON = 'min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer';

export function DeleteReceiptModal() {
  const receipt = useStore(s => s.receipts.find(r => r.serialNo === s.deleteSerial));
  if (!receipt) return null;
  const close = () => setState({ deleteSerial: null });
  return (
    <Modal id="delete-modal" label="Delete receipt" onClose={close} overlay="bg-slate-900/50" panel="rounded-xl max-w-sm">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0 font-bold">!</div>
        <div>
          <h3 className="font-display font-bold text-base text-slatex-900">Delete Receipt Entry?</h3>
          <p id="delete-modal-desc" className="text-xs text-slate-600 mt-1">
            {deletePrompt(receipt)}
          </p>
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 pt-2">
        <button type="button" onClick={close} className={`${BUTTON} bg-slate-100 hover:bg-slate-200 text-slate-700`}>
          Cancel
        </button>
        <button
          type="button"
          id="confirm-delete-btn"
          className={`${BUTTON} bg-red-600 hover:bg-red-700 text-white`}
          onClick={() => {
            close();
            void deleteReceipt(receipt.serialNo);
          }}
        >
          Delete Row
        </button>
      </div>
    </Modal>
  );
}
