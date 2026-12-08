import { useEffect, useRef, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { quotesAPI } from '../services/apiService';
import { savedQuoteCustomerHTML } from '../services/savedQuoteCustomerCopy';

export default function SavedQuoteCustomerCopy({ quoteId, onClose }: { quoteId: string; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [html, setHTML] = useState('');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setHTML('');
    setError('');
    setReady(false);
    void (async () => {
      try {
        // Fetch the saved detail again. Never export the list snapshot or an unsaved form.
        const result = await quotesAPI.getById(quoteId);
        if (cancelled) return;
        if (!result.success || !result.data || result.data.id !== quoteId) {
          throw new Error('Could not load the saved quote. Try again when your connection and access are restored.');
        }
        setHTML(savedQuoteCustomerHTML(result.data));
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not prepare the customer copy.');
      }
    })();
    return () => { cancelled = true; };
  }, [quoteId, attempt]);

  const print = () => {
    if (!ready || !frame.current?.contentWindow) return;
    try {
      frame.current.contentWindow.focus();
      frame.current.contentWindow.print();
    } catch {
      setError('Your browser could not open printing. Try again in a browser that supports printing or saving a PDF.');
    }
  };

  return (
      <dialog ref={dialog} aria-labelledby="customer-copy-title" onCancel={event => { event.preventDefault(); onClose(); }}
        className="fixed inset-0 m-auto flex h-[94dvh] w-[calc(100%-1rem)] max-w-5xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white p-0 shadow-2xl backdrop:bg-gray-900/50">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-200 p-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <h2 id="customer-copy-title" className="text-xl font-semibold text-gray-900">Customer copy</h2>
            <p className="mt-1 text-sm text-gray-600">Review, then print or save a PDF. This does not email the quote or change its status.</p>
            <p className="mt-1 text-xs text-gray-500">Internal notes, costs, margins and AI reasoning are excluded.</p>
          </div>
          <button onClick={onClose} aria-label="Back to saved quote" className="rounded-full p-2 hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
          <button onClick={print} disabled={!ready} className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-wait disabled:opacity-50 sm:w-auto">
            <Printer className="h-4 w-4" /> Print or save PDF
          </button>
        </header>
        {error && <div role="alert" className="m-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <p>{error}</p><button className="mt-3 font-semibold underline" onClick={() => setAttempt(value => value + 1)}>Try again</button>
        </div>}
        {!html && !error && <p role="status" className="p-6 text-gray-600">Loading the saved quote...</p>}
        {html && <iframe ref={frame} title="Customer quote document" sandbox="allow-same-origin allow-modals"
          srcDoc={html} onLoad={() => setReady(true)} className="min-h-0 w-full flex-1 border-0" />}
      </dialog>
  );
}
