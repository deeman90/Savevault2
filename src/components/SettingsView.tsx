import { useEffect, useState, type FormEvent } from 'react';
import type { AccessPermission, HubSettings, WorkspaceTab } from '../types';

interface SettingsViewProps {
  settings: HubSettings;
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
  onOpenHowToUse: () => void;
  onSaved: () => Promise<void>;
}

export function SettingsView({
  settings,
  isDark,
  onToggleTheme,
  onNavigateTab,
  onOpenHowToUse,
  onSaved,
}: SettingsViewProps) {
  const [pageTitle, setPageTitle] = useState(settings.pageTitle);
  const [pageSubtitle, setPageSubtitle] = useState(settings.pageSubtitle);
  const [hubName, setHubName] = useState(settings.hubName);
  const [creatorHandle, setCreatorHandle] = useState(settings.creatorHandle);
  const [defaultPermission, setDefaultPermission] = useState<AccessPermission>(
    settings.defaultPermission,
  );
  const [showDownloadCounts, setShowDownloadCounts] = useState(settings.showDownloadCounts);
  const [allowPublicPreviews, setAllowPublicPreviews] = useState(
    settings.allowPublicPreviews,
  );
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    setPageTitle(settings.pageTitle);
    setPageSubtitle(settings.pageSubtitle);
    setHubName(settings.hubName);
    setCreatorHandle(settings.creatorHandle);
    setDefaultPermission(settings.defaultPermission);
    setShowDownloadCounts(settings.showDownloadCounts);
    setAllowPublicPreviews(settings.allowPublicPreviews);
  }, [settings]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedBanner(false);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pageTitle,
          pageSubtitle,
          hubName,
          creatorHandle,
          defaultPermission,
          showDownloadCounts,
          allowPublicPreviews,
        }),
      });
      if (res.ok) {
        await onSaved();
        setSavedBanner(true);
        setTimeout(() => setSavedBanner(false), 2500);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-2 sm:pb-3">
        <div className="flex items-center gap-5 sm:gap-6 text-sm overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => onNavigateTab('products')}
            className="py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 flex items-center font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200 cursor-pointer whitespace-nowrap shrink-0"
          >
            Products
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
            className="relative py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 flex items-center font-medium text-zinc-950 dark:text-zinc-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            Settings
            <span className="absolute inset-x-0 -bottom-[9px] sm:-bottom-[13px] h-0.5 bg-zinc-950 dark:bg-zinc-50" />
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

      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 text-balance">
          Page Settings
        </h1>
        <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400">
          Customize your store page title and subtitle
        </p>
      </div>

      <form onSubmit={handleSubmit} className="max-w-3xl space-y-6">
        <div className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Store Page Customization
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Customize the title and subtitle that appear on your public store page. Leave empty
              to use default values.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5">
              Page Title
            </label>
            <input
              type="text"
              value={pageTitle}
              onChange={(e) => setPageTitle(e.target.value)}
              placeholder="e.g., Save Vault: Sell Any File"
              className="w-full px-3.5 py-2.5 min-h-[44px] sm:min-h-0 text-base sm:text-sm bg-white dark:bg-[#111215] border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
            <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              This will be displayed as the main heading on your store page. If left empty, your
              company name will be used.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5">
              Page Subtitle
            </label>
            <input
              type="text"
              value={pageSubtitle}
              onChange={(e) => setPageSubtitle(e.target.value)}
              placeholder="e.g., Discover digital products crafted just for you"
              className="w-full px-3.5 py-2.5 min-h-[44px] sm:min-h-0 text-base sm:text-sm bg-white dark:bg-[#111215] border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
            <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              This will be displayed as a subtitle below the title. If left empty, a default
              message will be shown.
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Company &amp; Vault Defaults
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Fallback company name, creator handle, and default permissions for new uploads.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Company / Hub Name
              </label>
              <input
                type="text"
                required
                value={hubName}
                onChange={(e) => setHubName(e.target.value)}
                className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm bg-white dark:bg-[#111215] border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Creator Handle
              </label>
              <input
                type="text"
                required
                value={creatorHandle}
                onChange={(e) => setCreatorHandle(e.target.value)}
                className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-base sm:text-sm font-mono bg-white dark:bg-[#111215] border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-4">
            <div>
              <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                Default Permission for New Uploads
              </span>
              <div className="grid sm:inline-grid grid-cols-2 gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setDefaultPermission('download')}
                  className={`px-3.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    defaultPermission === 'download'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Downloadable
                </button>
                <button
                  type="button"
                  onClick={() => setDefaultPermission('view_only')}
                  className={`px-3.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    defaultPermission === 'view_only'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Preview Only
                </button>
              </div>
            </div>

            <label className="flex items-center justify-between gap-4 py-2 sm:py-1 min-h-[48px] sm:min-h-0 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  Display download counters to members
                </div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">
                  Shows verified download counts on deliverable cards and table rows.
                </div>
              </div>
              <input
                type="checkbox"
                checked={showDownloadCounts}
                onChange={(e) => setShowDownloadCounts(e.target.checked)}
                className="w-5 h-5 sm:w-4 sm:h-4 shrink-0 accent-[#2563EB]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-2 sm:py-1 min-h-[48px] sm:min-h-0 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  Allow inline previews for unlocked files
                </div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">
                  Members can inspect PDFs, CSV tables, and audio stems directly in-app.
                </div>
              </div>
              <input
                type="checkbox"
                checked={allowPublicPreviews}
                onChange={(e) => setAllowPublicPreviews(e.target.checked)}
                className="w-5 h-5 sm:w-4 sm:h-4 shrink-0 accent-[#2563EB]"
              />
            </label>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 py-1">
              <div>
                <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  Workspace Appearance
                </div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">
                  Switch between dark studio mode and light mode.
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleTheme}
                className="self-start sm:self-center px-3.5 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg cursor-pointer transition-colors whitespace-nowrap"
              >
                {isDark ? 'Switch to Light' : 'Switch to Dark'}
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
            {savedBanner ? (
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 text-center sm:text-left">
                Page settings saved.
              </span>
            ) : (
              <span />
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg cursor-pointer transition-colors"
            >
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
