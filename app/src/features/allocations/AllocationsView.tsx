import { useMemo } from 'react';
import { computeCoverage } from '../../domain/allocations';
import { useStore } from '../../state/store';
import { AllocationForm } from './AllocationForm';
import { AllocationList } from './AllocationList';
import { CoveragePanel } from './CoveragePanel';

export function AllocationsView() {
  const catalog = useStore(s => s.catalog);
  const receipts = useStore(s => s.receipts);
  const allocations = useStore(s => s.allocations);
  const coverage = useMemo(() => computeCoverage(catalog, receipts, allocations), [catalog, receipts, allocations]);
  return (
    <div id="view-allocations" className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
      <section className="lg:col-span-5 space-y-4 min-w-0">
        <AllocationForm />
        <CoveragePanel coverage={coverage} />
      </section>
      <AllocationList coverage={coverage} />
    </div>
  );
}
