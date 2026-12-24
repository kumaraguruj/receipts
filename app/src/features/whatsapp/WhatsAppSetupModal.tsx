import { useState } from 'react';
import { getWhatsAppConfig, openWhatsAppChat, saveWhatsAppConfig, sendInBackground } from '../../actions/whatsapp';
import { DiagnosticBox } from '../../components/DiagnosticBox';
import { Modal } from '../../components/Modal';
import type { WhatsAppConfig, WhatsAppMode } from '../../domain/types';
import { setState, toast, type ToastType } from '../../state/store';
import { errorMessage } from '../../sync/connection';

const MODES: readonly { id: WhatsAppMode; name: string; note: string }[] = [
  { id: 'deeplink', name: 'Direct App', note: 'Free · Zero setup' },
  { id: 'cloud_api', name: 'Meta Cloud API', note: 'Auto-send in background' },
  { id: 'webhook', name: 'Gateway Webhook', note: 'WATI / Ultramsg / Twilio' },
];
const TEST_MESSAGE = 'Swamiye Saranam Ayyappa! Test receipt from Sri Ayyappa Swami Seva Sangam (Receipts 2026).';

const close = () => setState({ whatsAppSetupOpen: false });

export function WhatsAppSetupModal() {
  const [cfg, setCfg] = useState(getWhatsAppConfig);
  const [testPhone, setTestPhone] = useState('');
  const [result, setResult] = useState<{ message: string; type: ToastType } | null>(null);
  const patch = (p: Partial<WhatsAppConfig>) => setCfg(c => ({ ...c, ...p }));

  function store(): boolean {
    const saved = saveWhatsAppConfig({
      ...cfg,
      phoneId: cfg.phoneId.trim(),
      templateName: cfg.templateName.trim(),
      accessToken: cfg.accessToken.trim(),
      webhookUrl: cfg.webhookUrl.trim(),
      webhookToken: cfg.webhookToken.trim(),
    });
    if (!saved) toast('This browser could not save the WhatsApp setup.', 'error');
    return saved;
  }

  function save() {
    if (!store()) return;
    close();
    toast('WhatsApp configuration saved!');
  }

  async function sendTest() {
    store(); // the test uses what is typed here, and keeps it
    if (cfg.mode === 'deeplink') {
      openWhatsAppChat(testPhone, TEST_MESSAGE);
      return;
    }
    setResult({ message: 'Sending test request...', type: 'info' });
    try {
      const res = await sendInBackground(testPhone, TEST_MESSAGE, 'Test Donor', 'TEST-01');
      setResult({ message: `Success! Message accepted: ${JSON.stringify(res)}`, type: 'success' });
    } catch (err) {
      setResult({ message: `Error: ${errorMessage(err)}`, type: 'error' });
    }
  }

  return (
    <Modal id="whatsapp-config-modal" label="WhatsApp messaging setup" onClose={close} panel="rounded-2xl max-w-lg max-h-[92vh] overflow-y-auto">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
        <div>
          <h3 className="font-display font-bold text-base text-slatex-900">WhatsApp Messaging Setup</h3>
          <p className="text-[11px] text-slate-500">Choose how receipt thank-you messages are sent to donors</p>
        </div>
        <button type="button" onClick={close} className="text-slate-400 hover:text-slate-700 text-lg font-bold px-2 cursor-pointer">
          &times;
        </button>
      </div>
      <div className="space-y-3 text-xs">
        <div>
          <p className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">1. Select Delivery Mode</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {MODES.map(m => (
              <button
                key={m.id}
                type="button"
                id={`wa-mode-btn-${m.id}`}
                aria-pressed={cfg.mode === m.id}
                onClick={() => patch({ mode: m.id })}
                className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${cfg.mode === m.id ? 'bg-emerald-50 border-emerald-500 text-emerald-950' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}`}
              >
                <span className="font-bold block">{m.name}</span>
                <span className={`text-[10px] ${m.id === 'deeplink' ? 'text-emerald-700' : 'text-slate-500'}`}>{m.note}</span>
              </button>
            ))}
          </div>
        </div>
        {cfg.mode === 'deeplink' && (
          <div id="wa-panel-deeplink" className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-emerald-950 space-y-1.5">
            <p className="font-bold">Direct WhatsApp App / Web Launch (Recommended &amp; Active)</p>
            <p className="text-emerald-800 leading-relaxed">
              No API keys or approval needed. Whenever you save a receipt (or click <strong>WhatsApp</strong> on any row), it opens WhatsApp directly to{' '}
              <code className="font-mono">+91 &lt;Donor Mobile&gt;</code> with the thank-you note and Receipt No pre-filled.
            </p>
          </div>
        )}
        {cfg.mode === 'cloud_api' && (
          <div id="wa-panel-cloud_api" className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="font-bold text-slatex-900">Meta WhatsApp Cloud API Credentials</p>
              <a
                href="https://developers.facebook.com/apps/"
                target="_blank"
                rel="noopener"
                className="text-[11px] font-semibold text-brand-700 hover:underline"
              >
                Meta Portal &#8599;
              </a>
            </div>
            <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-snug">
              <strong>Important:</strong> Meta requires a <strong>Template Name</strong> (such as <code className="font-mono font-bold">hello_world</code> with{' '}
              <code className="font-mono">en_US</code> or your approved <code className="font-mono font-bold">receipt_thanks</code> template with{' '}
              <code className="font-mono">en</code>) to message donors who haven&apos;t messaged you in the last 24 hours.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label htmlFor="wa-phone-id" className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Phone Number ID *
                </label>
                <input
                  type="text"
                  id="wa-phone-id"
                  value={cfg.phoneId}
                  onChange={e => patch({ phoneId: e.target.value })}
                  placeholder="e.g. 104928472910384"
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slatex-900 focus:outline-none focus:border-brand-700 tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="wa-template-name" className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Template Name
                </label>
                <input
                  type="text"
                  id="wa-template-name"
                  value={cfg.templateName}
                  onChange={e => patch({ templateName: e.target.value })}
                  placeholder="hello_world / receipt_thanks"
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-mono text-slatex-900 focus:outline-none focus:border-brand-700"
                />
              </div>
              <div>
                <label htmlFor="wa-template-lang" className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Template Lang
                </label>
                <select
                  id="wa-template-lang"
                  value={cfg.templateLang}
                  onChange={e => patch({ templateLang: e.target.value })}
                  className="w-full min-h-[38px] px-2 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-mono text-slatex-900 focus:outline-none focus:border-brand-700"
                >
                  <option value="en_US">en_US (hello_world)</option>
                  <option value="en">en (English)</option>
                  <option value="en_IN">en_IN (India)</option>
                  <option value="ta">ta (Tamil)</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="wa-access-token" className="block text-[11px] font-semibold text-slate-700 mb-1">
                Access Token *
              </label>
              <input
                type="password"
                id="wa-access-token"
                value={cfg.accessToken}
                onChange={e => patch({ accessToken: e.target.value })}
                placeholder="EAAG..."
                className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slatex-900 focus:outline-none focus:border-brand-700 font-mono"
              />
            </div>
          </div>
        )}
        {cfg.mode === 'webhook' && (
          <div id="wa-panel-webhook" className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <p className="font-bold text-slatex-900">Custom WhatsApp Gateway / Webhook URL</p>
            <p className="text-[11px] text-slate-500">
              Posts JSON <code className="font-mono">{'{"phone":"91...","message":"...","receiptNo":"...","donorName":"..."}'}</code> to your endpoint
              (Ultramsg, WATI, AiSensy, or Make/Zapier).
            </p>
            <div>
              <label htmlFor="wa-webhook-url" className="block text-[11px] font-semibold text-slate-700 mb-1">
                Webhook Endpoint URL *
              </label>
              <input
                type="url"
                id="wa-webhook-url"
                value={cfg.webhookUrl}
                onChange={e => patch({ webhookUrl: e.target.value })}
                placeholder="https://api.ultramsg.com/instance.../messages/chat"
                className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-mono text-slatex-900 focus:outline-none focus:border-brand-700"
              />
            </div>
            <div>
              <label htmlFor="wa-webhook-token" className="block text-[11px] font-semibold text-slate-700 mb-1">
                API Token / Bearer Header (Optional)
              </label>
              <input
                type="password"
                id="wa-webhook-token"
                value={cfg.webhookToken}
                onChange={e => patch({ webhookToken: e.target.value })}
                placeholder="Optional API key or token"
                className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-mono text-slatex-900 focus:outline-none focus:border-brand-700"
              />
            </div>
          </div>
        )}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <label htmlFor="wa-test-phone" className="block text-[11px] font-semibold text-slate-700">
            Send Test Receipt Message (+91)
          </label>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-2 rounded-lg bg-white border border-slate-300 text-xs font-mono font-semibold text-slate-600">+91</span>
            <input
              type="tel"
              id="wa-test-phone"
              value={testPhone}
              onChange={e => setTestPhone(e.target.value)}
              maxLength={10}
              inputMode="numeric"
              placeholder="Your 10-digit WhatsApp number"
              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-mono text-slatex-900 focus:outline-none focus:border-emerald-600 tabular-nums"
            />
            <button
              type="button"
              onClick={() => void sendTest()}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
            >
              Send Test
            </button>
          </div>
          {result && <DiagnosticBox id="wa-diagnostic-box" {...result} />}
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
        <button
          type="button"
          onClick={close}
          className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={save}
          className="min-h-[38px] px-4 py-1.5 rounded-lg bg-brand-800 hover:bg-brand-700 text-white text-xs font-semibold cursor-pointer"
        >
          Save WhatsApp Setup
        </button>
      </div>
    </Modal>
  );
}
