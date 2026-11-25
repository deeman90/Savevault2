import { useCallback, useEffect, useMemo, useState } from 'react';
import { LayoutGrid, List, Moon, Search, Sun } from 'lucide-react';
import { AnalyticsView } from './components/AnalyticsView';
import { FileEditorModal } from './components/FileEditorModal';
import { FileGrid } from './components/FileGrid';
import { FilePreviewModal } from './components/FilePreviewModal';
import { FolderModal } from './components/FolderModal';
import { HowToUseModal } from './components/HowToUseModal';
import { OrdersSalesView } from './components/OrdersSalesView';
import { ProductsView } from './components/ProductsView';
import { SettingsView } from './components/SettingsView';
import { ShareCheckoutModal } from './components/ShareCheckoutModal';
import { TopNav } from './components/TopNav';
import { UnlockPassModal } from './components/UnlockPassModal';
import { UploadModal } from './components/UploadModal';
import { VaultSidebar } from './components/VaultSidebar';
import type {
  ExperienceMode,
  FileCategory,
  ProductTier,
  VaultFile,
  VaultFolder,
  VaultStatePayload,
  WorkspaceTab,
} from './types';

const CATEGORY_FILTERS: Array<{ id: 'all' | FileCategory; label: string }> = [
  { id: 'all', label: 'All Types' },
  { id: 'doc', label: 'Documents' },
  { id: 'pdf', label: 'PDFs' },
  { id: 'code', label: 'Code & JSON' },
  { id: 'image', label: 'Images' },
  { id: 'audio', label: 'Audio' },
];

export default function App() {
  const [vault, setVault] = useState<VaultStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('vault');
  const [mode, setMode] = useState<ExperienceMode>('member');
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FileCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewLayout, setViewLayout] = useState<'grid' | 'table'>('grid');
  const [activeProductIds, setActiveProductIds] = useState<string[]>(['prod-free']);
  const [isDark, setIsDark] = useState(true);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [howToUseOpen, setHowToUseOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState<VaultFile | null>(null);
  const [editingFile, setEditingFile] = useState<VaultFile | null>(null);
  const [unlockTargetFile, setUnlockTargetFile] = useState<VaultFile | null>(null);
  const [shareProduct, setShareProduct] = useState<ProductTier | null>(null);
  const [folderModalState, setFolderModalState] = useState<{
    open: boolean;
    editing: VaultFolder | null;
  }>({ open: false, editing: null });
  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 3000);
  }, []);

  const fetchVault = useCallback(async () => {
    try {
      const res = await fetch('/api/vault');
      if (!res.ok) throw new Error('Failed to load vault state.');
      const data = (await res.json()) as VaultStatePayload;
      setVault(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchVault();
  }, [fetchVault]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  const handleToggleProductPass = (productId: string) => {
    if (productId === 'prod-free') return;
    setActiveProductIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId],
    );
  };

  const handleUnlockProduct = async (productId: string) => {
    const res = await fetch('/api/access/grant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId }),
    });
    if (res.ok) {
      setActiveProductIds((prev) => (prev.includes(productId) ? prev : [...prev, productId]));
      await fetchVault();
      showNotice('Pass granted. Locked deliverables are now available.');
    }
  };

  const handleDownloadFile = async (file: VaultFile) => {
    const url = `/api/files/${file.id}/download?mode=${mode}&activeProducts=${encodeURIComponent(
      activeProductIds.join(','),
    )}`;
    const link = document.createElement('a');
    link.href = url;
    link.download = file.originalFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => {
      fetchVault();
    }, 400);
  };

  const handleDeleteFile = async (file: VaultFile) => {
    const res = await fetch(`/api/files/${file.id}`, { method: 'DELETE' });
    if (res.ok) {
      await fetchVault();
      showNotice(`Removed "${file.name}" from vault.`);
    }
  };

  const handleDeleteFolder = async (folder: VaultFolder) => {
    const res = await fetch(`/api/folders/${folder.id}`, { method: 'DELETE' });
    if (res.ok) {
      if (selectedFolderId === folder.id) setSelectedFolderId('all');
      await fetchVault();
      showNotice(`Deleted folder "${folder.name}" and reassigned deliverables.`);
    }
  };

  const filteredFiles = useMemo(() => {
    if (!vault) return [];
    const q = searchQuery.trim().toLowerCase();
    return vault.files.filter((file) => {
      if (selectedFolderId !== 'all' && file.folderId !== selectedFolderId) return false;
      if (categoryFilter !== 'all' && file.category !== categoryFilter) return false;
      if (q) {
        const hay = `${file.name} ${file.description} ${file.originalFilename}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [vault, selectedFolderId, categoryFilter, searchQuery]);

  const activeFolder = useMemo(() => {
    if (!vault || selectedFolderId === 'all') return null;
    return vault.folders.find((f) => f.id === selectedFolderId) ?? null;
  }, [vault, selectedFolderId]);

  const displayHeading = vault
    ? vault.settings.pageTitle.trim() || vault.settings.hubName
    : 'Save Vault';
  const displaySubtitle = vault
    ? vault.settings.pageSubtitle.trim() || vault.settings.tagline
    : '';

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#09090B] dark:bg-[#0B0C0E] dark:text-[#F4F4F5]">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenUpload={() => {
          setMode('admin');
          setUploadOpen(true);
        }}
      />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 pt-5 pb-24 sm:py-8 md:pb-10">
        {loading ? (
          <div className="space-y-6 animate-pulse">
            <div className="h-20 bg-zinc-200 dark:bg-zinc-800 rounded-xl" />
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
              <div className="h-80 bg-zinc-200 dark:bg-zinc-800 rounded-xl" />
              <div className="lg:col-span-3 grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="h-72 bg-zinc-200 dark:bg-zinc-800 rounded-xl" />
                <div className="h-72 bg-zinc-200 dark:bg-zinc-800 rounded-xl" />
                <div className="h-72 bg-zinc-200 dark:bg-zinc-800 rounded-xl" />
              </div>
            </div>
          </div>
        ) : error || !vault ? (
          <div className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-8 text-center">
            <h1 className="font-display text-lg font-semibold">Unable to Load Save Vault</h1>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{error}</p>
            <button
              type="button"
              onClick={fetchVault}
              className="mt-4 px-4 py-2.5 min-h-[44px] sm:min-h-0 sm:py-2 text-xs font-medium text-white bg-[#FF542E] rounded-lg cursor-pointer"
            >
              Retry Connection
            </button>
          </div>
        ) : (
          <>
            <div className="mb-6 pb-6 border-b border-zinc-200 dark:border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="font-mono">{vault.settings.creatorHandle}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {vault.files.length} deliverables
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{vault.folders.length} folders</span>
                </div>
                <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 text-balance">
                  {displayHeading}
                </h1>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl">
                  {displaySubtitle}
                </p>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                <div
                  role="group"
                  aria-label="Experience mode"
                  className="inline-flex items-center p-1 bg-zinc-200/70 dark:bg-zinc-800 rounded-lg"
                >
                  <button
                    type="button"
                    onClick={() => setMode('member')}
                    className={`px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      mode === 'member'
                        ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
                    }`}
                  >
                    Member View
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('admin')}
                    className={`px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      mode === 'admin'
                        ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
                    }`}
                  >
                    Creator Admin
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsDark((prev) => !prev)}
                  aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
                  className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 flex items-center justify-center text-zinc-600 dark:text-zinc-300 bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                >
                  {isDark ? (
                    <Sun className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Moon className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {notice && (
              <div
                role="status"
                className="mb-5 px-4 py-2.5 text-xs font-medium text-zinc-900 dark:text-zinc-100 bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-lg"
              >
                {notice}
              </div>
            )}

            {activeTab === 'vault' && (
              <div className="flex flex-col lg:flex-row gap-6 items-start">
                <VaultSidebar
                  folders={vault.folders}
                  files={vault.files}
                  selectedFolderId={selectedFolderId}
                  onSelectFolder={setSelectedFolderId}
                  mode={mode}
                  products={vault.products}
                  activeProductIds={activeProductIds}
                  onToggleProductPass={handleToggleProductPass}
                  onNewFolder={() => setFolderModalState({ open: true, editing: null })}
                  onEditFolder={(folder) =>
                    setFolderModalState({ open: true, editing: folder })
                  }
                  onDeleteFolder={handleDeleteFolder}
                />

                <div className="flex-1 min-w-0 w-full space-y-5">
                  {activeFolder && (
                    <div className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
                          {activeFolder.name}
                        </h2>
                        {activeFolder.description && (
                          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                            {activeFolder.description}
                          </p>
                        )}
                      </div>
                      <span className="font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                        {filteredFiles.length} showing
                      </span>
                    </div>
                  )}

                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                    <div className="flex items-center gap-1 p-1 bg-zinc-200/70 dark:bg-zinc-800/80 rounded-lg overflow-x-auto no-scrollbar">
                      {CATEGORY_FILTERS.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setCategoryFilter(cat.id)}
                          className={`px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            categoryFilter === cat.id
                              ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 shadow-xs'
                              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="relative flex-1 sm:w-64">
                        <Search
                          className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search deliverables..."
                          className="w-full pl-9 pr-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-base sm:text-sm bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF542E]"
                        />
                      </div>

                      <div
                        role="group"
                        aria-label="Layout view"
                        className="inline-flex items-center p-1 bg-zinc-200/70 dark:bg-zinc-800/80 rounded-lg shrink-0"
                      >
                        <button
                          type="button"
                          onClick={() => setViewLayout('grid')}
                          aria-label="Grid layout"
                          className={`min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-1.5 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                            viewLayout === 'grid'
                              ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 shadow-xs'
                              : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                          }`}
                        >
                          <LayoutGrid className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewLayout('table')}
                          aria-label="Table layout"
                          className={`min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-1.5 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                            viewLayout === 'table'
                              ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 shadow-xs'
                              : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                          }`}
                        >
                          <List className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <FileGrid
                    files={filteredFiles}
                    folders={vault.folders}
                    products={vault.products}
                    viewLayout={viewLayout}
                    mode={mode}
                    activeProductIds={activeProductIds}
                    showDownloadCounts={vault.settings.showDownloadCounts}
                    onPreview={(f) => setPreviewFile(f)}
                    onDownload={handleDownloadFile}
                    onRequestUnlock={(f) => setUnlockTargetFile(f)}
                    onEditFile={(f) => setEditingFile(f)}
                    onDeleteFile={handleDeleteFile}
                    onOpenUpload={() => setUploadOpen(true)}
                  />
                </div>
              </div>
            )}

            {activeTab === 'products' && (
              <ProductsView
                settings={vault.settings}
                products={vault.products}
                files={vault.files}
                mode={mode}
                activeProductIds={activeProductIds}
                onToggleProductPass={handleToggleProductPass}
                onUnlockProduct={handleUnlockProduct}
                onShareProduct={(product) => setShareProduct(product)}
                onNavigateTab={setActiveTab}
                onOpenHowToUse={() => setHowToUseOpen(true)}
                onRefresh={fetchVault}
              />
            )}

            {activeTab === 'orders' && (
              <OrdersSalesView
                orders={vault.orders}
                onBack={() => setActiveTab('products')}
                onGoToProducts={() => setActiveTab('products')}
              />
            )}

            {activeTab === 'analytics' && (
              <AnalyticsView
                files={vault.files}
                folders={vault.folders}
                products={vault.products}
                activity={vault.activity}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                settings={vault.settings}
                isDark={isDark}
                onToggleTheme={() => setIsDark((prev) => !prev)}
                onNavigateTab={setActiveTab}
                onOpenHowToUse={() => setHowToUseOpen(true)}
                onSaved={async () => {
                  await fetchVault();
                  showNotice('Page settings updated.');
                }}
              />
            )}
          </>
        )}
      </main>

      {vault && (
        <>
          <UploadModal
            isOpen={uploadOpen}
            folders={vault.folders}
            products={vault.products}
            defaultFolderId={selectedFolderId}
            defaultPermission={vault.settings.defaultPermission}
            onClose={() => setUploadOpen(false)}
            onUploaded={async (msg, createdFolderId) => {
              await fetchVault();
              if (createdFolderId) {
                setSelectedFolderId(createdFolderId);
              }
              showNotice(msg || 'Deliverable uploaded and published to vault.');
            }}
          />

          <FilePreviewModal
            file={previewFile}
            mode={mode}
            activeProductIds={activeProductIds}
            onClose={() => setPreviewFile(null)}
            onDownload={handleDownloadFile}
          />

          <FileEditorModal
            file={editingFile}
            folders={vault.folders}
            products={vault.products}
            onClose={() => setEditingFile(null)}
            onSaved={async () => {
              await fetchVault();
              showNotice('Deliverable settings saved.');
            }}
          />

          <FolderModal
            isOpen={folderModalState.open}
            editingFolder={folderModalState.editing}
            onClose={() => setFolderModalState({ open: false, editing: null })}
            onSaved={async () => {
              await fetchVault();
              showNotice('Vault folders updated.');
            }}
          />

          <UnlockPassModal
            file={unlockTargetFile}
            products={vault.products}
            onClose={() => setUnlockTargetFile(null)}
            onUnlockProduct={handleUnlockProduct}
          />

          <ShareCheckoutModal
            product={shareProduct}
            onClose={() => setShareProduct(null)}
            onOrderCreated={async (productId) => {
              setActiveProductIds((prev) =>
                prev.includes(productId) ? prev : [...prev, productId],
              );
              await fetchVault();
              showNotice('Checkout order recorded in Orders & Sales.');
            }}
          />

          <HowToUseModal isOpen={howToUseOpen} onClose={() => setHowToUseOpen(false)} />
        </>
      )}
    </div>
  );
}
