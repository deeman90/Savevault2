import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { AccessPermission, ProductTier, VaultFile, VaultFolder } from '../types';
import { COVER_OPTIONS } from '../utils/format';

interface FileEditorModalProps {
  file: VaultFile | null;
  folders: VaultFolder[];
  products: ProductTier[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function FileEditorModal({
  file,
  folders,
  products,
  onClose,
  onSaved,
}: FileEditorModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [folderId, setFolderId] = useState('');
  const [revision, setRevision] = useState('1.0');
  const [accessPermission, setAccessPermission] = useState<AccessPermission>('download');
  const [requiredProductIds, setRequiredProductIds] = useState<string[]>([]);
  const [thumbnailUrl, setThumbnailUrl] = useState(COVER_OPTIONS[0].url);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!file) return;
    setName(file.name);
    setDescription(file.description);
    setFolderId(file.folderId);
    setRevision(file.revision);
    setAccessPermission(file.accessPermission);
    setRequiredProductIds(file.requiredProductIds);
    setThumbnailUrl(file.thumbnailUrl);
  }, [file]);

  if (!file) return null;

  const toggleProduct = (id: string) => {
    setRequiredProductIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/files/${file.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          description,
          folderId,
          revision,
          accessPermission,
          requiredProductIds,
          thumbnailUrl,
        }),
      });
      if (res.ok) {
        await onSaved();
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-zinc-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-file-title"
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] sm:max-h-[90vh] bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-t-2xl sm:rounded-xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
          <h2
            id="edit-file-title"
            className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50"
          >
            Edit Deliverable Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit modal"
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-1.5 flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Title
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF542E]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Revision
              </label>
              <input
                type="text"
                value={revision}
                onChange={(e) => setRevision(e.target.value)}
                className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm font-mono bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF542E]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF542E]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Folder
              </label>
              <select
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF542E]"
              >
                {folders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Cover Thumbnail
              </label>
              <select
                value={thumbnailUrl}
                onChange={(e) => setThumbnailUrl(e.target.value)}
                className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF542E]"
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
              Member Permission
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg">
              <button
                type="button"
                onClick={() => setAccessPermission('download')}
                className={`py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  accessPermission === 'download'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                Allow Download
              </button>
              <button
                type="button"
                onClick={() => setAccessPermission('view_only')}
                className={`py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  accessPermission === 'view_only'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                Preview Only
              </button>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Required Product Access
            </span>
            <div className="space-y-1.5">
              {products
                .filter((p) => !p.isDefaultFree)
                .map((product) => {
                  const checked = requiredProductIds.includes(product.id);
                  return (
                    <label
                      key={product.id}
                      className="flex items-center gap-2.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleProduct(product.id)}
                        className="w-4 h-4 accent-[#FF542E]"
                      />
                      <span className="font-medium text-zinc-900 dark:text-zinc-100">
                        {product.name}
                      </span>
                      <span className="ml-auto font-mono tabular-nums text-zinc-500">
                        {product.priceLabel}
                      </span>
                    </label>
                  );
                })}
            </div>
          </div>

          <div className="pt-3 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 border-t border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-white bg-zinc-950 dark:bg-zinc-100 dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 rounded-lg cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
