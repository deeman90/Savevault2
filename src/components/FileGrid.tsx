import { useState } from 'react';
import {
  Download,
  Eye,
  FileCode2,
  FileText,
  Film,
  Image as ImageIcon,
  Lock,
  Music,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { ExperienceMode, ProductTier, VaultFile, VaultFolder } from '../types';
import { formatBytes, formatDate, getCategoryLabel } from '../utils/format';

interface FileGridProps {
  files: VaultFile[];
  folders: VaultFolder[];
  products: ProductTier[];
  viewLayout: 'grid' | 'table';
  mode: ExperienceMode;
  activeProductIds: string[];
  showDownloadCounts: boolean;
  onPreview: (file: VaultFile) => void;
  onDownload: (file: VaultFile) => void;
  onRequestUnlock: (file: VaultFile) => void;
  onEditFile: (file: VaultFile) => void;
  onDeleteFile: (file: VaultFile) => void;
  onOpenUpload: () => void;
}

function CategoryIcon({ category }: { category: VaultFile['category'] }) {
  switch (category) {
    case 'pdf':
    case 'doc':
      return <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'image':
      return <ImageIcon className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'audio':
      return <Music className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'video':
      return <Film className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'code':
      return <FileCode2 className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
}

function FileThumbnail({ file }: { file: VaultFile }) {
  const [failed, setFailed] = useState(false);

  if (failed || !file.thumbnailUrl) {
    return (
      <div className="w-full h-full bg-zinc-100 dark:bg-zinc-800 flex flex-col items-center justify-center gap-2 p-4 text-zinc-500 dark:text-zinc-400">
        <CategoryIcon category={file.category} />
        <span className="text-xs font-medium text-center line-clamp-1">{file.name}</span>
      </div>
    );
  }

  return (
    <img
      src={file.thumbnailUrl}
      alt={`${file.name} cover preview`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
    />
  );
}

export function FileGrid({
  files,
  folders,
  products,
  viewLayout,
  mode,
  activeProductIds,
  showDownloadCounts,
  onPreview,
  onDownload,
  onRequestUnlock,
  onEditFile,
  onDeleteFile,
  onOpenUpload,
}: FileGridProps) {
  const isUnlocked = (file: VaultFile) => {
    if (mode === 'admin') return true;
    if (file.requiredProductIds.length === 0) return true;
    return file.requiredProductIds.some((id) => activeProductIds.includes(id));
  };

  const getAccessLabel = (file: VaultFile) => {
    if (file.requiredProductIds.length === 0) return 'Free Starter';
    const names = file.requiredProductIds
      .map((id) => products.find((p) => p.id === id)?.name)
      .filter(Boolean);
    return names.length > 0 ? names[0]! : 'Gated Pass';
  };

  if (files.length === 0) {
    return (
      <div className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-12 text-center">
        <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
          No deliverables match this filter
        </h3>
        <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
          Try clearing your search query, switching folders, or uploading a new file into this
          collection.
        </p>
        {mode === 'admin' && (
          <button
            type="button"
            onClick={onOpenUpload}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#FF542E] hover:bg-[#E8441F] rounded-lg transition-colors cursor-pointer"
          >
            Upload First File
          </button>
        )}
      </div>
    );
  }

  if (viewLayout === 'table') {
    return (
      <>
        <div className="md:hidden bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-100 dark:divide-zinc-800/80 overflow-hidden">
          {files.map((file) => {
            const unlocked = isUnlocked(file);
            const canDownload =
              mode === 'admin' || (unlocked && file.accessPermission === 'download');

            return (
              <div key={file.id} className="p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => (unlocked ? onPreview(file) : onRequestUnlock(file))}
                    className="flex items-start gap-2.5 min-w-0 text-left cursor-pointer"
                  >
                    <span className="mt-0.5 text-zinc-500 dark:text-zinc-400 shrink-0">
                      <CategoryIcon category={file.category} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-zinc-950 dark:text-zinc-100 line-clamp-1">
                        {file.name}
                      </span>
                      <span className="block mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        {getCategoryLabel(file.category)} ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatBytes(file.sizeBytes)}
                        </span>{' '}
                        · {unlocked ? getAccessLabel(file) : `Locked (${getAccessLabel(file)})`}
                      </span>
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {unlocked ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onPreview(file)}
                        className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 rounded-lg cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Preview</span>
                      </button>
                      {canDownload && (
                        <button
                          type="button"
                          onClick={() => onDownload(file)}
                          className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-zinc-950 dark:bg-zinc-100 dark:text-zinc-950 rounded-lg cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Download</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRequestUnlock(file)}
                      className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#FF542E] rounded-lg cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Unlock</span>
                    </button>
                  )}

                  {mode === 'admin' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onEditFile(file)}
                        aria-label={`Edit ${file.name}`}
                        className="min-w-[42px] min-h-[42px] flex items-center justify-center text-zinc-500 border border-zinc-200 dark:border-zinc-800 rounded-lg cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteFile(file)}
                        aria-label={`Delete ${file.name}`}
                        className="min-w-[42px] min-h-[42px] flex items-center justify-center text-zinc-500 hover:text-red-600 border border-zinc-200 dark:border-zinc-800 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="hidden md:block bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  <th className="py-3 px-4">Deliverable</th>
                  <th className="py-3 px-4">Folder</th>
                  <th className="py-3 px-4">Access</th>
                  <th className="py-3 px-4 text-right">Size</th>
                  {showDownloadCounts && <th className="py-3 px-4 text-right">Downloads</th>}
                  <th className="py-3 px-4 text-right">Updated</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-sm">
                {files.map((file) => {
                  const unlocked = isUnlocked(file);
                  const folderName =
                    folders.find((f) => f.id === file.folderId)?.name ?? 'General';
                  const canDownload =
                    mode === 'admin' || (unlocked && file.accessPermission === 'download');

                  return (
                    <tr
                      key={file.id}
                      className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-4 max-w-xs">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-zinc-500 dark:text-zinc-400 shrink-0">
                            <CategoryIcon category={file.category} />
                          </span>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => (unlocked ? onPreview(file) : onRequestUnlock(file))}
                              className="font-medium text-zinc-950 dark:text-zinc-100 hover:text-[#FF542E] transition-colors truncate block text-left cursor-pointer"
                            >
                              {file.name}
                            </button>
                            <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                              {getCategoryLabel(file.category)} · v{file.revision} ·{' '}
                              {file.accessPermission === 'view_only'
                                ? 'Preview only'
                                : 'Downloadable'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                        {folderName}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                        {unlocked ? (
                          <span>{getAccessLabel(file)}</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                            <Lock className="w-3 h-3" aria-hidden="true" />
                            {getAccessLabel(file)}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-400 text-right whitespace-nowrap">
                        {formatBytes(file.sizeBytes)}
                      </td>
                      {showDownloadCounts && (
                        <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-400 text-right whitespace-nowrap">
                          {file.downloads.toLocaleString()}
                        </td>
                      )}
                      <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 text-right whitespace-nowrap">
                        {formatDate(file.updatedAt)}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {unlocked ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onPreview(file)}
                                className="px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md transition-colors cursor-pointer"
                              >
                                Preview
                              </button>
                              {canDownload && (
                                <button
                                  type="button"
                                  onClick={() => onDownload(file)}
                                  className="px-2.5 py-1.5 text-xs font-medium text-white bg-zinc-950 dark:bg-zinc-100 dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 rounded-md transition-colors cursor-pointer"
                                >
                                  Download
                                </button>
                              )}
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onRequestUnlock(file)}
                              className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#FF542E] hover:bg-[#E8441F] rounded-md transition-colors cursor-pointer"
                            >
                              Unlock
                            </button>
                          )}
                          {mode === 'admin' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onEditFile(file)}
                                aria-label={`Edit ${file.name}`}
                                className="p-1.5 text-zinc-500 hover:text-zinc-950 dark:hover:text-white rounded-md cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteFile(file)}
                                aria-label={`Delete ${file.name}`}
                                className="p-1.5 text-zinc-500 hover:text-red-600 rounded-md cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
      {files.map((file) => {
        const unlocked = isUnlocked(file);
        const folderName = folders.find((f) => f.id === file.folderId)?.name ?? 'Vault';
        const canDownload = mode === 'admin' || (unlocked && file.accessPermission === 'download');

        return (
          <article
            key={file.id}
            className="group bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden flex flex-col transition-colors hover:border-zinc-300 dark:hover:border-zinc-700"
          >
            <button
              type="button"
              onClick={() => (unlocked ? onPreview(file) : onRequestUnlock(file))}
              className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-100 dark:bg-zinc-900 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF542E]"
            >
              <FileThumbnail file={file} />
              {!unlocked && (
                <div className="absolute inset-0 bg-zinc-950/55 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 p-4 text-white">
                  <Lock className="w-5 h-5" aria-hidden="true" />
                  <span className="text-xs font-medium text-center">
                    Requires {getAccessLabel(file)}
                  </span>
                </div>
              )}
            </button>

            <div className="p-4 flex-1 flex flex-col">
              <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                <span className="truncate">{folderName}</span>
                <span aria-hidden="true">·</span>
                <span className="shrink-0">{getCategoryLabel(file.category)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums shrink-0">
                  {formatBytes(file.sizeBytes)}
                </span>
              </div>

              <h3 className="mt-1.5 font-display text-base font-semibold text-zinc-950 dark:text-zinc-50 leading-snug line-clamp-1">
                {file.name}
              </h3>

              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-2">
                {file.description}
              </p>

              <div className="mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="truncate">
                  {file.accessPermission === 'view_only' ? 'Preview only' : 'Downloadable'}
                  {showDownloadCounts ? (
                    <>
                      {' '}
                      ·{' '}
                      <span className="font-mono tabular-nums">
                        {file.downloads.toLocaleString()} dl
                      </span>
                    </>
                  ) : null}
                </span>
                <span className="font-mono tabular-nums shrink-0">v{file.revision}</span>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                {unlocked ? (
                  <div className="flex items-center gap-2 flex-1">
                    <button
                      type="button"
                      onClick={() => onPreview(file)}
                      className="flex-1 min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Preview</span>
                    </button>

                    {canDownload && (
                      <button
                        type="button"
                        onClick={() => onDownload(file)}
                        className="flex-1 min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-zinc-950 dark:bg-zinc-100 dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Download</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onRequestUnlock(file)}
                    className="flex-1 min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#FF542E] hover:bg-[#E8441F] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Unlock Pass</span>
                  </button>
                )}

                {mode === 'admin' && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditFile(file)}
                      aria-label={`Edit ${file.name}`}
                      className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 text-zinc-500 hover:text-zinc-950 dark:hover:text-white border border-zinc-200 dark:border-zinc-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteFile(file)}
                      aria-label={`Delete ${file.name}`}
                      className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 text-zinc-500 hover:text-red-600 border border-zinc-200 dark:border-zinc-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
