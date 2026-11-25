import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const hubSettings = pgTable('hub_settings', {
  id: integer('id').primaryKey().default(1),
  hubName: text('hub_name').notNull(),
  creatorHandle: text('creator_handle').notNull(),
  tagline: text('tagline').notNull(),
  pageTitle: text('page_title').notNull().default(''),
  pageSubtitle: text('page_subtitle').notNull().default(''),
  allowPublicPreviews: boolean('allow_public_previews').notNull().default(true),
  defaultPermission: text('default_permission').notNull().default('download'),
  showDownloadCounts: boolean('show_download_counts').notNull().default(true),
  trialActivated: boolean('trial_activated').notNull().default(false),
  hideGetStarted: boolean('hide_get_started').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const products = pgTable('products', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  priceLabel: text('price_label').notNull(),
  billingCycle: text('billing_cycle').notNull(),
  description: text('description').notNull(),
  memberCount: integer('member_count').notNull().default(0),
  coverUrl: text('cover_url'),
  isDefaultFree: boolean('is_default_free').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const folders = pgTable('folders', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  coverUrl: text('cover_url').notNull(),
  sortOrder: integer('sort_order').notNull().default(1),
  createdAt: text('created_at').notNull(),
});

export const vaultFiles = pgTable('vault_files', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  originalFilename: text('original_filename').notNull(),
  folderId: text('folder_id')
    .notNull()
    .references(() => folders.id, { onDelete: 'restrict' }),
  description: text('description').notNull().default(''),
  category: text('category').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  thumbnailUrl: text('thumbnail_url').notNull(),
  accessPermission: text('access_permission').notNull().default('download'),
  requiredProductIds: jsonb('required_product_ids').$type<string[]>().notNull().default([]),
  downloads: integer('downloads').notNull().default(0),
  views: integer('views').notNull().default(0),
  revision: text('revision').notNull().default('1.0'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  storedFilename: text('stored_filename').notNull(),
});

export const fileBlobs = pgTable('file_blobs', {
  storedFilename: text('stored_filename').primaryKey(),
  mimeType: text('mime_type').notNull(),
  dataBase64: text('data_base64').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const orders = pgTable('orders', {
  id: text('id').primaryKey(),
  productId: text('product_id').notNull(),
  productName: text('product_name').notNull(),
  customerName: text('customer_name').notNull(),
  customerEmail: text('customer_email').notNull(),
  amountCents: integer('amount_cents').notNull(),
  priceLabel: text('price_label').notNull(),
  status: text('status').notNull().default('paid'),
  source: text('source').notNull().default('whop_store'),
  createdAt: text('created_at').notNull(),
});

export const activityEvents = pgTable('activity_events', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  fileId: text('file_id'),
  fileName: text('file_name').notNull(),
  actorLabel: text('actor_label').notNull(),
  timestamp: text('timestamp').notNull(),
});

export const foldersRelations = relations(folders, ({ many }) => ({
  files: many(vaultFiles),
}));

export const vaultFilesRelations = relations(vaultFiles, ({ one }) => ({
  folder: one(folders, {
    fields: [vaultFiles.folderId],
    references: [folders.id],
  }),
}));
