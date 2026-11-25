export type FileCategory = 'pdf' | 'image' | 'audio' | 'video' | 'doc' | 'code';

export type AccessPermission = 'download' | 'view_only';

export type WorkspaceTab = 'vault' | 'products' | 'orders' | 'analytics' | 'settings';

export type ExperienceMode = 'member' | 'admin';

export interface ProductTier {
  id: string;
  name: string;
  priceLabel: string;
  billingCycle: string;
  description: string;
  memberCount: number;
  coverUrl?: string;
  isDefaultFree?: boolean;
}

export interface VaultFolder {
  id: string;
  name: string;
  description: string;
  coverUrl: string;
  sortOrder: number;
  createdAt: string;
}

export interface VaultFile {
  id: string;
  name: string;
  originalFilename: string;
  folderId: string;
  description: string;
  category: FileCategory;
  mimeType: string;
  sizeBytes: number;
  thumbnailUrl: string;
  accessPermission: AccessPermission;
  requiredProductIds: string[];
  downloads: number;
  views: number;
  revision: string;
  createdAt: string;
  updatedAt: string;
  storedFilename: string;
}

export interface ActivityEvent {
  id: string;
  type: 'download' | 'preview' | 'upload' | 'access_grant';
  fileId?: string;
  fileName: string;
  actorLabel: string;
  timestamp: string;
}

export interface OrderRecord {
  id: string;
  productId: string;
  productName: string;
  customerName: string;
  customerEmail: string;
  amountCents: number;
  priceLabel: string;
  status: 'paid' | 'refunded';
  source: 'checkout_link' | 'whop_store';
  createdAt: string;
}

export interface HubSettings {
  hubName: string;
  creatorHandle: string;
  tagline: string;
  pageTitle: string;
  pageSubtitle: string;
  allowPublicPreviews: boolean;
  defaultPermission: AccessPermission;
  showDownloadCounts: boolean;
  trialActivated: boolean;
  hideGetStarted: boolean;
}

export interface VaultStatePayload {
  settings: HubSettings;
  products: ProductTier[];
  folders: VaultFolder[];
  files: VaultFile[];
  orders: OrderRecord[];
  activity: ActivityEvent[];
}
