import type { ActivityEvent, ProductTier, VaultFile, VaultFolder } from '../types';
import { formatBytes, formatRelativeTime, getCategoryLabel } from '../utils/format';

interface AnalyticsViewProps {
  files: VaultFile[];
  folders: VaultFolder[];
  products: ProductTier[];
  activity: ActivityEvent[];
}

function getEventLabel(type: ActivityEvent['type']): string {
  switch (type) {
    case 'download':
      return 'Downloaded';
    case 'preview':
      return 'Previewed';
    case 'upload':
      return 'Uploaded';
    case 'access_grant':
      return 'Pass Unlocked';
  }
}

function getEventTone(type: ActivityEvent['type']): string {
  switch (type) {
    case 'download':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'preview':
      return 'text-zinc-700 dark:text-zinc-300';
    case 'upload':
      return 'text-[#FF542E]';
    case 'access_grant':
      return 'text-amber-700 dark:text-amber-400';
  }
}

export function AnalyticsView({
  files,
  folders,
  products,
  activity,
}: AnalyticsViewProps) {
  const totalDownloads = files.reduce((sum, f) => sum + f.downloads, 0);
  const totalViews = files.reduce((sum, f) => sum + f.views, 0);
  const totalStorage = files.reduce((sum, f) => sum + f.sizeBytes, 0);
  const totalMembers = products.reduce((sum, p) => sum + p.memberCount, 0);

  const rankedFiles = [...files].sort(
    (a, b) => b.downloads + b.views - (a.downloads + a.views),
  );

  return (
    <section className="space-y-6">
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 text-balance">
          Vault Delivery Analytics
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Live counts tracked from member previews, single-click downloads, and pass unlocks.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Total Downloads</div>
          <div className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
            {totalDownloads.toLocaleString()}
          </div>
        </div>
        <div className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Inline Previews</div>
          <div className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
            {totalViews.toLocaleString()}
          </div>
        </div>
        <div className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Vault Storage</div>
          <div className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
            {formatBytes(totalStorage)}
          </div>
        </div>
        <div className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Active Member Passes</div>
          <div className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
            {totalMembers.toLocaleString()}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
            <h2 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Deliverable Performance
            </h2>
          </div>

          <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {rankedFiles.map((file) => {
              const folderName =
                folders.find((f) => f.id === file.folderId)?.name ?? 'Vault';
              return (
                <div key={file.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-zinc-950 dark:text-zinc-100 truncate">
                        {file.name}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {folderName} · {getCategoryLabel(file.category)}
                      </div>
                    </div>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0">
                      {file.accessPermission === 'view_only' ? 'Preview only' : 'Downloadable'}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                    <span>{file.views.toLocaleString()} previews</span>
                    <span className="font-medium text-zinc-950 dark:text-zinc-100">
                      {file.downloads.toLocaleString()} downloads
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  <th className="py-2.5 px-4">Deliverable</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4 text-right">Previews</th>
                  <th className="py-2.5 px-4 text-right">Downloads</th>
                  <th className="py-2.5 px-4 text-right">Permission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-sm">
                {rankedFiles.map((file) => {
                  const folderName =
                    folders.find((f) => f.id === file.folderId)?.name ?? 'Vault';
                  return (
                    <tr key={file.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-zinc-950 dark:text-zinc-100">
                          {file.name}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">
                          {folderName}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                        {getCategoryLabel(file.category)}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-zinc-700 dark:text-zinc-300 text-right">
                        {file.views.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-zinc-950 dark:text-zinc-100 font-medium text-right">
                        {file.downloads.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-zinc-600 dark:text-zinc-400 text-right whitespace-nowrap">
                        {file.accessPermission === 'view_only'
                          ? 'Preview only'
                          : 'Downloadable'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
            <h2 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Recent Activity
            </h2>
          </div>
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {activity.slice(0, 12).map((evt) => (
              <li key={evt.id} className="px-4 sm:px-5 py-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className={`font-medium ${getEventTone(evt.type)}`}>
                    {getEventLabel(evt.type)}
                  </span>
                  <span className="font-mono tabular-nums text-zinc-400">
                    {formatRelativeTime(evt.timestamp)}
                  </span>
                </div>
                <div className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {evt.fileName}
                </div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">
                  {evt.actorLabel}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
