import { X } from 'lucide-react';

interface HowToUseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function HowToUseModal({ isOpen, onClose }: HowToUseModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-zinc-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-use-title"
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] sm:max-h-[90vh] bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-t-2xl sm:rounded-xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
          <h2
            id="how-to-use-title"
            className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50"
          >
            How to Use Save Vault
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-1.5 flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-sm text-zinc-700 dark:text-zinc-300">
          <div className="flex items-start gap-3">
            <span className="w-6 h-6 rounded-full bg-zinc-100 dark:bg-zinc-800 text-xs font-mono font-semibold flex items-center justify-center shrink-0 text-zinc-900 dark:text-zinc-100">
              1
            </span>
            <div>
              <h3 className="font-medium text-zinc-950 dark:text-zinc-50">
                Upload deliverables or folders
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Use <strong>Upload File</strong> in the Vault to upload individual PDFs, media,
                documents, or entire local folders.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="w-6 h-6 rounded-full bg-zinc-100 dark:bg-zinc-800 text-xs font-mono font-semibold flex items-center justify-center shrink-0 text-zinc-900 dark:text-zinc-100">
              2
            </span>
            <div>
              <h3 className="font-medium text-zinc-950 dark:text-zinc-50">
                Create a product and link files
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Open <strong>Products</strong>, click <strong>Add product</strong>, set your price
                and cover photo, and attach the vault files buyers receive after checkout.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="w-6 h-6 rounded-full bg-zinc-100 dark:bg-zinc-800 text-xs font-mono font-semibold flex items-center justify-center shrink-0 text-zinc-900 dark:text-zinc-100">
              3
            </span>
            <div>
              <h3 className="font-medium text-zinc-950 dark:text-zinc-50">
                Share your checkout link and track orders
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Click <strong>Share</strong> on any product to copy a direct checkout URL or test a
                purchase. Completed sales appear immediately inside <strong>Orders &amp; Sales</strong>.
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
