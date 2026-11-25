import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import { Pool } from 'pg';
import * as schema from './schema.ts';
import type { VaultStatePayload } from '../types.ts';

export type NeonDb = NodePgDatabase<typeof schema>;

declare global {
  var _neonPgPool: Pool | undefined;
  var _neonDrizzleDb: NeonDb | undefined;
  var _neonPoolUrl: string | undefined;
  var _neonInitPromise: Promise<void> | undefined;
}

export function getDatabaseUrl(): string {
  return (
    process.env.DATABASE_URL ||
    process.env.NEON_DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.NEON_URL ||
    process.env.NEON_DB_URL ||
    ''
  ).trim();
}

export function isNeonConfigured(): boolean {
  return getDatabaseUrl().length > 0;
}

function getPoolSslConfig(url: string): boolean | { rejectUnauthorized: boolean } {
  try {
    const sslMode = new URL(url).searchParams.get('sslmode');
    if (sslMode === 'disable') {
      return false;
    }
    if (sslMode === 'verify-full') {
      return { rejectUnauthorized: true };
    }
  } catch {
    if (url.includes('sslmode=disable')) {
      return false;
    }
  }
  return { rejectUnauthorized: false };
}

function normalizeConnectionString(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const sslMode = parsed.searchParams.get('sslmode');
    if (sslMode === 'prefer' || sslMode === 'require' || sslMode === 'verify-ca') {
      parsed.searchParams.delete('sslmode');
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export function getNeonPool(): Pool {
  const url = getDatabaseUrl();
  if (!url) {
    throw new Error('DATABASE_URL is not configured.');
  }

  if (!global._neonPgPool || global._neonPoolUrl !== url) {
    if (global._neonPgPool) {
      global._neonPgPool.end().catch(() => {});
    }
    global._neonPoolUrl = url;
    global._neonInitPromise = undefined;
    global._neonPgPool = new Pool({
      connectionString: normalizeConnectionString(url),
      ssl: getPoolSslConfig(url),
      max: 10,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
    });
    global._neonPgPool.on('error', (err) => {
      console.error('Unexpected error on idle Neon PostgreSQL client:', err);
    });
    global._neonDrizzleDb = drizzle(global._neonPgPool, { schema });
  }

  return global._neonPgPool;
}

export function getNeonDb(): NeonDb {
  getNeonPool();
  if (!global._neonDrizzleDb) {
    global._neonDrizzleDb = drizzle(getNeonPool(), { schema });
  }
  return global._neonDrizzleDb;
}

const CREATE_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS hub_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  hub_name TEXT NOT NULL,
  creator_handle TEXT NOT NULL,
  tagline TEXT NOT NULL,
  page_title TEXT NOT NULL DEFAULT '',
  page_subtitle TEXT NOT NULL DEFAULT '',
  allow_public_previews BOOLEAN NOT NULL DEFAULT TRUE,
  default_permission TEXT NOT NULL DEFAULT 'download',
  show_download_counts BOOLEAN NOT NULL DEFAULT TRUE,
  trial_activated BOOLEAN NOT NULL DEFAULT FALSE,
  hide_get_started BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price_label TEXT NOT NULL,
  billing_cycle TEXT NOT NULL,
  description TEXT NOT NULL,
  member_count INTEGER NOT NULL DEFAULT 0,
  cover_url TEXT,
  is_default_free BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS folders (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  cover_url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vault_files (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  folder_id TEXT NOT NULL REFERENCES folders(id) ON DELETE RESTRICT,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  thumbnail_url TEXT NOT NULL,
  access_permission TEXT NOT NULL DEFAULT 'download',
  required_product_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  downloads INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  revision TEXT NOT NULL DEFAULT '1.0',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  stored_filename TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS file_blobs (
  stored_filename TEXT PRIMARY KEY,
  mime_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  price_label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'paid',
  source TEXT NOT NULL DEFAULT 'whop_store',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  file_id TEXT,
  file_name TEXT NOT NULL,
  actor_label TEXT NOT NULL,
  timestamp TEXT NOT NULL
);
`;

export async function ensureNeonReady(
  getSeedState: () => VaultStatePayload,
): Promise<NeonDb> {
  const pool = getNeonPool();
  const db = getNeonDb();

  if (!global._neonInitPromise) {
    global._neonInitPromise = (async () => {
      try {
        await pool.query(CREATE_TABLES_SQL);

        const existingSettings = await db
          .select({ id: schema.hubSettings.id })
          .from(schema.hubSettings)
          .where(eq(schema.hubSettings.id, 1))
          .limit(1);

        if (existingSettings.length === 0) {
          const seed = getSeedState();
          await db.transaction(async (tx) => {
            await tx
              .insert(schema.hubSettings)
              .values({
                id: 1,
                hubName: seed.settings.hubName,
                creatorHandle: seed.settings.creatorHandle,
                tagline: seed.settings.tagline,
                pageTitle: seed.settings.pageTitle,
                pageSubtitle: seed.settings.pageSubtitle,
                allowPublicPreviews: seed.settings.allowPublicPreviews,
                defaultPermission: seed.settings.defaultPermission,
                showDownloadCounts: seed.settings.showDownloadCounts,
                trialActivated: seed.settings.trialActivated,
                hideGetStarted: seed.settings.hideGetStarted,
              })
              .onConflictDoNothing();

            if (seed.products.length > 0) {
              await tx
                .insert(schema.products)
                .values(
                  seed.products.map((p, index) => ({
                    id: p.id,
                    name: p.name,
                    priceLabel: p.priceLabel,
                    billingCycle: p.billingCycle,
                    description: p.description,
                    memberCount: p.memberCount,
                    coverUrl: p.coverUrl ?? null,
                    isDefaultFree: Boolean(p.isDefaultFree),
                    sortOrder: index + 1,
                  })),
                )
                .onConflictDoNothing();
            }

            if (seed.folders.length > 0) {
              await tx
                .insert(schema.folders)
                .values(
                  seed.folders.map((f) => ({
                    id: f.id,
                    name: f.name,
                    description: f.description,
                    coverUrl: f.coverUrl,
                    sortOrder: f.sortOrder,
                    createdAt: f.createdAt,
                  })),
                )
                .onConflictDoNothing();
            }

            if (seed.files.length > 0) {
              await tx
                .insert(schema.vaultFiles)
                .values(
                  seed.files.map((file) => ({
                    id: file.id,
                    name: file.name,
                    originalFilename: file.originalFilename,
                    folderId: file.folderId,
                    description: file.description,
                    category: file.category,
                    mimeType: file.mimeType,
                    sizeBytes: file.sizeBytes,
                    thumbnailUrl: file.thumbnailUrl,
                    accessPermission: file.accessPermission,
                    requiredProductIds: file.requiredProductIds,
                    downloads: file.downloads,
                    views: file.views,
                    revision: file.revision,
                    createdAt: file.createdAt,
                    updatedAt: file.updatedAt,
                    storedFilename: file.storedFilename,
                  })),
                )
                .onConflictDoNothing();
            }

            if (seed.orders.length > 0) {
              await tx
                .insert(schema.orders)
                .values(
                  seed.orders.map((order) => ({
                    id: order.id,
                    productId: order.productId,
                    productName: order.productName,
                    customerName: order.customerName,
                    customerEmail: order.customerEmail,
                    amountCents: order.amountCents,
                    priceLabel: order.priceLabel,
                    status: order.status,
                    source: order.source,
                    createdAt: order.createdAt,
                  })),
                )
                .onConflictDoNothing();
            }

            if (seed.activity.length > 0) {
              await tx
                .insert(schema.activityEvents)
                .values(
                  seed.activity.map((event) => ({
                    id: event.id,
                    type: event.type,
                    fileId: event.fileId ?? null,
                    fileName: event.fileName,
                    actorLabel: event.actorLabel,
                    timestamp: event.timestamp,
                  })),
                )
                .onConflictDoNothing();
            }
          });
        }
      } catch (err) {
        global._neonInitPromise = undefined;
        throw err;
      }
    })();
  }

  await global._neonInitPromise;
  return db;
}
