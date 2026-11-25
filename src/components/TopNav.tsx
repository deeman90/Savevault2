import { BarChart3, FolderKanban, Package, Receipt, Settings, Upload } from 'lucide-react';
import type { WorkspaceTab } from '../types';

interface TopNavProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenUpload: () => void;
}

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  mobileLabel: string;
  Icon: typeof FolderKanban;
}> = [
  { id: 'vault', label: 'Vault', mobileLabel: 'Vault', Icon: FolderKanban },
  { id: 'products', label: 'Products', mobileLabel: 'Products', Icon: Package },
  { id: 'orders', label: 'Orders & Sales', mobileLabel: 'Orders', Icon: Receipt },
  { id: 'analytics', label: 'Analytics', mobileLabel: 'Stats', Icon: BarChart3 },
  { id: 'settings', label: 'Settings', mobileLabel: 'Settings', Icon: Settings },
];

export function TopNav({ activeTab, onSelectTab, onOpenUpload }: TopNavProps) {
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-[#111215]/95 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-4 md:gap-8">
          <a
            href="#vault"
            onClick={(e) => {
              e.preventDefault();
              onSelectTab('vault');
            }}
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF542E] rounded-lg"
          >
            <img
              src="/assets/aistudio/save-vault-logo.png"
              alt="Save Vault logo"
              className="h-9 sm:h-10 w-auto object-contain shrink-0"
            />
            <span className="font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Save Vault
            </span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 lg:gap-7"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF542E] rounded ${
                    isActive
                      ? 'text-zinc-950 dark:text-zinc-50'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[13px] h-0.5 bg-[#FF542E]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-2 min-h-[40px] md:min-h-0 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#FF542E] hover:bg-[#E8441F] active:translate-y-px rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#FF542E]"
            >
              <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Upload</span>
              <span className="hidden sm:inline">File</span>
            </button>
          </div>
        </div>
      </header>

      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#111215]/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-14">
          {NAV_ITEMS.map(({ id, mobileLabel, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF542E] ${
                  isActive
                    ? 'text-[#FF542E]'
                    : 'text-zinc-500 dark:text-zinc-400 active:text-zinc-900 dark:active:text-zinc-200'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-full px-1 leading-tight">{mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
