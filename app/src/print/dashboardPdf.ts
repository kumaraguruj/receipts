import { percentOf, type DashboardData } from '../domain/dashboard';
import { getTodayISO } from '../domain/format';

/** jsPDF's built-in fonts have no rupee sign. */
const money = (n: number) => `Rs. ${n.toLocaleString('en-IN')}`;

export async function downloadDashboardPDF(data: DashboardData, filterLine: string): Promise<void> {
  const { totals, modes, careoffs, progress, fulfilled } = data;
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const nextY = () => ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 52) + 6;

  doc.setFillColor(15, 35, 66);
  doc.rect(0, 0, 210, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('Sri Ayyappa Swami Seva Sangam — Receipts 2026 Report', 14, 12);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Generated: ${new Date().toLocaleString('en-IN')} | Total Records: ${totals.count}`, 14, 19);
  if (filterLine) {
    doc.setFontSize(7.5);
    const fl = doc.splitTextToSize(`Filtered by ${filterLine}`, 182) as string[];
    doc.text(fl.length > 1 ? fl[0]!.replace(/\s*\S*$/, '') + ' ...' : fl[0]!, 14, 23.5);
    doc.setFontSize(9);
  }

  const cards: { title: string; val: string; sub: string; color: [number, number, number] }[] = [
    { title: 'TOTAL COLLECTION', val: money(totals.total), sub: `${totals.count} receipts`, color: [30, 64, 175] },
    { title: 'CASH IN HAND', val: money(totals.cash), sub: `${percentOf(totals.cash, totals.total)}% share`, color: [4, 120, 87] },
    { title: 'ONLINE + CHEQUE', val: money(totals.online + totals.cheque), sub: `Onl: ${money(totals.online)}`, color: [29, 78, 216] },
    { title: 'IN-KIND ITEMS', val: `${fulfilled} / ${progress.length}`, sub: 'Requirements met', color: [180, 83, 9] },
  ];
  cards.forEach((c, idx) => {
    const x = 14 + idx * 46.5;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, 31, 43.5, 22, 2, 2, 'FD');
    doc.setFillColor(...c.color);
    doc.rect(x, 31, 43.5, 2, 'F');
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'bold');
    doc.text(c.title, x + 2.5, 37);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(10);
    doc.text(c.val, x + 2.5, 44.5);
    doc.setTextColor(71, 85, 105);
    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'normal');
    doc.text(c.sub, x + 2.5, 50);
  });

  autoTable(doc, {
    startY: 58,
    head: [['Payment Mode', 'Receipts', 'Total Amount', 'Share']],
    body: modes.map(m => [m.mode, m.count, money(m.total), `${percentOf(m.total, totals.total)}%`]),
    theme: 'grid',
    headStyles: { fillColor: [27, 54, 93], fontSize: 8 },
    bodyStyles: { fontSize: 8 },
  });

  const active = careoffs.filter(c => c.count > 0).map(c => [c.name, c.count, money(c.cash), money(c.online), money(c.cheque), money(c.total)]);

  autoTable(doc, {
    startY: nextY(),
    head: [['Careoff', 'Rcpts', 'Cash', 'Online', 'Cheque', 'Total']],
    body: active.length ? active : [['No active Careoff entries', 0, 'Rs. 0', 'Rs. 0', 'Rs. 0', 'Rs. 0']],
    theme: 'grid',
    headStyles: { fillColor: [27, 54, 93], fontSize: 8 },
    bodyStyles: { fontSize: 7.5 },
  });

  autoTable(doc, {
    startY: nextY(),
    head: [['#', 'Requirement Item', 'Required', 'Received', 'Pending', 'Unit', 'Status']],
    body: progress.map(i => [i.id, i.en, i.required, i.received, i.pending, i.unit, i.status]),
    theme: 'striped',
    headStyles: { fillColor: [180, 83, 9], fontSize: 7.5 },
    bodyStyles: { fontSize: 7 },
  });

  doc.save(`Receipts_2026_Dashboard_Report_${getTodayISO()}.pdf`);
}
