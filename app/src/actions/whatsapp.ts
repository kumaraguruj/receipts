import { cleanIndianMobile, formatINR, last10Digits, toDisplayDate } from '../domain/format';
import type { Receipt, WhatsAppConfig } from '../domain/types';
import { KEYS, readLocal, writeLocal } from '../lib/storage';
import { toast } from '../state/store';
import { errorMessage } from '../sync/connection';

const DEFAULT_WHATSAPP: WhatsAppConfig = {
  mode: 'deeplink',
  phoneId: '',
  templateName: '',
  templateLang: 'en_US',
  accessToken: '',
  webhookUrl: '',
  webhookToken: '',
};

export const getWhatsAppConfig = (): WhatsAppConfig => ({ ...DEFAULT_WHATSAPP, ...readLocal<Partial<WhatsAppConfig>>(KEYS.whatsapp, {}) });
export const saveWhatsAppConfig = (cfg: WhatsAppConfig): boolean => writeLocal(KEYS.whatsapp, cfg);

export function receiptMessage(r: Receipt): string {
  return [
    'Swamiye Saranam Ayyappa!',
    `Dear *${r.donorName}*, thank you for your kind offering to *Sri Ayyappa Swami Seva Sangam*.`,
    '',
    `Receipt No: *${r.receiptNo || `#${r.serialNo}`}*`,
    `Date: ${toDisplayDate(r.date)}`,
    ...(r.careOf ? [`C/o: ${r.careOf}`] : []),
    r.amount > 0 ? `Amount: *${formatINR(r.amount)}* (${r.mode})` : `Mode: ${r.mode}`,
    ...(r.materials.length ? ['Materials:', ...r.materials.map(m => `  • ${m.name} - ${m.qty} ${m.unit}`.trimEnd())] : []),
  ].join('\n');
}

export function openWhatsAppChat(phone: string, text: string): void {
  const mobile = cleanIndianMobile(phone);
  const to = mobile.length === 10 ? `phone=91${mobile}&` : '';
  // No "noopener" feature here: with it, window.open returns null even when the chat opened.
  const win = window.open(`https://api.whatsapp.com/send?${to}text=${encodeURIComponent(text)}`, '_blank');
  if (win) win.opener = null;
  else toast('Popup blocked. Use the WhatsApp button on the receipt row to open the chat.', 'info');
}

async function sendCloudApi(cfg: WhatsAppConfig, to: string, message: string, donorName: string, receiptNo: string): Promise<unknown> {
  if (!cfg.phoneId || !cfg.accessToken) throw new Error('Missing Meta Phone Number ID or Access Token.');
  const param = (text: string) => ({ type: 'text', text: text.replace(/[\n\r\t]+/g, ' ').trim() });
  const content = cfg.templateName
    ? {
        type: 'template',
        template: {
          name: cfg.templateName,
          language: { code: cfg.templateLang || 'en_US' },
          ...(cfg.templateName === 'hello_world' ? {} : { components: [{ type: 'body', parameters: [param(donorName), param(receiptNo)] }] }),
        },
      }
    : { type: 'text', text: { body: message } };
  const res = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(cfg.phoneId)}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, ...content }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number } };
  if (!res.ok) throw new Error(`${data.error?.message ?? `HTTP ${res.status}`}${data.error?.code ? ` (Code ${data.error.code})` : ''}`);
  return data;
}

async function sendWebhook(cfg: WhatsAppConfig, phone: string, message: string, donorName: string, receiptNo: string): Promise<unknown> {
  if (!cfg.webhookUrl) throw new Error('Missing Gateway Webhook URL.');
  const res = await fetch(cfg.webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cfg.webhookToken ? { Authorization: `Bearer ${cfg.webhookToken}` } : {}) },
    body: JSON.stringify({ phone, message, donorName, receiptNo }),
  });
  if (!res.ok) throw new Error(`Webhook HTTP ${res.status}`);
  return { ok: true };
}

/** Sends in the background through the Meta Cloud API or a gateway webhook. */
export async function sendInBackground(phone: string, message: string, donorName: string, receiptNo: string): Promise<unknown> {
  const cfg = getWhatsAppConfig();
  const mobile = last10Digits(phone);
  if (mobile.length !== 10) throw new Error('Valid 10-digit mobile number is required.');
  const to = `91${mobile}`;
  return cfg.mode === 'webhook' ? sendWebhook(cfg, to, message, donorName, receiptNo) : sendCloudApi(cfg, to, message, donorName, receiptNo);
}

export async function autoSendReceipt(r: Receipt): Promise<void> {
  const message = receiptMessage(r);
  if (getWhatsAppConfig().mode === 'deeplink') {
    openWhatsAppChat(r.phoneNo, message);
    return;
  }
  try {
    await sendInBackground(r.phoneNo, message, r.donorName, r.receiptNo || `#${r.serialNo}`);
    toast(`Auto-sent WhatsApp receipt to +91 ${r.phoneNo}`);
  } catch (err) {
    toast(`WhatsApp API failed: ${errorMessage(err)}`, 'error');
  }
}
