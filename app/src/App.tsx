import type { ComponentType } from 'react';
import { SuggestionLists } from './components/SuggestionLists';
import { AllocationsView } from './features/allocations/AllocationsView';
import { AllReceiptsView } from './features/all-receipts/AllReceiptsView';
import { DashboardView } from './features/dashboard/DashboardView';
import { HubView } from './features/hub/HubView';
import { DeleteReceiptModal } from './features/receipts/DeleteReceiptModal';
import { ReceiptsView } from './features/receipts/ReceiptsView';
import { RequirementsView } from './features/requirements/RequirementsView';
import { ConnectionAlert } from './features/shell/ConnectionAlert';
import { Header } from './features/shell/Header';
import { MobileNav } from './features/shell/Navigation';
import { Toasts } from './features/shell/Toasts';
import { SyncView } from './features/sync/SyncView';
import { WhatsAppModal } from './features/whatsapp/WhatsAppModal';
import { WhatsAppSetupModal } from './features/whatsapp/WhatsAppSetupModal';
import { useStore, type TabId } from './state/store';

const VIEWS: Record<TabId, ComponentType> = {
  receipts: ReceiptsView,
  'all-receipts': AllReceiptsView,
  dashboard: DashboardView,
  requirements: RequirementsView,
  allocations: AllocationsView,
  hub: HubView,
  export: SyncView,
};

export function App() {
  const View = VIEWS[useStore(s => s.tab)];
  const whatsAppReceipt = useStore(s => s.whatsAppReceipt);
  const whatsAppSetupOpen = useStore(s => s.whatsAppSetupOpen);
  return (
    <>
      <Header />
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-3.5 sm:pt-6">
        <View />
      </main>
      <MobileNav />
      <SuggestionLists />
      <ConnectionAlert />
      <Toasts />
      <DeleteReceiptModal />
      {whatsAppReceipt && <WhatsAppModal key={whatsAppReceipt.serialNo} receipt={whatsAppReceipt} />}
      {whatsAppSetupOpen && <WhatsAppSetupModal />}
    </>
  );
}
