import { useEffect, useRef, useState } from 'react';
import { getWhatsAppConfig, openWhatsAppChat, receiptMessage, sendInBackground } from '../../actions/whatsapp';
import { Modal } from '../../components/Modal';
import { cleanIndianMobile } from '../../domain/format';
import type { Receipt } from '../../domain/types';
import { copyText, downloadBlob } from '../../lib/browser';
import { receiptImageName, renderReceiptImage } from '../../print/receiptImage';
import { setState, toast } from '../../state/store';
import { errorMessage } from '../../sync/connection';

const close = () => setState({ whatsAppReceipt: null });

export function WhatsAppModal({ receipt }: { receipt: Receipt }) {
  const [phone, setPhone] = useState(() => cleanIndianMobile(receipt.phoneNo));
  const [message, setMessage] = useState(() => receiptMessage(receipt));
  const [imageUrl, setImageUrl] = useState<string>();
  // Drawn ahead of time: phones only allow sharing right after a tap.
  const image = useRef<Promise<Blob> | null>(null);

  useEffect(() => {
    let url: string | undefined;
    let closed = false;
    const drawing = renderReceiptImage(receipt);
    image.current = drawing;
    drawing.then(
      blob => {
        if (closed) return;
        url = URL.createObjectURL(blob);
        setImageUrl(url);
      },
      err => console.error('Receipt image failed', err),
    );
    return () => {
      closed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [receipt]);

  async function getImage(): Promise<Blob | null> {
    try {
      return await (image.current ?? renderReceiptImage(receipt));
    } catch (err) {
      toast(`Image failed: ${errorMessage(err)}`, 'error');
      return null;
    }
  }

  async function download() {
    const blob = await getImage();
    if (blob) downloadBlob(blob, receiptImageName(receipt));
  }

  async function share() {
    const blob = await getImage();
    if (!blob) return;
    const file = new File([blob], receiptImageName(receipt), { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: message, title: 'Receipt' });
        close();
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) toast(`Share failed: ${errorMessage(err)}`, 'error');
      }
      return;
    }
    // Browsers that cannot share files: save the image, then open the chat to attach it.
    downloadBlob(blob, file.name);
    openWhatsAppChat(phone, message);
    toast('Receipt image downloaded. Attach it in the WhatsApp chat.', 'info');
    close();
  }

  function openChat() {
    openWhatsAppChat(phone, message);
    close();
  }

  async function send() {
    try {
      await sendInBackground(phone, message, receipt.donorName, receipt.receiptNo || `#${receipt.serialNo}`);
      toast('WhatsApp receipt sent via API!');
      close();
    } catch (err) {
      toast(`API Send Failed: ${errorMessage(err)}`, 'error');
    }
  }

  return (
    <Modal id="whatsapp-modal" label="Send WhatsApp receipt" onClose={close} panel="rounded-2xl max-w-md max-h-[92vh] overflow-y-auto">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-base">&#9993;</div>
          <div>
            <h3 className="font-display font-bold text-sm sm:text-base text-slatex-900">Send WhatsApp Receipt</h3>
            <p className="text-[11px] text-slate-500">Sri Ayyappa Swami Seva Sangam &middot; Digital Acknowledgment</p>
          </div>
        </div>
        <button type="button" onClick={close} className="text-slate-400 hover:text-slate-700 text-lg font-bold px-2 cursor-pointer">
          &times;
        </button>
      </div>
      <div className="space-y-3">
        <div>
          <label htmlFor="wa-modal-phone" className="block text-xs font-semibold text-slate-700 mb-1">
            Recipient WhatsApp Mobile (+91)
          </label>
          <div className="flex items-center gap-2">
            <span className="px-3 py-2 rounded-lg bg-slate-100 border border-slate-300 text-xs font-mono font-semibold text-slate-600">+91</span>
            <input
              type="tel"
              id="wa-modal-phone"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              maxLength={10}
              inputMode="numeric"
              placeholder="Enter 10-digit mobile number"
              className="flex-1 min-h-[40px] px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm font-mono text-slatex-900 focus:outline-none focus:border-emerald-600 tabular-nums"
            />
          </div>
          <p className="mt-1 text-[11px] text-slate-400">If left blank, WhatsApp will open and let you pick a contact.</p>
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="block text-xs font-semibold text-slate-700">Receipt Image</span>
            <button type="button" onClick={() => void download()} className="text-[11px] font-semibold text-brand-700 hover:text-brand-800 cursor-pointer">
              Download
            </button>
          </div>
          <img
            id="wa-modal-receipt-img"
            src={imageUrl}
            alt="Receipt preview"
            className="w-full max-h-64 object-contain rounded-lg border border-slate-200 bg-slate-50"
          />
        </div>
        <div>
          <label htmlFor="wa-modal-message" className="block text-xs font-semibold text-slate-700 mb-1">
            Receipt Message Preview (Editable)
          </label>
          <textarea
            id="wa-modal-message"
            value={message}
            onChange={e => setMessage(e.target.value)}
            rows={5}
            className="w-full p-3 rounded-lg bg-emerald-50/40 border border-emerald-200 text-xs text-slate-800 font-mono leading-relaxed focus:outline-none focus:border-emerald-600"
          ></textarea>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
        <button
          type="button"
          onClick={() => void copyText(message, 'WhatsApp message copied!')}
          className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
        >
          Copy Message
        </button>
        {getWhatsAppConfig().mode !== 'deeplink' && (
          <button
            type="button"
            id="wa-cloud-send-btn"
            onClick={() => void send()}
            className="min-h-[40px] px-3.5 py-2 rounded-lg bg-brand-800 hover:bg-brand-700 text-white text-xs font-semibold transition cursor-pointer"
          >
            Send Directly (Cloud API)
          </button>
        )}
        <button
          type="button"
          id="wa-share-image-btn"
          onClick={() => void share()}
          className="min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-semibold transition cursor-pointer"
        >
          Share Receipt Image
        </button>
        <button
          type="button"
          onClick={openChat}
          className="min-h-[40px] px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition cursor-pointer inline-flex items-center gap-1.5"
        >
          <span>Send via WhatsApp &#8599;</span>
        </button>
      </div>
    </Modal>
  );
}
