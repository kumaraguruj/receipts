import logoUrl from '../assets/sangam-logo.png?inline';
import { toast } from '../state/store';

export const LOGO_URL: string = logoUrl;

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const downloadText = (content: string, fileName: string, type: string): void => downloadBlob(new Blob([content], { type }), fileName);

export async function copyText(text: string, successMsg: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const buf = document.createElement('textarea');
    buf.value = text;
    buf.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(buf);
    buf.select();
    const ok = document.execCommand('copy');
    buf.remove();
    if (!ok) {
      toast('Could not copy to the clipboard.', 'error');
      return;
    }
  }
  toast(successMsg);
}

/** Focuses a field after React has rendered the state change that reveals it. */
export function focusField(id: string, { scroll = false } = {}): void {
  setTimeout(() => document.getElementById(id)?.focus({ preventScroll: !scroll }), 0);
}

export const scrollToTop = (): void => window.scrollTo({ top: 0, behavior: 'smooth' });

let logoPromise: Promise<HTMLImageElement | null> | null = null;

export function loadLogo(): Promise<HTMLImageElement | null> {
  logoPromise ??= new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = LOGO_URL;
  });
  return logoPromise;
}

export function printHTML(html: string): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
  document.body.appendChild(frame);
  const win = frame.contentWindow;
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
  const images = Array.from(win.document.images).filter(img => !img.complete);
  void Promise.all(
    images.map(
      img =>
        new Promise(done => {
          img.onload = img.onerror = done;
        }),
    ),
  ).then(() =>
    setTimeout(() => {
      try {
        win.focus();
        win.print();
      } catch {
        toast('Could not open the print dialog on this device.', 'error');
      }
      setTimeout(() => frame.remove(), 60_000);
    }, 150),
  );
}
