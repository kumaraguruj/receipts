import { ReceiptForm } from './ReceiptForm';
import { RecentReceipts } from './RecentReceipts';

export function ReceiptsView() {
  return (
    <div id="view-receipts" className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
      <ReceiptForm />
      <RecentReceipts />
    </div>
  );
}
