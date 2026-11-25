import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { VaultFolder } from '../types';
import { COVER_OPTIONS } from '../utils/format';

interface FolderModalProps {
  isOpen: boolean;
  editingFolder: VaultFolder | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function FolderModal({ isOpen, editingFolder, onClose, onSaved }: FolderModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [coverUrl, setCoverUrl] = useState(COVER_OPTIONS[0].url);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editingFolder) {
      setName(editingFolder.name);
      setDescription(editingFolder.description);
      setCoverUrl(editingFolder.coverUrl);
    } else {
      setName('');
      setDescription('');
      setCoverUrl(COVER_OPTIONS[0].url);
    }
  }, [editingFolder, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const url = editingFolder ? `/api/folders/${editingFolder.id}` : '/api/folders';
      const method = editingFolder ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, coverUrl }),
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
      aria-labelledby="folder-modal-title"
    >
      <div className="w-full sm:max-w-md max-h-[92dvh] sm:max-h-[90vh] bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-t-2xl sm:rounded-xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
          <h2
            id="folder-modal-title"
            className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50"
          >
            {editingFolder ? 'Edit Folder' : 'New Vault Folder'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close folder dialog"
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-1.5 flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 overflow-y-auto space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Folder Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., 05. Video Workshops"
              className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF542E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary shown to members..."
              className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF542E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Default Cover Artwork
            </label>
            <select
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
              className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF542E]"
            >
              {COVER_OPTIONS.map((opt) => (
                <option key={opt.url} value={opt.url}>
                  {opt.label}
                </option>
              ))}
            </select>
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
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-white bg-[#FF542E] hover:bg-[#E8441F] rounded-lg cursor-pointer"
            >
              {saving ? 'Saving...' : editingFolder ? 'Save Folder' : 'Create Folder'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
