import { useEffect, useState } from 'react';
import { Check, Copy, Download, EyeOff, X } from 'lucide-react';
import type { ExperienceMode, VaultFile } from '../types';
import { formatBytes, formatDate, getCategoryLabel } from '../utils/format';

interface FilePreviewModalProps {
  file: VaultFile | null;
  mode: ExperienceMode;
  activeProductIds: string[];
  onClose: () => void;
  onDownload: (file: VaultFile) => void;
}

export function FilePreviewModal({
  file,
  mode,
  activeProductIds,
  onClose,
  onDownload,
}: FilePreviewModalProps) {
  const [textContent, setTextContent] = useState<string | null>(null);
  const [loadingText, setLoadingText] = useState(false);
  const [copied, setCopied] = useState(false);

  const isTextLike = Boolean(
    file &&
      (file.mimeType.startsWith('text/') ||
        file.mimeType === 'application/json' ||
        file.category === 'code' ||
        file.category === 'doc'),
  );

  const contentUrl = file
    ? `/api/files/${file.id}/content?mode=${mode}&activeProducts=${encodeURIComponent(
        activeProductIds.join(','),
      )}`
    : '';

  useEffect(() => {
    if (!file) return;
    setCopied(false);

    if (isTextLike && !file.mimeType.includes('pdf')) {
      setLoadingText(true);
      fetch(`${contentUrl}&track=1`)
        .then((res) => (res.ok ? res.text() : Promise.reject(new Error('Failed to load preview'))))
        .then((txt) => setTextContent(txt))
        .catch(() => setTextContent('Unable to render inline text preview for this file.'))
        .finally(() => setLoadingText(false));
    } else {
      setTextContent(null);
      fetch(`${contentUrl}&track=1`, { method: 'GET' }).catch(() => {});
    }
  }, [file?.id]);

  if (!file) return null;

  const canDownload = mode === 'admin' || file.accessPermission === 'download';
  const isCsv = file.originalFilename.toLowerCase().endsWith('.csv') || file.mimeType === 'text/csv';

  const handleCopy = async () => {
    if (!textContent) return;
    try {
      await navigator.clipboard.writeText(textContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const renderCsvTable = (raw: string) => {
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return null;
    const headers = lines[0].split(',');
    const rows = lines.slice(1).map((row) => row.split(','));

    return (
      <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-800 rounded-lg">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800">
              {headers.map((h, idx) => (
                <th
                  key={idx}
                  className="py-2.5 px-3 font-semibold text-zinc-700 dark:text-zinc-200 whitespace-nowrap"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 font-mono tabular-nums">
            {rows.map((cells, rIdx) => (
              <tr key={rIdx} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                {cells.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    className="py-2 px-3 text-zinc-700 dark:text-zinc-300 whitespace-nowrap"
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-zinc-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
    >
      <div className="w-full sm:max-w-4xl max-h-[92dvh] sm:max-h-[90vh] bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-t-2xl sm:rounded-xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 shrink-0">
          <div className="flex items-start justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <h2
                id="preview-modal-title"
                className="font-display text-base sm:text-lg font-semibold text-zinc-950 dark:text-zinc-50 truncate"
              >
                {file.name}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 break-words">
                {file.originalFilename} · {getCategoryLabel(file.category)} ·{' '}
                <span className="font-mono tabular-nums">{formatBytes(file.sizeBytes)}</span> ·
                Updated <span className="font-mono tabular-nums">{formatDate(file.updatedAt)}</span>
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="sm:hidden min-w-[44px] min-h-[44px] p-2 flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-white rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
            {textContent && (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer flex-1 sm:flex-initial"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy Text</span>
                  </>
                )}
              </button>
            )}

            {canDownload ? (
              <button
                type="button"
                onClick={() => onDownload(file)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-white bg-[#FF542E] hover:bg-[#E8441F] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer flex-1 sm:flex-initial"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download</span>
              </button>
            ) : (
              <span className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 rounded-lg whitespace-nowrap shrink-0 flex-1 sm:flex-initial">
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Preview only</span>
              </span>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="hidden sm:flex p-2 text-zinc-500 hover:text-zinc-950 dark:hover:text-white rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto flex-1 bg-zinc-50/70 dark:bg-[#0E1013]">
          {file.category === 'pdf' && (
            <div className="w-full h-[55dvh] sm:h-[62vh] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
              <iframe title={file.name} src={contentUrl} className="w-full h-full border-0" />
            </div>
          )}

          {file.category === 'image' && (
            <div className="flex items-center justify-center bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 sm:p-6 min-h-[240px] sm:min-h-[320px]">
              <img
                src={contentUrl}
                alt={file.name}
                referrerPolicy="no-referrer"
                className="max-h-[55dvh] sm:max-h-[60vh] max-w-full object-contain rounded"
              />
            </div>
          )}

          {file.category === 'audio' && (
            <div className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-5">
                <img
                  src={file.thumbnailUrl}
                  alt={file.name}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-lg object-cover border border-zinc-200 dark:border-zinc-800 shrink-0"
                />
                <div>
                  <h3 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
                    {file.name}
                  </h3>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    {file.description}
                  </p>
                </div>
              </div>
              <audio controls className="w-full" src={contentUrl}>
                Your browser does not support audio playback.
              </audio>
            </div>
          )}

          {file.category === 'video' && (
            <div className="bg-black rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800">
              <video controls className="w-full max-h-[55dvh] sm:max-h-[62vh]" src={contentUrl}>
                Your browser does not support video playback.
              </video>
            </div>
          )}

          {isTextLike && file.category !== 'pdf' && (
            <div className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 sm:p-5">
              {loadingText ? (
                <div className="space-y-2.5 animate-pulse">
                  <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded w-1/3" />
                  <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded w-full" />
                  <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded w-5/6" />
                </div>
              ) : isCsv && textContent ? (
                renderCsvTable(textContent)
              ) : (
                <pre className="font-mono text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed overflow-x-auto">
                  {textContent}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
