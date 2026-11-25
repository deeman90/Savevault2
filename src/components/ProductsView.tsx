import { useState, type DragEvent, type FormEvent } from 'react';
import { ArrowLeft, Share2, Trash2, UploadCloud, X } from 'lucide-react';
import type {
  ExperienceMode,
  HubSettings,
  ProductTier,
  VaultFile,
  WorkspaceTab,
} from '../types';
import { COVER_OPTIONS, formatBytes } from '../utils/format';

interface ProductsViewProps {
  settings: HubSettings;
  products: ProductTier[];
  files: VaultFile[];
  mode: ExperienceMode;
  activeProductIds: string[];
  onToggleProductPass: (productId: string) => void;
  onUnlockProduct: (productId: string) => Promise<void>;
  onShareProduct: (product: ProductTier) => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
  onOpenHowToUse: () => void;
  onRefresh: () => Promise<void>;
}

export function ProductsView({
  settings,
  products,
  files,
  mode,
  activeProductIds,
  onToggleProductPass,
  onUnlockProduct,
  onShareProduct,
  onNavigateTab,
  onOpenHowToUse,
  onRefresh,
}: ProductsViewProps) {
  const [addMode, setAddMode] = useState(false);
  const [managingProductId, setManagingProductId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [priceAmount, setPriceAmount] = useState('19');
  const [billingCycle, setBillingCycle] = useState('one-time');
  const [description, setDescription] = useState('');
  const [coverUrl, setCoverUrl] = useState(COVER_OPTIONS[0].url);
  const [attachedFileIds, setAttachedFileIds] = useState<string[]>([]);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleToggleGetStarted = async (hide: boolean) => {
    await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hideGetStarted: hide }),
    });
    await onRefresh();
  };

  const toggleAttachedFile = (fileId: string) => {
    setAttachedFileIds((prev) =>
      prev.includes(fileId) ? prev.filter((id) => id !== fileId) : [...prev, fileId],
    );
  };

  const handleQueueFiles = (picked: FileList | File[]) => {
    const valid = Array.from(picked).filter(
      (f) => f.name !== '.DS_Store' && f.name !== 'Thumbs.db',
    );
    if (valid.length === 0) return;

    setUploadError(null);
    setPendingFiles((prev) => {
      const next = [...prev];
      for (const file of valid) {
        const exists = next.some((f) => f.name === file.name && f.size === file.size);
        if (!exists) next.push(file);
      }
      return next;
    });

    if (!name.trim() && valid[0]) {
      setName(valid[0].name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '));
    }
  };

  const handleDropFiles = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    if (e.dataTransfer.files?.length) {
      handleQueueFiles(e.dataTransfer.files);
    }
  };

  const removePendingFile = (index: number) => {
    setPendingFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCreateProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setUploadError(null);
    try {
      const uploadedIds: string[] = [];
      for (const file of pendingFiles) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('name', file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '));
        formData.append('description', description.trim());
        formData.append('thumbnailUrl', coverUrl);
        formData.append('accessPermission', 'download');

        const uploadRes = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
        });
        if (!uploadRes.ok) {
          const errBody = await uploadRes.json().catch(() => ({}));
          throw new Error(errBody.error || `Failed to upload ${file.name}.`);
        }
        const uploadPayload = (await uploadRes.json()) as { file?: VaultFile };
        if (uploadPayload.file?.id) {
          uploadedIds.push(uploadPayload.file.id);
        }
      }

      const normalizedPrice = priceAmount.trim().startsWith('$')
        ? priceAmount.trim()
        : `$${priceAmount.trim() || '0'}`;
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          priceLabel: normalizedPrice,
          billingCycle,
          description,
          coverUrl,
          attachedFileIds: Array.from(new Set([...attachedFileIds, ...uploadedIds])),
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'Failed to publish product.');
      }

      setName('');
      setPriceAmount('19');
      setBillingCycle('one-time');
      setDescription('');
      setAttachedFileIds([]);
      setPendingFiles([]);
      setAddMode(false);
      await onRefresh();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to publish product.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (product: ProductTier) => {
    const res = await fetch(`/api/products/${product.id}`, { method: 'DELETE' });
    if (res.ok) await onRefresh();
  };

  const toggleFileForProduct = async (file: VaultFile, productId: string) => {
    const has = file.requiredProductIds.includes(productId);
    const updated = has
      ? file.requiredProductIds.filter((id) => id !== productId)
      : [...file.requiredProductIds, productId];
    await fetch(`/api/files/${file.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requiredProductIds: updated }),
    });
    await onRefresh();
  };

  if (addMode) {
    return (
      <section className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Upload &amp; Publish Product
            </h1>
            <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400">
              Upload deliverables, set a price, and publish a digital product
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setAddMode(false);
              setUploadError(null);
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-white bg-[#1E3A8A] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Products</span>
          </button>
        </div>

        <form
          onSubmit={handleCreateProduct}
          className="max-w-2xl mx-auto bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 space-y-5"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Upload Deliverable Files
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Upload new files from your device or attach existing deliverables from your vault.
            </p>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={handleDropFiles}
            className={`border border-dashed rounded-xl p-4 sm:p-5 text-center transition-colors ${
              isDraggingFile
                ? 'border-[#2563EB] bg-[#2563EB]/5'
                : 'border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50'
            }`}
          >
            <UploadCloud className="w-7 h-7 mx-auto text-zinc-400" aria-hidden="true" />
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              Drag and drop PDFs, templates, images, audio, or video here (up to 150 MB)
            </p>
            <label className="mt-3 inline-flex items-center justify-center px-3.5 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 rounded-lg cursor-pointer transition-colors">
              <span>{pendingFiles.length > 0 ? 'Add More Files' : 'Select Files to Upload'}</span>
              <input
                type="file"
                multiple
                className="sr-only"
                onChange={(e) => {
                  if (e.target.files) handleQueueFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          {pendingFiles.length > 0 && (
            <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {pendingFiles.map((file, idx) => (
                <div
                  key={`${file.name}-${file.size}-${idx}`}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {file.name}
                    </div>
                    <div className="font-mono tabular-nums text-zinc-400">
                      {formatBytes(file.size)} · Ready to upload
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removePendingFile(idx)}
                    aria-label={`Remove ${file.name}`}
                    className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-1.5 flex items-center justify-center text-zinc-400 hover:text-red-600 rounded-md cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
            <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Product Details
            </h3>
          </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Product Title
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Creator Notion & Figma Kit"
                  className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Price (USD)
                </label>
                <input
                  type="text"
                  required
                  value={priceAmount}
                  onChange={(e) => setPriceAmount(e.target.value)}
                  placeholder="19"
                  className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm font-mono bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Billing Cadence
                </label>
                <select
                  value={billingCycle}
                  onChange={(e) => setBillingCycle(e.target.value)}
                  className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  <option value="one-time">One-time purchase</option>
                  <option value="per month">Monthly subscription</option>
                  <option value="per year">Annual subscription</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Cover Photo
                </label>
                <select
                  value={coverUrl}
                  onChange={(e) => setCoverUrl(e.target.value)}
                  className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  {COVER_OPTIONS.map((opt) => (
                    <option key={opt.url} value={opt.url}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Product Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what customers receive immediately after checkout..."
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Attach Existing Vault Deliverables
              </span>
              <div className="max-h-44 overflow-y-auto border border-zinc-200 dark:border-zinc-800 rounded-lg divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {files.map((file) => {
                  const checked = attachedFileIds.includes(file.id);
                  return (
                    <label
                      key={file.id}
                      className="flex items-center justify-between gap-3 px-3 py-2.5 min-h-[44px] sm:min-h-0 sm:py-2 text-xs cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAttachedFile(file.id)}
                          className="w-4 h-4 accent-[#2563EB]"
                        />
                        <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                          {file.name}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-zinc-400 shrink-0">
                        {formatBytes(file.sizeBytes)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {uploadError && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">{uploadError}</p>
            )}

            <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setAddMode(false);
                  setUploadError(null);
                }}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg cursor-pointer transition-colors"
              >
                {saving
                  ? pendingFiles.length > 0
                    ? 'Uploading & Publishing...'
                    : 'Publishing...'
                  : 'Publish Product'}
              </button>
            </div>
          </form>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-2 sm:pb-3">
        <div className="flex items-center gap-5 sm:gap-6 text-sm overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => onNavigateTab('products')}
            className="relative py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 flex items-center font-medium text-zinc-950 dark:text-zinc-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            Products
            <span className="absolute inset-x-0 -bottom-[9px] sm:-bottom-[13px] h-0.5 bg-zinc-950 dark:bg-zinc-50" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('orders')}
            className="py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 flex items-center font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200 cursor-pointer whitespace-nowrap shrink-0"
          >
            Orders &amp; Sales
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('settings')}
            className="py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 flex items-center font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200 cursor-pointer whitespace-nowrap shrink-0"
          >
            Settings
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenHowToUse}
          className="min-h-[44px] sm:min-h-0 px-2 sm:px-0 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 cursor-pointer whitespace-nowrap shrink-0"
        >
          How to use
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 text-balance">
            Your Products
          </h1>
          <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400">
            Manage your digital products
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {settings.hideGetStarted && (
            <button
              type="button"
              onClick={() => handleToggleGetStarted(false)}
              className="min-h-[44px] sm:min-h-0 px-2 sm:px-0 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer whitespace-nowrap"
            >
              Show guide
            </button>
          )}
          <button
            type="button"
            onClick={() => setAddMode(true)}
            className="inline-flex items-center justify-center px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            Add product
          </button>
        </div>
      </div>

      {!settings.hideGetStarted && (
        <div className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Get started
            </h2>
            <button
              type="button"
              onClick={() => handleToggleGetStarted(true)}
              className="min-h-[44px] sm:min-h-0 px-2 sm:px-0 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
            >
              Hide
            </button>
          </div>

          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-zinc-100 dark:bg-zinc-800 text-xs font-mono font-semibold flex items-center justify-center shrink-0 text-zinc-700 dark:text-zinc-300 mt-0.5">
                  1
                </span>
                <div>
                  <div className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    Add your first product
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Upload a file, set a price and add a cover photo.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAddMode(true)}
                className="inline-flex items-center justify-center px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center transition-colors"
              >
                Add product
              </button>
            </div>

            <div className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-zinc-100 dark:bg-zinc-800 text-xs font-mono font-semibold flex items-center justify-center shrink-0 text-zinc-700 dark:text-zinc-300 mt-0.5">
                2
              </span>
              <div>
                <div className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  Share your checkout link
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Click Share on a product. Buyers don&apos;t need a Whop account: they pay and get
                  an instant download.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-zinc-100 dark:bg-zinc-800 text-xs font-mono font-semibold flex items-center justify-center shrink-0 text-zinc-700 dark:text-zinc-300 mt-0.5">
                3
              </span>
              <div>
                <div className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  Get your first sale
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Post the link on Instagram, in emails or on your website. Members can also buy
                  from your store in Whop.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {products.map((product) => {
          const linkedFiles = files.filter((f) =>
            product.isDefaultFree
              ? f.requiredProductIds.length === 0
              : f.requiredProductIds.includes(product.id),
          );
          const totalBytes = linkedFiles.reduce((acc, f) => acc + f.sizeBytes, 0);
          const memberHasAccess =
            product.isDefaultFree || activeProductIds.includes(product.id);
          const isManaging = managingProductId === product.id;

          return (
            <div
              key={product.id}
              className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="aspect-[4/3] w-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden border-b border-zinc-200 dark:border-zinc-800">
                  <img
                    src={product.coverUrl || COVER_OPTIONS[0].url}
                    alt={`${product.name} cover`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
                        {product.name}
                      </h2>
                      <div className="mt-1 flex items-baseline gap-1.5">
                        <span className="font-mono text-2xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                          {product.priceLabel}
                        </span>
                        <span className="text-xs text-zinc-500 dark:text-zinc-400">
                          {product.billingCycle}
                        </span>
                      </div>
                    </div>
                    {mode === 'admin' && !product.isDefaultFree && (
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(product)}
                        aria-label={`Delete ${product.name}`}
                        className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-1.5 flex items-center justify-center text-zinc-400 hover:text-red-600 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <p className="mt-2.5 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {product.description}
                  </p>

                  <dl className="mt-4 pt-4 border-t border-zinc-100 dark:border-zinc-800 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <dt className="text-zinc-500 dark:text-zinc-400">Files</dt>
                      <dd className="mt-0.5 font-mono font-medium tabular-nums text-zinc-950 dark:text-zinc-100">
                        {linkedFiles.length}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-zinc-500 dark:text-zinc-400">Size</dt>
                      <dd className="mt-0.5 font-mono font-medium tabular-nums text-zinc-950 dark:text-zinc-100">
                        {formatBytes(totalBytes)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-zinc-500 dark:text-zinc-400">Members</dt>
                      <dd className="mt-0.5 font-mono font-medium tabular-nums text-zinc-950 dark:text-zinc-100">
                        {product.memberCount.toLocaleString()}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              <div className="px-4 sm:px-5 pb-4 sm:pb-5 space-y-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onShareProduct(product)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Share</span>
                  </button>

                  {mode === 'member' ? (
                    product.isDefaultFree ? (
                      <div className="flex-1 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 flex items-center justify-center text-center text-xs font-medium text-zinc-500 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 rounded-lg">
                        Included Free
                      </div>
                    ) : memberHasAccess ? (
                      <button
                        type="button"
                        onClick={() => onToggleProductPass(product.id)}
                        className="flex-1 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors cursor-pointer"
                      >
                        Active Pass
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onUnlockProduct(product.id)}
                        className="flex-1 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer"
                      >
                        Unlock ({product.priceLabel})
                      </button>
                    )
                  ) : !product.isDefaultFree ? (
                    <button
                      type="button"
                      onClick={() => setManagingProductId(isManaging ? null : product.id)}
                      className="flex-1 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                    >
                      {isManaging ? 'Done' : 'Assign Files'}
                    </button>
                  ) : (
                    <div className="flex-1 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 flex items-center justify-center text-center text-xs font-medium text-zinc-500 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 rounded-lg">
                      Default Free Tier
                    </div>
                  )}
                </div>

                {mode === 'admin' && isManaging && !product.isDefaultFree && (
                  <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-1.5 max-h-44 overflow-y-auto">
                    {files.map((file) => {
                      const assigned = file.requiredProductIds.includes(product.id);
                      return (
                        <label
                          key={file.id}
                          className="flex items-center gap-2.5 text-xs text-zinc-700 dark:text-zinc-300 py-2 sm:py-1 min-h-[40px] sm:min-h-0 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={assigned}
                            onChange={() => toggleFileForProduct(file, product.id)}
                            className="w-4 h-4 accent-[#2563EB]"
                          />
                          <span className="truncate">{file.name}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
