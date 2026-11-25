import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { FolderUp, UploadCloud, X } from 'lucide-react';
import type { AccessPermission, ProductTier, VaultFolder } from '../types';
import { COVER_OPTIONS, formatBytes } from '../utils/format';

interface UploadModalProps {
  isOpen: boolean;
  folders: VaultFolder[];
  products: ProductTier[];
  defaultFolderId: string;
  defaultPermission: AccessPermission;
  onClose: () => void;
  onUploaded: (message?: string, createdFolderId?: string) => Promise<void>;
}

async function collectFilesFromDataTransfer(items: DataTransferItemList): Promise<{
  files: File[];
  detectedFolderName: string | null;
}> {
  const collected: File[] = [];
  let detectedFolderName: string | null = null;

  const readEntry = async (entry: FileSystemEntry): Promise<void> => {
    if (entry.isFile) {
      const fileEntry = entry as FileSystemFileEntry;
      await new Promise<void>((resolve) => {
        fileEntry.file(
          (f) => {
            if (f.name !== '.DS_Store' && f.name !== 'Thumbs.db') {
              collected.push(f);
            }
            resolve();
          },
          () => resolve(),
        );
      });
    } else if (entry.isDirectory) {
      if (!detectedFolderName) detectedFolderName = entry.name;
      const dirEntry = entry as FileSystemDirectoryEntry;
      const reader = dirEntry.createReader();
      await new Promise<void>((resolve) => {
        const readBatch = () => {
          reader.readEntries(
            async (entries) => {
              if (entries.length === 0) {
                resolve();
                return;
              }
              for (const child of entries) {
                await readEntry(child);
              }
              readBatch();
            },
            () => resolve(),
          );
        };
        readBatch();
      });
    }
  };

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const entry = item.webkitGetAsEntry?.();
    if (entry) {
      await readEntry(entry);
    } else {
      const f = item.getAsFile();
      if (f) collected.push(f);
    }
  }

  return { files: collected, detectedFolderName };
}

export function UploadModal({
  isOpen,
  folders,
  products,
  defaultFolderId,
  defaultPermission,
  onClose,
  onUploaded,
}: UploadModalProps) {
  const [uploadTab, setUploadTab] = useState<'file' | 'folder'>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [folderFiles, setFolderFiles] = useState<File[]>([]);
  const [newFolderName, setNewFolderName] = useState('');
  const [createNewFolder, setCreateNewFolder] = useState(true);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [folderId, setFolderId] = useState(
    defaultFolderId !== 'all' ? defaultFolderId : folders[0]?.id ?? '',
  );
  const [accessPermission, setAccessPermission] = useState<AccessPermission>(defaultPermission);
  const [requiredProductIds, setRequiredProductIds] = useState<string[]>([]);
  const [thumbnailUrl, setThumbnailUrl] = useState(COVER_OPTIONS[0].url);
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const folderInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (folderInputRef.current) {
      folderInputRef.current.setAttribute('webkitdirectory', '');
      folderInputRef.current.setAttribute('directory', '');
    }
  }, [uploadTab, isOpen]);

  useEffect(() => {
    if (defaultFolderId !== 'all') {
      setFolderId(defaultFolderId);
    } else if (folders[0]?.id) {
      setFolderId(folders[0].id);
    }
  }, [defaultFolderId, folders]);

  if (!isOpen) return null;

  const totalFolderBytes = folderFiles.reduce((sum, f) => sum + f.size, 0);

  const handleFilePick = (file: File) => {
    setSelectedFile(file);
    setError(null);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '));
    }
  };

  const handleFolderFileList = (fileList: FileList | File[], explicitFolderName?: string | null) => {
    const valid = Array.from(fileList).filter(
      (f) => f.name !== '.DS_Store' && f.name !== 'Thumbs.db',
    );
    setFolderFiles(valid);
    setError(valid.length === 0 ? 'No uploadable files found inside the selected folder.' : null);

    let inferredName = explicitFolderName || '';
    if (!inferredName && valid[0]) {
      const rel = (valid[0] as File & { webkitRelativePath?: string }).webkitRelativePath;
      if (rel && rel.includes('/')) {
        inferredName = rel.split('/')[0];
      }
    }
    if (inferredName) {
      setNewFolderName(inferredName);
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);

    if (uploadTab === 'folder') {
      const { files, detectedFolderName } = await collectFilesFromDataTransfer(e.dataTransfer.items);
      handleFolderFileList(files, detectedFolderName);
      return;
    }

    const items = e.dataTransfer.items;
    const firstEntry = items?.[0]?.webkitGetAsEntry?.();
    if (firstEntry?.isDirectory) {
      setUploadTab('folder');
      const { files, detectedFolderName } = await collectFilesFromDataTransfer(items);
      handleFolderFileList(files, detectedFolderName);
      return;
    }

    const dropped = e.dataTransfer.files?.[0];
    if (dropped) handleFilePick(dropped);
  };

  const toggleProduct = (id: string) => {
    setRequiredProductIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const resetForm = () => {
    setSelectedFile(null);
    setFolderFiles([]);
    setNewFolderName('');
    setTitle('');
    setDescription('');
    setRequiredProductIds([]);
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (uploadTab === 'folder') {
      if (folderFiles.length === 0) {
        setError('Please select a local folder containing at least one file.');
        return;
      }
      if (createNewFolder && !newFolderName.trim()) {
        setError('Please enter a name for the new vault folder.');
        return;
      }

      setSubmitting(true);
      setError(null);
      try {
        const formData = new FormData();
        folderFiles.slice(0, 100).forEach((file) => {
          formData.append('files', file, file.name);
        });
        formData.append('createNewFolder', String(createNewFolder));
        formData.append('newFolderName', newFolderName.trim());
        formData.append('folderId', folderId || folders[0]?.id || '');
        formData.append('description', description.trim());
        formData.append('accessPermission', accessPermission);
        formData.append('requiredProductIds', JSON.stringify(requiredProductIds));
        formData.append('thumbnailUrl', thumbnailUrl);

        const res = await fetch('/api/upload-folder', {
          method: 'POST',
          body: formData,
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || 'Folder upload failed.');
        }

        const payload = (await res.json()) as {
          folder?: VaultFolder;
          count: number;
        };

        resetForm();
        await onUploaded(
          `Uploaded ${payload.count} files into "${payload.folder?.name ?? 'Vault'}".`,
          payload.folder?.id,
        );
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to upload folder.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!selectedFile) {
      setError('Please attach a file to upload.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('name', title.trim() || selectedFile.name);
      formData.append('description', description.trim());
      formData.append('folderId', folderId || folders[0]?.id || '');
      formData.append('accessPermission', accessPermission);
      formData.append('requiredProductIds', JSON.stringify(requiredProductIds));
      formData.append('thumbnailUrl', thumbnailUrl);

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Upload failed.');
      }

      const uploadedName = selectedFile.name;
      resetForm();
      await onUploaded(`Uploaded "${uploadedName}" to vault.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload file.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-zinc-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
    >
      <div className="w-full sm:max-w-xl max-h-[92dvh] sm:max-h-[90vh] bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-t-2xl sm:rounded-xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
          <h2
            id="upload-modal-title"
            className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50"
          >
            Upload to Save Vault
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload dialog"
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-1.5 flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 overflow-y-auto space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setUploadTab('file');
                setError(null);
              }}
              className={`py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                uploadTab === 'file'
                  ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Single File
            </button>
            <button
              type="button"
              onClick={() => {
                setUploadTab('folder');
                setError(null);
              }}
              className={`py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                uploadTab === 'folder'
                  ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Local Folder
            </button>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border border-dashed rounded-xl p-4 sm:p-6 text-center transition-colors ${
              isDragging
                ? 'border-[#FF542E] bg-[#FF542E]/5'
                : 'border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50'
            }`}
          >
            {uploadTab === 'folder' ? (
              <>
                <FolderUp className="w-7 h-7 mx-auto text-[#FF542E]" aria-hidden="true" />
                {folderFiles.length > 0 ? (
                  <div className="mt-2">
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {newFolderName || 'Selected Folder'}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {folderFiles.length} files · {formatBytes(totalFolderBytes)}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                    Drag and drop a folder from your computer or select one below (up to 100 files)
                  </p>
                )}
                <label className="mt-3 inline-flex items-center justify-center px-3.5 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 rounded-lg cursor-pointer transition-colors">
                  <span>{folderFiles.length > 0 ? 'Choose Another Folder' : 'Select Folder'}</span>
                  <input
                    ref={folderInputRef}
                    type="file"
                    multiple
                    className="sr-only"
                    onChange={(e) => {
                      if (e.target.files) handleFolderFileList(e.target.files);
                    }}
                  />
                </label>
              </>
            ) : (
              <>
                <UploadCloud className="w-7 h-7 mx-auto text-zinc-400" aria-hidden="true" />

                {selectedFile ? (
                  <div className="mt-2">
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 break-all">
                      {selectedFile.name}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {formatBytes(selectedFile.size)}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                    Drag and drop a PDF, image, CSV, audio, video, or folder here (up to 150 MB)
                  </p>
                )}
                <label className="mt-3 inline-flex items-center justify-center px-3.5 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 rounded-lg cursor-pointer transition-colors">
                  <span>{selectedFile ? 'Choose Another File' : 'Select File'}</span>
                  <input
                    type="file"
                    className="sr-only"
                    onChange={(e) => {
                      const picked = e.target.files?.[0];
                      if (picked) handleFilePick(picked);
                    }}
                  />
                </label>
              </>
            )}
          </div>

          {uploadTab === 'folder' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setCreateNewFolder(true)}
                  className={`py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    createNewFolder
                      ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Create New Vault Folder
                </button>
                <button
                  type="button"
                  onClick={() => setCreateNewFolder(false)}
                  className={`py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    !createNewFolder
                      ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Add to Existing Folder
                </button>
              </div>

              {createNewFolder ? (
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    New Vault Folder Name
                  </label>
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="e.g., 05. Brand Templates"
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF542E]"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Destination Folder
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
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Display Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Q4 Creator Playbook"
                  className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF542E]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Destination Folder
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
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Member Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                uploadTab === 'folder'
                  ? 'Optional description applied to all uploaded deliverables...'
                  : 'Explain what members get inside this file...'
              }
              className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF542E]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Download Permission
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
                  Downloadable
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
            <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Whop Product Access (leave unchecked for Free Starter access)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {products
                .filter((p) => !p.isDefaultFree)
                .map((product) => {
                  const checked = requiredProductIds.includes(product.id);
                  return (
                    <label
                      key={product.id}
                      className={`flex items-center gap-2.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'border-[#FF542E] bg-[#FF542E]/5 text-zinc-950 dark:text-zinc-50'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleProduct(product.id)}
                        className="w-4 h-4 accent-[#FF542E]"
                      />
                      <span className="truncate font-medium">{product.name}</span>
                      <span className="ml-auto font-mono tabular-nums opacity-70">
                        {product.priceLabel}
                      </span>
                    </label>
                  );
                })}
            </div>
          </div>

          {error && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>
          )}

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
              disabled={submitting}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-white bg-[#FF542E] hover:bg-[#E8441F] disabled:opacity-60 rounded-lg cursor-pointer transition-colors"
            >
              {submitting
                ? uploadTab === 'folder'
                  ? 'Uploading Folder...'
                  : 'Uploading...'
                : uploadTab === 'folder'
                  ? `Publish Folder (${folderFiles.length})`
                  : 'Publish to Vault'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
