import type { FileCategory } from '../types';

export const COVER_OPTIONS = [
  {
    label: 'Notion & Finance Desk',
    url: '/src/assets/images/cover_notion_system_1795509775945.jpg',
  },
  {
    label: 'Editorial Design Grid',
    url: '/src/assets/images/cover_design_kit_1795509774856.jpg',
  },
  {
    label: 'Hardcover Playbook',
    url: '/src/assets/images/cover_trading_playbook_1795509774780.jpg',
  },
  {
    label: 'Analog Audio Studio',
    url: '/src/assets/images/cover_sound_pack_1795509775074.jpg',
  },
];

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(iso);
}

export function getCategoryLabel(category: FileCategory): string {
  switch (category) {
    case 'pdf':
      return 'PDF';
    case 'image':
      return 'Image';
    case 'audio':
      return 'Audio';
    case 'video':
      return 'Video';
    case 'code':
      return 'Code / JSON';
    case 'doc':
    default:
      return 'Document';
  }
}
