import { allocStatusLabel, rateUnit, summarizeCoverage, valueOf, valueTotals } from '../domain/allocations';
import { formatINR, getTodayISO, nowLabel, plural, toDisplayDate } from '../domain/format';
import { catalogItemFor } from '../domain/requirements';
import type { Allocation, CatalogItem, Coverage } from '../domain/types';
import { loadLogo } from '../lib/browser';
import { CANVAS_FONT, context2d, wrapText } from './canvas';

export interface AllocationListInput {
  list: readonly Allocation[];
  coverage: readonly Coverage[];
  catalog: readonly CatalogItem[];
  filterLabel: string;
}

interface StyledLine {
  t: string;
  f: string;
  c: string;
}

interface Block {
  h: number;
  /** Repeated at the top of the next page when this block starts one. */
  headerRef?: Block;
  draw(ctx: CanvasRenderingContext2D, y: number): void;
}

// Pages are drawn on canvases because jsPDF's built-in fonts cannot render Tamil.
function drawPages({ list, coverage, catalog, filterLabel }: AllocationListInput, logo: HTMLImageElement | null): HTMLCanvasElement[] {
  const W = 1240,
    H = 1754,
    M = 70,
    IW = W - M * 2;
  const FONT = CANVAS_FONT;
  const INK = '#1e1b4b',
    MUTED = '#64748b',
    LINE = '#e2e8f0',
    BRAND = '#312e81',
    SAFFRON = '#f59e0b';
  const measure = context2d(document.createElement('canvas'));
  const cols = [
    { key: 'n', title: '#', w: 50 },
    { key: 'date', title: 'Date', w: 140 },
    { key: 'donor', title: 'Donor', w: 330 },
    { key: 'items', title: 'Items allocated', w: 430 },
    { key: 'status', title: 'Status', w: IW - 50 - 140 - 330 - 430 },
  ] as const;
  const LH = 30,
    PADY = 14;
  const wrapAll = (texts: string[], w: number, font: string) => {
    measure.font = font;
    return texts.flatMap(t => wrapText(measure, t, w - 16));
  };
  const blocks: Block[] = [];
  const tableHeader = (): Block => ({
    h: 46,
    draw(ctx, y) {
      ctx.fillStyle = '#eef2ff';
      ctx.fillRect(M, y, IW, 46);
      ctx.fillStyle = BRAND;
      ctx.font = `700 22px ${FONT}`;
      let x = M;
      cols.forEach(c => {
        ctx.fillText(c.title, x + 8, y + 30);
        x += c.w;
      });
    },
  });
  list.forEach((a, idx) => {
    const cells: Record<'n' | 'date' | 'donor' | 'items' | 'status', (string | StyledLine)[]> = {
      n: wrapAll([String(idx + 1)], cols[0].w, `500 22px ${FONT}`),
      date: wrapAll([toDisplayDate(a.date)], cols[1].w, `500 22px ${FONT}`),
      donor: [
        ...wrapAll([a.donorName], cols[2].w, `700 23px ${FONT}`).map(t => ({ t, f: `700 23px ${FONT}`, c: INK })),
        ...wrapAll([[a.careOf ? `C/o ${a.careOf}` : '', a.phoneNo].filter(Boolean).join(' · ')].filter(Boolean), cols[2].w, `400 20px ${FONT}`).map(t => ({
          t,
          f: `400 20px ${FONT}`,
          c: MUTED,
        })),
        ...(a.notes ? wrapAll([a.notes], cols[2].w, `italic 400 19px ${FONT}`).map(t => ({ t, f: `italic 400 19px ${FONT}`, c: MUTED })) : []),
      ],
      items: a.materials.flatMap(m => {
        const cat = catalogItemFor(catalog, m);
        return [
          ...wrapAll([`${m.name} — ${m.qty} ${m.unit}`], cols[3].w, `600 21px ${FONT}`).map(t => ({ t, f: `600 21px ${FONT}`, c: INK })),
          ...(cat?.ta ? wrapAll([cat.ta], cols[3].w, `400 18px ${FONT}`).map(t => ({ t, f: `400 18px ${FONT}`, c: MUTED })) : []),
        ];
      }),
      status: wrapAll([allocStatusLabel(a.status), a.receiptNo ? `Rcpt ${a.receiptNo}` : ''].filter(Boolean), cols[4].w, `600 20px ${FONT}`),
    };
    const lines = Math.max(cells.n.length, cells.date.length, cells.donor.length, cells.items.length, cells.status.length);
    const h = lines * LH + PADY * 2;
    blocks.push({
      h,
      draw(ctx, y) {
        ctx.strokeStyle = LINE;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(M, y + h);
        ctx.lineTo(M + IW, y + h);
        ctx.stroke();
        let x = M;
        cols.forEach(c => {
          const arr = cells[c.key];
          arr.forEach((ln, i) => {
            const o =
              typeof ln === 'string'
                ? {
                    t: ln,
                    f: `500 21px ${FONT}`,
                    c: c.key === 'status' ? (a.status === 'Converted' ? '#047857' : a.status === 'Cancelled' ? MUTED : BRAND) : INK,
                  }
                : ln;
            ctx.font = o.f;
            ctx.fillStyle = o.c;
            ctx.fillText(o.t, x + 8, y + PADY + 22 + i * LH);
          });
          x += c.w;
        });
      },
    });
  });

  const covRows = summarizeCoverage(coverage, 'pledged').rows;
  const covBlocks: Block[] = [];
  if (covRows.length) {
    const ccols: { t: string; w: number; r?: boolean }[] = [
      { t: 'Item', w: 300 },
      { t: 'Rate', w: 130, r: true },
      { t: 'Needed', w: 130, r: true },
      { t: 'Allocated', w: 140, r: true },
      { t: 'Allocated ₹', w: 140, r: true },
      { t: 'Open', w: 120, r: true },
      { t: 'Open ₹', w: IW - 960, r: true },
    ];
    covBlocks.push({
      h: 90,
      draw(ctx, y) {
        ctx.fillStyle = INK;
        ctx.font = `700 28px ${FONT}`;
        ctx.fillText('Provisions: allocated vs still needed (open allocations)', M, y + 60);
      },
    });
    const covHead: Block = {
      h: 44,
      draw(ctx, y) {
        ctx.fillStyle = '#eef2ff';
        ctx.fillRect(M, y, IW, 44);
        ctx.fillStyle = BRAND;
        ctx.font = `700 21px ${FONT}`;
        let x = M;
        ccols.forEach(c => {
          ctx.textAlign = c.r ? 'right' : 'left';
          ctx.fillText(c.t, c.r ? x + c.w - 8 : x + 8, y + 29);
          x += c.w;
        });
        ctx.textAlign = 'left';
      },
    };
    covBlocks.push(covHead);
    covRows.forEach(c =>
      covBlocks.push({
        h: 62,
        headerRef: covHead,
        draw(ctx, y) {
          const pv = valueOf(c, c.pledged),
            ov = c.free > 0 ? valueOf(c, c.free) : 0;
          const vals = [
            c.en,
            Number(c.rate) > 0 ? `${formatINR(c.rate)}/${rateUnit(c)}` : '—',
            `${c.pending} ${c.unit}`,
            String(c.pledged),
            pv ? formatINR(pv) : '',
            c.free < 0 ? `${-c.free} over` : String(c.free),
            ov ? formatINR(ov) : '',
          ];
          let x = M;
          ccols.forEach((col, i) => {
            ctx.textAlign = col.r ? 'right' : 'left';
            ctx.font = `600 19px ${FONT}`;
            ctx.fillStyle = i === 5 || i === 6 ? (c.free < 0 ? '#b91c1c' : '#047857') : i === 3 || i === 4 ? BRAND : INK;
            measure.font = ctx.font;
            const txt = i === 0 ? wrapText(measure, vals[0]!, col.w - 16)[0]! : vals[i]!;
            ctx.fillText(txt, col.r ? x + col.w - 8 : x + 8, y + 27);
            if (i === 0 && c.ta) {
              ctx.font = `400 17px ${FONT}`;
              ctx.fillStyle = MUTED;
              measure.font = ctx.font;
              ctx.fillText(wrapText(measure, c.ta, col.w - 16)[0]!, x + 8, y + 51);
            }
            x += col.w;
          });
          ctx.textAlign = 'left';
          ctx.strokeStyle = LINE;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(M, y + 62);
          ctx.lineTo(M + IW, y + 62);
          ctx.stroke();
        },
      }),
    );
    const vt = valueTotals(covRows);
    covBlocks.push({
      h: 48,
      draw(ctx, y) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(M, y, IW, 48);
        ctx.fillStyle = INK;
        ctx.font = `700 20px ${FONT}`;
        ctx.fillText(`Total value${vt.noRate ? ` (${vt.noRate} without rate)` : ''}`, M + 8, y + 31);
        ctx.textAlign = 'right';
        const right = (n: number) => ccols.slice(0, n + 1).reduce((x, c) => x + c.w, M) - 8;
        ctx.fillText(formatINR(vt.needed), right(2), y + 31);
        ctx.fillStyle = BRAND;
        ctx.fillText(formatINR(vt.pledged), right(4), y + 31);
        ctx.fillStyle = '#047857';
        ctx.fillText(formatINR(vt.open), right(6), y + 31);
        ctx.textAlign = 'left';
      },
    });
  }

  // paginate
  const HEAD_H = 200,
    FOOT_H = 60;
  interface Page {
    blocks: { b: Block; y: number }[];
    y: number;
  }
  let cur: Page = { blocks: [], y: M + HEAD_H };
  const pages: Page[] = [cur];
  const th = tableHeader();
  const place = (b: Block, repeatHeader?: Block) => {
    if (cur.y + b.h > H - M - FOOT_H) {
      cur = { blocks: [], y: M + 20 };
      pages.push(cur);
      if (repeatHeader) {
        cur.blocks.push({ b: repeatHeader, y: cur.y });
        cur.y += repeatHeader.h;
      }
    }
    cur.blocks.push({ b, y: cur.y });
    cur.y += b.h;
  };
  place(th);
  if (list.length === 0)
    place({
      h: 80,
      draw(ctx, y) {
        ctx.fillStyle = MUTED;
        ctx.font = `500 22px ${FONT}`;
        ctx.fillText('No allocations match this filter.', M + 8, y + 50);
      },
    });
  blocks.forEach(b => place(b, th));
  covBlocks.forEach(b => place(b, b.headerRef));

  return pages.map((pg, pi) => {
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = context2d(cv);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'alphabetic';
    if (pi === 0) {
      let tx = M;
      if (logo) {
        ctx.drawImage(logo, M, M - 6, 96, 96 * (logo.height / logo.width || 1));
        tx = M + 116;
      }
      ctx.fillStyle = INK;
      ctx.font = `800 36px ${FONT}`;
      ctx.fillText('Sri Ayyappa Swami Seva Sangam', tx, M + 34);
      ctx.fillStyle = BRAND;
      ctx.font = `700 26px ${FONT}`;
      ctx.fillText('Material Allocations', tx, M + 72);
      ctx.fillStyle = MUTED;
      ctx.font = `500 20px ${FONT}`;
      const open = list.filter(a => a.status === 'Pledged').length;
      ctx.fillText(`${filterLabel} · ${plural(list.length, 'allocation')} (${open} open) · Generated ${nowLabel()}`, tx, M + 104);
      ctx.fillStyle = SAFFRON;
      ctx.fillRect(M, M + 130, IW, 6);
    }
    pg.blocks.forEach(({ b, y }) => b.draw(ctx, y));
    ctx.fillStyle = MUTED;
    ctx.font = `500 18px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`Page ${pi + 1} of ${pages.length}`, W - M, H - M + 20);
    ctx.textAlign = 'left';
    return cv;
  });
}

export async function downloadAllocationPDF(input: AllocationListInput, tag: string): Promise<void> {
  await document.fonts?.ready;
  const pages = drawPages(input, await loadLogo());
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  pages.forEach((page, i) => {
    if (i > 0) doc.addPage();
    doc.addImage(page.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297);
  });
  doc.save(`allocations-${tag}-${getTodayISO()}.pdf`);
}
