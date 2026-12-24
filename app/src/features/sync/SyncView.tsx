import { BackupPanel } from './BackupPanel';
import { ConnectPanel } from './ConnectPanel';

export function SyncView() {
  return (
    <div id="view-export" className="space-y-4 sm:space-y-6">
      <ConnectPanel />
      <BackupPanel />
    </div>
  );
}
