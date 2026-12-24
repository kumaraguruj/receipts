import { formatINR, toDisplayDate } from '../domain/format';
import type { Receipt } from '../domain/types';
import { loadLogo } from '../lib/browser';
import { CANVAS_FONT, context2d, wrapText } from './canvas';

// Drawn on a canvas because system fonts render Tamil names, which jsPDF's built-in fonts cannot.
function drawReceipt(r: Receipt, logo: HTMLImageElement | null): HTMLCanvasElement {
  const W = 1080,
    PAD = 72,
    INNER = W - PAD * 2;
  const FONT = CANVAS_FONT;
  const DISPLAY = `'Plus Jakarta Sans', ${FONT}`;
  const mats = r.materials;
  const hasAmount = r.amount > 0;

  const measure = context2d(document.createElement('canvas'));
  const fields: [string, string][] = [
    ['Receipt No', r.receiptNo || `#${r.serialNo}`],
    ['Date', toDisplayDate(r.date)],
    ['Received from', r.donorName],
    ...(r.careOf ? [['C/o', r.careOf] as [string, string]] : []),
    ...(r.address ? [['Address', r.address] as [string, string]] : []),
    ['Mode', r.mode],
  ];
  const LABEL_W = 300,
    VAL_W = INNER - LABEL_W;
  measure.font = `600 34px ${FONT}`;
  const fieldLines = fields.map(([k, v]) => [k, wrapText(measure, v, VAL_W)] as const);
  measure.font = `500 32px ${FONT}`;
  const matLines = mats.map(m => {
    const qty = `${m.qty} ${m.unit}`.trim();
    return { qty, lines: wrapText(measure, m.name, INNER - 260) };
  });

  const HDR = 270;
  let H = HDR + 110;
  fieldLines.forEach(([, ls]) => {
    H += ls.length * 46 + 22;
  });
  if (hasAmount) H += 170;
  if (matLines.length) H += 90 + matLines.reduce((a, m) => a + m.lines.length * 44 + 18, 0);
  H += 190;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = context2d(canvas);
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#312E81';
  ctx.fillRect(0, 0, W, HDR);
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(0, HDR, W, 12);

  let cx = W / 2,
    titleMax = W - PAD * 2;
  if (logo) {
    const LH = 196,
      LW = Math.round((LH * logo.naturalWidth) / logo.naturalHeight);
    const lx = 48,
      ly = (HDR - LH) / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 12;
    ctx.drawImage(logo, lx, ly, LW, LH);
    ctx.restore();
    const textLeft = lx + LW + 24;
    cx = (textLeft + W - 48) / 2;
    titleMax = W - 48 - textLeft;
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FCD34D';
  ctx.font = `600 28px ${FONT}`;
  ctx.fillText('Swamiye Saranam Ayyappa', cx, 66);
  let titleSize = 46;
  ctx.font = `800 ${titleSize}px ${DISPLAY}`;
  while (titleSize > 30 && ctx.measureText('Sri Ayyappa Swami Seva Sangam').width > titleMax) {
    titleSize -= 2;
    ctx.font = `800 ${titleSize}px ${DISPLAY}`;
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Sri Ayyappa Swami Seva Sangam', cx, 126);
  ctx.fillStyle = '#FBBF24';
  ctx.font = `800 36px ${DISPLAY}`;
  ctx.fillText('Vilakku Pooja - 2026', cx, 182);
  ctx.fillStyle = '#C7D2FE';
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText('DONATION RECEIPT', cx, 230);

  ctx.textAlign = 'left';
  let y = HDR + 90;
  for (const [k, ls] of fieldLines) {
    ctx.fillStyle = '#64748B';
    ctx.font = `500 30px ${FONT}`;
    ctx.fillText(k, PAD, y);
    ctx.fillStyle = '#0F172A';
    ctx.font = `600 34px ${FONT}`;
    ls.forEach((l, i) => ctx.fillText(l, PAD + LABEL_W, y + i * 46));
    y += ls.length * 46 + 22;
  }

  if (hasAmount) {
    y += 10;
    ctx.fillStyle = '#EEF2FF';
    ctx.fillRect(PAD, y, INNER, 130);
    ctx.fillStyle = '#4338CA';
    ctx.font = `600 28px ${FONT}`;
    ctx.fillText('Amount received', PAD + 32, y + 52);
    ctx.fillStyle = '#1E1B4B';
    ctx.font = `800 56px ${DISPLAY}`;
    ctx.fillText(formatINR(r.amount), PAD + 32, y + 108);
    y += 160;
  }

  if (matLines.length) {
    y += 20;
    ctx.fillStyle = '#92400E';
    ctx.font = `700 30px ${FONT}`;
    ctx.fillText('Materials received', PAD, y);
    ctx.fillStyle = '#FDE68A';
    ctx.fillRect(PAD, y + 16, INNER, 3);
    y += 70;
    for (const m of matLines) {
      ctx.fillStyle = '#0F172A';
      ctx.font = `500 32px ${FONT}`;
      m.lines.forEach((l, i) => ctx.fillText(l, PAD, y + i * 44));
      ctx.textAlign = 'right';
      ctx.font = `700 32px ${FONT}`;
      ctx.fillText(m.qty, W - PAD, y);
      ctx.textAlign = 'left';
      y += m.lines.length * 44 + 18;
    }
  }

  const footY = H - 150;
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(PAD, footY, INNER, 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#312E81';
  ctx.font = `700 32px ${DISPLAY}`;
  ctx.fillText('Thank you for your kind offering', W / 2, footY + 62);
  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 22px ${FONT}`;
  ctx.fillText('Digital acknowledgment · no signature required', W / 2, footY + 104);
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(0, H - 12, W, 12);
  return canvas;
}

export async function renderReceiptImage(r: Receipt): Promise<Blob> {
  await document.fonts?.ready;
  const canvas = drawReceipt(r, await loadLogo());
  return new Promise((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Could not render receipt image'))), 'image/png');
  });
}

export const receiptImageName = (r: Receipt): string => `Receipt-${(r.receiptNo || String(r.serialNo)).replace(/[^\w-]+/g, '')}.png`;
