import { allocStatusLabel, rateUnit, summarizeCoverage, valueOf, valueTotals, type CoverageMode } from '../domain/allocations';
import { escapeHTML, formatINR, nowLabel, toDisplayDate } from '../domain/format';
import { catalogItemFor } from '../domain/requirements';
import type { Allocation, CatalogItem, Coverage } from '../domain/types';
import { LOGO_URL } from '../lib/browser';

const page = (title: string, css: string, body: string) =>
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${escapeHTML(title)}</title><style>${css}</style></head><body>${body}</body></html>`;

const SLIP_CSS = `
  @page { size: A5; margin: 10mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Inter', 'Noto Sans Tamil', 'Latha', 'Nirmala UI', system-ui, sans-serif; color: #1e1b4b; margin: 0; font-size: 12px; }
  .head { display: flex; align-items: center; gap: 10px; border-bottom: 3px solid #f59e0b; padding-bottom: 8px; margin-bottom: 10px; }
  .head img { width: 46px; height: 46px; object-fit: contain; }
  .head h1 { font-size: 16px; margin: 0; }
  .head p { margin: 2px 0 0; font-size: 11px; color: #475569; letter-spacing: .04em; text-transform: uppercase; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; }
  .fields th { text-align: left; width: 28%; color: #64748b; font-weight: 600; padding: 3px 0; vertical-align: top; }
  .fields td { padding: 3px 0; font-weight: 600; }
  .items { margin-top: 10px; }
  .items th { background: #eef2ff; text-align: left; padding: 5px 6px; font-size: 11px; border: 1px solid #c7d2fe; }
  .items td { padding: 5px 6px; border: 1px solid #e2e8f0; vertical-align: top; }
  .items .r { text-align: right; font-variant-numeric: tabular-nums; }
  .items .tick { width: 14%; }
  .ta { color: #475569; font-size: 11px; }
  .notes { margin-top: 8px; font-size: 11px; color: #334155; }
  .sign { display: flex; justify-content: space-between; margin-top: 36px; font-size: 11px; color: #475569; }
  .sign div { border-top: 1px solid #94a3b8; padding-top: 4px; width: 42%; text-align: center; }
  .foot { margin-top: 12px; font-size: 9px; color: #94a3b8; text-align: right; }
`;

const COVERAGE_CSS = `
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Inter', 'Noto Sans Tamil', 'Latha', 'Nirmala UI', system-ui, sans-serif; color: #1e1b4b; margin: 0; font-size: 11px; }
  .head { display: flex; align-items: center; gap: 10px; border-bottom: 3px solid #f59e0b; padding-bottom: 8px; margin-bottom: 8px; }
  .head img { width: 46px; height: 46px; object-fit: contain; }
  .head h1 { font-size: 17px; margin: 0; }
  .head p { margin: 2px 0 0; font-size: 12px; color: #312e81; font-weight: 700; }
  .meta { font-size: 11px; color: #475569; margin: 0 0 8px; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  th { background: #eef2ff; text-align: left; padding: 5px 6px; font-size: 11px; border: 1px solid #c7d2fe; }
  td { padding: 4px 6px; border: 1px solid #e2e8f0; vertical-align: top; }
  .r { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .ta { color: #475569; font-size: 11px; }
  .pl { color: #312e81; font-weight: 600; }
  .ok { color: #047857; font-weight: 600; }
  .over { color: #b91c1c; font-weight: 700; }
  .empty { text-align: center; color: #64748b; padding: 16px; }
  .tot td { background: #f8fafc; font-weight: 700; border-top: 2px solid #c7d2fe; }
`;

export function allocationSlipHTML(a: Allocation, catalog: readonly CatalogItem[]): string {
  const rows = a.materials
    .map((m, i) => {
      const cat = catalogItemFor(catalog, m);
      return `<tr><td>${i + 1}</td><td><b>${escapeHTML(m.name)}</b>${cat?.ta ? `<div class="ta">${escapeHTML(cat.ta)}</div>` : ''}</td><td class="r">${m.qty}</td><td>${escapeHTML(m.unit)}</td><td class="tick"></td></tr>`;
    })
    .join('');
  const field = (k: string, v: string) => (v ? `<tr><th>${k}</th><td>${v}</td></tr>` : '');
  return page(
    `Allocation - ${a.donorName}`,
    SLIP_CSS,
    `
  <div class="head"><img src="${LOGO_URL}" alt=""><div><h1>Sri Ayyappa Swami Seva Sangam</h1><p>Material Allocation Slip</p></div></div>
  <table class="fields">
${field('Donor', escapeHTML(a.donorName))}
${field('C/o', escapeHTML(a.careOf))}
${field('Phone', escapeHTML(a.phoneNo))}
${field('Date allocated', toDisplayDate(a.date))}
${field('Status', escapeHTML(allocStatusLabel(a.status)) + (a.receiptNo ? ` · Receipt No ${escapeHTML(a.receiptNo)}` : ''))}
${field('Allocation ID', escapeHTML(a.id))}
  </table>
  <table class="items"><thead><tr><th>#</th><th>Item</th><th class="r">Qty</th><th>Unit</th><th>Received</th></tr></thead><tbody>${rows}</tbody></table>
  ${a.notes ? `<div class="notes"><b>Notes:</b> ${escapeHTML(a.notes)}</div>` : ''}
  <div class="sign"><div>Donor signature</div><div>For the Sangam</div></div>
  <div class="foot">Printed ${nowLabel()}</div>`,
  );
}

export function coverageHTML(coverage: readonly Coverage[], mode: CoverageMode): string {
  const { rows, allocated, over, unallocated } = summarizeCoverage(coverage, mode);
  const body =
    rows.length === 0
      ? '<tr><td colspan="9" class="empty">No items to show.</td></tr>'
      : rows
          .map(
            (c, i) => `<tr>
        <td>${i + 1}</td>
        <td><b>${escapeHTML(c.en)}</b>${c.ta ? `<div class="ta">${escapeHTML(c.ta)}</div>` : ''}</td>
        <td class="r">${Number(c.rate) > 0 ? `${formatINR(c.rate)}/${escapeHTML(rateUnit(c))}` : '—'}</td>
        <td class="r">${c.pending} ${escapeHTML(c.unit)}</td>
        <td class="r pl">${c.pledged || '—'}</td>
        <td class="r pl">${valueOf(c, c.pledged) ? formatINR(valueOf(c, c.pledged)) : ''}</td>
        <td class="r ${c.free < 0 ? 'over' : 'ok'}">${c.free < 0 ? `${-c.free} over` : c.free}</td>
        <td class="r ok">${c.free > 0 && valueOf(c, c.free) ? formatINR(valueOf(c, c.free)) : ''}</td>
        <td class="r">${c.pledgeCount || ''}</td>
      </tr>`,
          )
          .join('');
  const vt = valueTotals(rows);
  return page(
    'Allocated vs still needed',
    COVERAGE_CSS,
    `
  <div class="head"><img src="${LOGO_URL}" alt=""><div><h1>Sri Ayyappa Swami Seva Sangam</h1><p>Provisions: allocated vs still needed ${mode === 'all' ? '(all needed)' : '(allocated)'}</p></div></div>
  <p class="meta">${allocated} items allocated · ${over} over · ${unallocated} not allocated yet · open allocations only · printed ${nowLabel()}</p>
  <table><thead><tr><th>#</th><th>Item</th><th class="r">Rate</th><th class="r">Needed</th><th class="r">Allocated</th><th class="r">Allocated ₹</th><th class="r">Open</th><th class="r">Open ₹</th><th class="r">Donors</th></tr></thead>
  <tbody>${body}</tbody>
  ${rows.length ? `<tfoot><tr class="tot"><td></td><td>Total value${vt.noRate ? ` <span class="ta">(${vt.noRate} items without rate)</span>` : ''}</td><td></td><td class="r">${formatINR(vt.needed)}</td><td></td><td class="r pl">${formatINR(vt.pledged)}</td><td></td><td class="r ok">${formatINR(vt.open)}</td><td></td></tr></tfoot>` : ''}</table>`,
  );
}
