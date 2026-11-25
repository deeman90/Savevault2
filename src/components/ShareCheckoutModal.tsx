import { useState, type FormEvent } from 'react';
import { Check, Copy, Link2, X } from 'lucide-react';
import type { ProductTier } from '../types';

interface ShareCheckoutModalProps {
  product: ProductTier | null;
  onClose: () => void;
  onOrderCreated: (productId: string) => Promise<void>;
}

export function ShareCheckoutModal({
  product,
  onClose,
  onOrderCreated,
}: ShareCheckoutModalProps) {
  const [copied, setCopied] = useState(false);
  const [customerName, setCustomerName] = useState('Jordan Rivera');
  const [customerEmail, setCustomerEmail] = useState('jordan@example.com');
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);

  if (!product) return null;

  const checkoutUrl = `${window.location.origin}/?checkout=${encodeURIComponent(product.id)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(checkoutUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleSimulatePurchase = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          customerName,
          customerEmail,
          source: 'checkout_link',
        }),
      });
      if (res.ok) {
        setCompleted(true);
        await onOrderCreated(product.id);
        setTimeout(() => {
          setCompleted(false);
          onClose();
        }, 900);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-zinc-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-checkout-title"
    >
      <div className="w-full sm:max-w-md max-h-[92dvh] sm:max-h-[90vh] bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-t-2xl sm:rounded-xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
            <h2
              id="share-checkout-title"
              className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50"
            >
              Share Checkout Link
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-1.5 flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-5">
          <div>
            <div className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              {product.name}
            </div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              <span className="font-mono tabular-nums">{product.priceLabel}</span> ·{' '}
              {product.billingCycle} · Instant download after payment
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Direct Checkout URL
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={checkoutUrl}
                className="flex-1 min-w-0 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm sm:text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg text-zinc-700 dark:text-zinc-300"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <form
            onSubmit={handleSimulatePurchase}
            className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3"
          >
            <div>
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Test Buyer Checkout
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Record a sample purchase via this link to test fulfillment and Orders &amp; Sales.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Buyer name"
                className="px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-base sm:text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              <input
                type="email"
                required
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="buyer@email.com"
                className="px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-base sm:text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || completed}
              className="w-full py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-white bg-zinc-950 dark:bg-zinc-100 dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-60 rounded-lg cursor-pointer transition-colors"
            >
              {completed
                ? 'Order Recorded'
                : submitting
                  ? 'Processing Order...'
                  : `Complete Test Purchase (${product.priceLabel})`}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
