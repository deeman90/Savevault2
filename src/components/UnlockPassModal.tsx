import { useState } from 'react';
import { Lock, X } from 'lucide-react';
import type { ProductTier, VaultFile } from '../types';

interface UnlockPassModalProps {
  file: VaultFile | null;
  products: ProductTier[];
  onClose: () => void;
  onUnlockProduct: (productId: string) => Promise<void>;
}

export function UnlockPassModal({
  file,
  products,
  onClose,
  onUnlockProduct,
}: UnlockPassModalProps) {
  const [unlockingId, setUnlockingId] = useState<string | null>(null);

  if (!file) return null;

  const eligibleProducts = products.filter((p) => file.requiredProductIds.includes(p.id));

  const handleUnlock = async (productId: string) => {
    setUnlockingId(productId);
    try {
      await onUnlockProduct(productId);
      onClose();
    } finally {
      setUnlockingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-zinc-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unlock-modal-title"
    >
      <div className="w-full sm:max-w-md max-h-[92dvh] sm:max-h-[90vh] bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-t-2xl sm:rounded-xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#FF542E]" aria-hidden="true" />
            <h2
              id="unlock-modal-title"
              className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50"
            >
              Unlock Deliverable
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close unlock dialog"
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-1.5 flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          <div>
            <p className="text-sm font-medium text-zinc-950 dark:text-zinc-50">{file.name}</p>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              This asset is gated inside the creator&apos;s Whop hub. Select an eligible pass below
              to unlock instant access.
            </p>
          </div>

          <div className="space-y-2.5">
            {eligibleProducts.map((product) => (
              <div
                key={product.id}
                className="p-3.5 border border-zinc-200 dark:border-zinc-800 rounded-lg flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    {product.name}
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    <span className="font-mono tabular-nums font-medium text-zinc-900 dark:text-zinc-100">
                      {product.priceLabel}
                    </span>{' '}
                    · {product.billingCycle}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={unlockingId === product.id}
                  onClick={() => handleUnlock(product.id)}
                  className="px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-white bg-[#FF542E] hover:bg-[#E8441F] disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  {unlockingId === product.id ? 'Unlocking...' : 'Grant Access'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
