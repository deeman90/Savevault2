import crypto from 'crypto';
import { asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { ensureNeonReady } from './index.ts';
import {
  activityEvents,
  fileBlobs,
  folders,
  hubSettings,
  orders,
  products,
  vaultFiles,
} from './schema.ts';
import type {
  AccessPermission,
  ActivityEvent,
  FileCategory,
  HubSettings,
  OrderRecord,
  ProductTier,
  VaultFile,
  VaultFolder,
  VaultStatePayload,
} from '../types.ts';

export class StoreError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const DEFAULT_COVER = '/src/assets/images/cover_notion_system_1795509775945.jpg';

function mapSettingsRow(row: typeof hubSettings.$inferSelect): HubSettings {
  return {
    hubName: row.hubName,
    creatorHandle: row.creatorHandle,
    tagline: row.tagline,
    pageTitle: row.pageTitle ?? '',
    pageSubtitle: row.pageSubtitle ?? '',
    allowPublicPreviews: row.allowPublicPreviews,
    defaultPermission:
      row.defaultPermission === 'view_only' ? 'view_only' : 'download',
    showDownloadCounts: row.showDownloadCounts,
    trialActivated: row.trialActivated,
    hideGetStarted: row.hideGetStarted,
  };
}

function mapProductRow(row: typeof products.$inferSelect): ProductTier {
  const result: ProductTier = {
    id: row.id,
    name: row.name,
    priceLabel: row.priceLabel,
    billingCycle: row.billingCycle,
    description: row.description,
    memberCount: row.memberCount,
  };
  if (row.coverUrl) result.coverUrl = row.coverUrl;
  if (row.isDefaultFree) result.isDefaultFree = true;
  return result;
}

function mapFolderRow(row: typeof folders.$inferSelect): VaultFolder {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    coverUrl: row.coverUrl,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
  };
}

function mapFileRow(row: typeof vaultFiles.$inferSelect): VaultFile {
  return {
    id: row.id,
    name: row.name,
    originalFilename: row.originalFilename,
    folderId: row.folderId,
    description: row.description,
    category: row.category as FileCategory,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    thumbnailUrl: row.thumbnailUrl,
    accessPermission:
      row.accessPermission === 'view_only' ? 'view_only' : 'download',
    requiredProductIds: Array.isArray(row.requiredProductIds)
      ? row.requiredProductIds.map(String)
      : [],
    downloads: row.downloads,
    views: row.views,
    revision: row.revision,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    storedFilename: row.storedFilename,
  };
}

function mapOrderRow(row: typeof orders.$inferSelect): OrderRecord {
  return {
    id: row.id,
    productId: row.productId,
    productName: row.productName,
    customerName: row.customerName,
    customerEmail: row.customerEmail,
    amountCents: row.amountCents,
    priceLabel: row.priceLabel,
    status: row.status === 'refunded' ? 'refunded' : 'paid',
    source: row.source === 'checkout_link' ? 'checkout_link' : 'whop_store',
    createdAt: row.createdAt,
  };
}

function mapActivityRow(row: typeof activityEvents.$inferSelect): ActivityEvent {
  const result: ActivityEvent = {
    id: row.id,
    type: row.type as ActivityEvent['type'],
    fileName: row.fileName,
    actorLabel: row.actorLabel,
    timestamp: row.timestamp,
  };
  if (row.fileId) result.fileId = row.fileId;
  return result;
}

function wrapDbError(action: string, error: unknown): never {
  if (error instanceof StoreError) {
    throw error;
  }
  console.error(`Neon database ${action} failed:`, error);
  throw new Error(`Database ${action} failed. Please check your connection and try again.`, {
    cause: error,
  });
}

export class NeonVaultRepository {
  private readonly getSeedState: () => VaultStatePayload;

  constructor(getSeedState: () => VaultStatePayload) {
    this.getSeedState = getSeedState;
  }

  private async db() {
    return ensureNeonReady(this.getSeedState);
  }

  async getVaultState(): Promise<VaultStatePayload> {
    try {
      const db = await this.db();
      const [settingsRows, productRows, folderRows, fileRows, orderRows, activityRows] =
        await Promise.all([
          db.select().from(hubSettings).where(eq(hubSettings.id, 1)).limit(1),
          db.select().from(products).orderBy(asc(products.sortOrder), asc(products.id)),
          db.select().from(folders).orderBy(asc(folders.sortOrder), asc(folders.createdAt)),
          db.select().from(vaultFiles).orderBy(desc(vaultFiles.createdAt)),
          db.select().from(orders).orderBy(desc(orders.createdAt)),
          db.select().from(activityEvents).orderBy(desc(activityEvents.timestamp)).limit(50),
        ]);

      const settings = settingsRows[0]
        ? mapSettingsRow(settingsRows[0])
        : this.getSeedState().settings;

      return {
        settings,
        products: productRows.map(mapProductRow),
        folders: folderRows.map(mapFolderRow),
        files: fileRows.map(mapFileRow),
        orders: orderRows.map(mapOrderRow),
        activity: activityRows.map(mapActivityRow),
      };
    } catch (error) {
      wrapDbError('read', error);
    }
  }

  async updateSettings(patch: Partial<HubSettings>): Promise<HubSettings> {
    try {
      const db = await this.db();
      const updates: Partial<typeof hubSettings.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (typeof patch.hubName === 'string' && patch.hubName.trim()) {
        updates.hubName = patch.hubName.trim();
      }
      if (typeof patch.creatorHandle === 'string' && patch.creatorHandle.trim()) {
        updates.creatorHandle = patch.creatorHandle.trim();
      }
      if (typeof patch.tagline === 'string') updates.tagline = patch.tagline.trim();
      if (typeof patch.pageTitle === 'string') updates.pageTitle = patch.pageTitle.trim();
      if (typeof patch.pageSubtitle === 'string') {
        updates.pageSubtitle = patch.pageSubtitle.trim();
      }
      if (typeof patch.allowPublicPreviews === 'boolean') {
        updates.allowPublicPreviews = patch.allowPublicPreviews;
      }
      if (
        patch.defaultPermission === 'download' ||
        patch.defaultPermission === 'view_only'
      ) {
        updates.defaultPermission = patch.defaultPermission;
      }
      if (typeof patch.showDownloadCounts === 'boolean') {
        updates.showDownloadCounts = patch.showDownloadCounts;
      }
      if (typeof patch.trialActivated === 'boolean') {
        updates.trialActivated = patch.trialActivated;
      }
      if (typeof patch.hideGetStarted === 'boolean') {
        updates.hideGetStarted = patch.hideGetStarted;
      }

      const [updated] = await db
        .update(hubSettings)
        .set(updates)
        .where(eq(hubSettings.id, 1))
        .returning();

      if (!updated) {
        throw new StoreError(404, 'Hub settings not found.');
      }
      return mapSettingsRow(updated);
    } catch (error) {
      wrapDbError('settings update', error);
    }
  }

  async createFolder(input: {
    name: string;
    description?: string;
    coverUrl?: string;
  }): Promise<VaultFolder> {
    try {
      const db = await this.db();
      const existing = await db.select({ id: folders.id }).from(folders);
      const folder: VaultFolder = {
        id: `folder-${crypto.randomUUID().slice(0, 8)}`,
        name: input.name.trim(),
        description: typeof input.description === 'string' ? input.description.trim() : '',
        coverUrl:
          typeof input.coverUrl === 'string' && input.coverUrl.trim()
            ? input.coverUrl.trim()
            : DEFAULT_COVER,
        sortOrder: existing.length + 1,
        createdAt: new Date().toISOString(),
      };

      const [inserted] = await db.insert(folders).values(folder).returning();
      return mapFolderRow(inserted);
    } catch (error) {
      wrapDbError('folder creation', error);
    }
  }

  async updateFolder(
    id: string,
    patch: { name?: string; description?: string; coverUrl?: string },
  ): Promise<VaultFolder> {
    try {
      const db = await this.db();
      const updates: Partial<typeof folders.$inferInsert> = {};
      if (typeof patch.name === 'string' && patch.name.trim()) {
        updates.name = patch.name.trim();
      }
      if (typeof patch.description === 'string') {
        updates.description = patch.description.trim();
      }
      if (typeof patch.coverUrl === 'string' && patch.coverUrl.trim()) {
        updates.coverUrl = patch.coverUrl.trim();
      }

      if (Object.keys(updates).length === 0) {
        const [existing] = await db
          .select()
          .from(folders)
          .where(eq(folders.id, id))
          .limit(1);
        if (!existing) throw new StoreError(404, 'Folder not found.');
        return mapFolderRow(existing);
      }

      const [updated] = await db
        .update(folders)
        .set(updates)
        .where(eq(folders.id, id))
        .returning();
      if (!updated) throw new StoreError(404, 'Folder not found.');
      return mapFolderRow(updated);
    } catch (error) {
      wrapDbError('folder update', error);
    }
  }

  async deleteFolder(id: string): Promise<{ deletedId: string; reassignedTo: string }> {
    try {
      const db = await this.db();
      return await db.transaction(async (tx) => {
        const allFolders = await tx
          .select()
          .from(folders)
          .orderBy(asc(folders.sortOrder), asc(folders.createdAt));

        if (allFolders.length <= 1) {
          throw new StoreError(400, 'At least one folder must remain in the vault.');
        }

        const target = allFolders.find((f) => f.id === id);
        if (!target) {
          throw new StoreError(404, 'Folder not found.');
        }

        const fallbackFolder = allFolders.find((f) => f.id !== id)!;
        await tx
          .update(vaultFiles)
          .set({ folderId: fallbackFolder.id })
          .where(eq(vaultFiles.folderId, id));
        await tx.delete(folders).where(eq(folders.id, id));

        return { deletedId: id, reassignedTo: fallbackFolder.id };
      });
    } catch (error) {
      wrapDbError('folder deletion', error);
    }
  }

  async getFolders(): Promise<VaultFolder[]> {
    try {
      const db = await this.db();
      const rows = await db
        .select()
        .from(folders)
        .orderBy(asc(folders.sortOrder), asc(folders.createdAt));
      return rows.map(mapFolderRow);
    } catch (error) {
      wrapDbError('folders read', error);
    }
  }

  async createSingleFile(
    newFile: VaultFile,
    blob?: { mimeType: string; buffer: Buffer },
  ): Promise<VaultFile> {
    try {
      const db = await this.db();
      return await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(vaultFiles)
          .values({
            ...newFile,
            requiredProductIds: newFile.requiredProductIds,
          })
          .returning();

        if (blob) {
          await tx
            .insert(fileBlobs)
            .values({
              storedFilename: newFile.storedFilename,
              mimeType: blob.mimeType,
              dataBase64: blob.buffer.toString('base64'),
            })
            .onConflictDoNothing();
        }

        await tx.insert(activityEvents).values({
          id: `act-${crypto.randomUUID().slice(0, 8)}`,
          type: 'upload',
          fileId: newFile.id,
          fileName: newFile.name,
          actorLabel: 'Creator Admin',
          timestamp: new Date().toISOString(),
        });

        return mapFileRow(inserted);
      });
    } catch (error) {
      wrapDbError('file upload', error);
    }
  }

  async createFolderUploadBatch(params: {
    newFolder?: VaultFolder;
    targetFolderId: string;
    targetFolderName: string;
    files: VaultFile[];
    blobs: Array<{ storedFilename: string; mimeType: string; buffer: Buffer }>;
  }): Promise<{ folder: VaultFolder; files: VaultFile[] }> {
    try {
      const db = await this.db();
      return await db.transaction(async (tx) => {
        let folderRow: VaultFolder;
        if (params.newFolder) {
          const [insertedFolder] = await tx
            .insert(folders)
            .values(params.newFolder)
            .returning();
          folderRow = mapFolderRow(insertedFolder);
        } else {
          const [existing] = await tx
            .select()
            .from(folders)
            .where(eq(folders.id, params.targetFolderId))
            .limit(1);
          if (!existing) throw new StoreError(404, 'Target folder not found.');
          folderRow = mapFolderRow(existing);
        }

        const insertedFiles = await tx
          .insert(vaultFiles)
          .values(params.files)
          .returning();

        if (params.blobs.length > 0) {
          await tx
            .insert(fileBlobs)
            .values(
              params.blobs.map((b) => ({
                storedFilename: b.storedFilename,
                mimeType: b.mimeType,
                dataBase64: b.buffer.toString('base64'),
              })),
            )
            .onConflictDoNothing();
        }

        await tx.insert(activityEvents).values({
          id: `act-${crypto.randomUUID().slice(0, 8)}`,
          type: 'upload',
          fileId: null,
          fileName: `${insertedFiles.length} files into ${params.targetFolderName}`,
          actorLabel: 'Creator Admin',
          timestamp: new Date().toISOString(),
        });

        return {
          folder: folderRow,
          files: insertedFiles.map(mapFileRow),
        };
      });
    } catch (error) {
      wrapDbError('folder upload', error);
    }
  }

  async updateFile(
    id: string,
    patch: {
      name?: string;
      description?: string;
      folderId?: string;
      accessPermission?: AccessPermission;
      requiredProductIds?: string[];
      thumbnailUrl?: string;
      revision?: string;
    },
  ): Promise<VaultFile> {
    try {
      const db = await this.db();
      const updates: Partial<typeof vaultFiles.$inferInsert> = {
        updatedAt: new Date().toISOString(),
      };
      if (typeof patch.name === 'string' && patch.name.trim()) {
        updates.name = patch.name.trim();
      }
      if (typeof patch.description === 'string') {
        updates.description = patch.description.trim();
      }
      if (typeof patch.folderId === 'string' && patch.folderId.trim()) {
        const [folderExists] = await db
          .select({ id: folders.id })
          .from(folders)
          .where(eq(folders.id, patch.folderId))
          .limit(1);
        if (folderExists) {
          updates.folderId = folderExists.id;
        }
      }
      if (
        patch.accessPermission === 'download' ||
        patch.accessPermission === 'view_only'
      ) {
        updates.accessPermission = patch.accessPermission;
      }
      if (Array.isArray(patch.requiredProductIds)) {
        updates.requiredProductIds = patch.requiredProductIds.map(String);
      }
      if (typeof patch.thumbnailUrl === 'string' && patch.thumbnailUrl.trim()) {
        updates.thumbnailUrl = patch.thumbnailUrl.trim();
      }
      if (typeof patch.revision === 'string' && patch.revision.trim()) {
        updates.revision = patch.revision.trim();
      }

      const [updated] = await db
        .update(vaultFiles)
        .set(updates)
        .where(eq(vaultFiles.id, id))
        .returning();
      if (!updated) throw new StoreError(404, 'File not found.');
      return mapFileRow(updated);
    } catch (error) {
      wrapDbError('file update', error);
    }
  }

  async deleteFile(id: string): Promise<{ storedFilename: string }> {
    try {
      const db = await this.db();
      return await db.transaction(async (tx) => {
        const [removed] = await tx
          .delete(vaultFiles)
          .where(eq(vaultFiles.id, id))
          .returning();
        if (!removed) throw new StoreError(404, 'File not found.');
        await tx
          .delete(fileBlobs)
          .where(eq(fileBlobs.storedFilename, removed.storedFilename));
        return { storedFilename: removed.storedFilename };
      });
    } catch (error) {
      wrapDbError('file deletion', error);
    }
  }

  async getFileById(id: string): Promise<VaultFile | null> {
    try {
      const db = await this.db();
      const [row] = await db
        .select()
        .from(vaultFiles)
        .where(eq(vaultFiles.id, id))
        .limit(1);
      return row ? mapFileRow(row) : null;
    } catch (error) {
      wrapDbError('file lookup', error);
    }
  }

  async getFileBlob(storedFilename: string): Promise<{ mimeType: string; buffer: Buffer } | null> {
    try {
      const db = await this.db();
      const [row] = await db
        .select()
        .from(fileBlobs)
        .where(eq(fileBlobs.storedFilename, storedFilename))
        .limit(1);
      if (!row) return null;
      return {
        mimeType: row.mimeType,
        buffer: Buffer.from(row.dataBase64, 'base64'),
      };
    } catch (error) {
      wrapDbError('file blob lookup', error);
    }
  }

  async recordFileView(file: VaultFile, actorLabel: string): Promise<void> {
    try {
      const db = await this.db();
      await db.transaction(async (tx) => {
        await tx
          .update(vaultFiles)
          .set({ views: sql`${vaultFiles.views} + 1` })
          .where(eq(vaultFiles.id, file.id));
        await tx.insert(activityEvents).values({
          id: `act-${crypto.randomUUID().slice(0, 8)}`,
          type: 'preview',
          fileId: file.id,
          fileName: file.name,
          actorLabel,
          timestamp: new Date().toISOString(),
        });
      });
    } catch (error) {
      wrapDbError('preview tracking', error);
    }
  }

  async recordFileDownload(file: VaultFile, actorLabel: string): Promise<void> {
    try {
      const db = await this.db();
      await db.transaction(async (tx) => {
        await tx
          .update(vaultFiles)
          .set({ downloads: sql`${vaultFiles.downloads} + 1` })
          .where(eq(vaultFiles.id, file.id));
        await tx.insert(activityEvents).values({
          id: `act-${crypto.randomUUID().slice(0, 8)}`,
          type: 'download',
          fileId: file.id,
          fileName: file.name,
          actorLabel,
          timestamp: new Date().toISOString(),
        });
      });
    } catch (error) {
      wrapDbError('download tracking', error);
    }
  }

  async createProduct(input: {
    name: string;
    priceLabel?: string;
    billingCycle?: string;
    description?: string;
    coverUrl?: string;
    attachedFileIds?: string[];
  }): Promise<ProductTier> {
    try {
      const db = await this.db();
      return await db.transaction(async (tx) => {
        const existing = await tx.select({ id: products.id }).from(products);
        const productId = `prod-${crypto.randomUUID().slice(0, 8)}`;

        const [inserted] = await tx
          .insert(products)
          .values({
            id: productId,
            name: input.name.trim(),
            priceLabel:
              typeof input.priceLabel === 'string' && input.priceLabel.trim()
                ? input.priceLabel.trim()
                : '$19',
            billingCycle:
              typeof input.billingCycle === 'string' && input.billingCycle.trim()
                ? input.billingCycle.trim()
                : 'one-time',
            description:
              typeof input.description === 'string'
                ? input.description.trim()
                : 'Grants member access to linked vault deliverables.',
            memberCount: 0,
            coverUrl:
              typeof input.coverUrl === 'string' && input.coverUrl.trim()
                ? input.coverUrl.trim()
                : DEFAULT_COVER,
            isDefaultFree: false,
            sortOrder: existing.length + 1,
          })
          .returning();

        if (Array.isArray(input.attachedFileIds) && input.attachedFileIds.length > 0) {
          const targetFiles = await tx
            .select()
            .from(vaultFiles)
            .where(inArray(vaultFiles.id, input.attachedFileIds));
          for (const file of targetFiles) {
            const currentIds = Array.isArray(file.requiredProductIds)
              ? file.requiredProductIds
              : [];
            if (!currentIds.includes(productId)) {
              await tx
                .update(vaultFiles)
                .set({ requiredProductIds: [...currentIds, productId] })
                .where(eq(vaultFiles.id, file.id));
            }
          }
        }

        return mapProductRow(inserted);
      });
    } catch (error) {
      wrapDbError('product creation', error);
    }
  }

  async updateProduct(
    id: string,
    patch: {
      name?: string;
      priceLabel?: string;
      billingCycle?: string;
      description?: string;
      coverUrl?: string;
    },
  ): Promise<ProductTier> {
    try {
      const db = await this.db();
      const updates: Partial<typeof products.$inferInsert> = {};
      if (typeof patch.name === 'string' && patch.name.trim()) {
        updates.name = patch.name.trim();
      }
      if (typeof patch.priceLabel === 'string' && patch.priceLabel.trim()) {
        updates.priceLabel = patch.priceLabel.trim();
      }
      if (typeof patch.billingCycle === 'string' && patch.billingCycle.trim()) {
        updates.billingCycle = patch.billingCycle.trim();
      }
      if (typeof patch.description === 'string') {
        updates.description = patch.description.trim();
      }
      if (typeof patch.coverUrl === 'string' && patch.coverUrl.trim()) {
        updates.coverUrl = patch.coverUrl.trim();
      }

      if (Object.keys(updates).length === 0) {
        const [existing] = await db
          .select()
          .from(products)
          .where(eq(products.id, id))
          .limit(1);
        if (!existing) throw new StoreError(404, 'Product not found.');
        return mapProductRow(existing);
      }

      const [updated] = await db
        .update(products)
        .set(updates)
        .where(eq(products.id, id))
        .returning();
      if (!updated) throw new StoreError(404, 'Product not found.');
      return mapProductRow(updated);
    } catch (error) {
      wrapDbError('product update', error);
    }
  }

  async deleteProduct(id: string): Promise<{ deletedId: string }> {
    try {
      const db = await this.db();
      return await db.transaction(async (tx) => {
        const [product] = await tx
          .select()
          .from(products)
          .where(eq(products.id, id))
          .limit(1);
        if (!product) throw new StoreError(404, 'Product not found.');
        if (product.isDefaultFree) {
          throw new StoreError(400, 'Default starter pass cannot be deleted.');
        }

        const allFiles = await tx.select().from(vaultFiles);
        for (const file of allFiles) {
          if (
            Array.isArray(file.requiredProductIds) &&
            file.requiredProductIds.includes(id)
          ) {
            await tx
              .update(vaultFiles)
              .set({
                requiredProductIds: file.requiredProductIds.filter((pid) => pid !== id),
              })
              .where(eq(vaultFiles.id, file.id));
          }
        }

        await tx.delete(products).where(eq(products.id, id));
        return { deletedId: id };
      });
    } catch (error) {
      wrapDbError('product deletion', error);
    }
  }

  async createOrder(input: {
    productId: string;
    customerName?: string;
    customerEmail?: string;
    source?: string;
  }): Promise<OrderRecord> {
    try {
      const db = await this.db();
      return await db.transaction(async (tx) => {
        const [product] = await tx
          .select()
          .from(products)
          .where(eq(products.id, input.productId))
          .limit(1);
        if (!product) throw new StoreError(404, 'Product not found.');

        const numericPrice = Number(product.priceLabel.replace(/[^0-9.]/g, '')) || 0;
        const order: OrderRecord = {
          id: `ord-${crypto.randomUUID().slice(0, 8)}`,
          productId: product.id,
          productName: product.name,
          customerName:
            typeof input.customerName === 'string' && input.customerName.trim()
              ? input.customerName.trim()
              : 'Whop Buyer',
          customerEmail:
            typeof input.customerEmail === 'string' && input.customerEmail.trim()
              ? input.customerEmail.trim()
              : 'buyer@example.com',
          amountCents: Math.round(numericPrice * 100),
          priceLabel: product.priceLabel,
          status: 'paid',
          source: input.source === 'checkout_link' ? 'checkout_link' : 'whop_store',
          createdAt: new Date().toISOString(),
        };

        const [insertedOrder] = await tx.insert(orders).values(order).returning();
        await tx
          .update(products)
          .set({ memberCount: sql`${products.memberCount} + 1` })
          .where(eq(products.id, product.id));
        await tx.insert(activityEvents).values({
          id: `act-${crypto.randomUUID().slice(0, 8)}`,
          type: 'access_grant',
          fileId: null,
          fileName: product.name,
          actorLabel: `${order.customerName} (${order.priceLabel})`,
          timestamp: new Date().toISOString(),
        });

        return mapOrderRow(insertedOrder);
      });
    } catch (error) {
      wrapDbError('order creation', error);
    }
  }

  async grantAccess(productId: string): Promise<ProductTier> {
    try {
      const db = await this.db();
      return await db.transaction(async (tx) => {
        const [updatedProduct] = await tx
          .update(products)
          .set({ memberCount: sql`${products.memberCount} + 1` })
          .where(eq(products.id, productId))
          .returning();

        if (!updatedProduct) {
          throw new StoreError(404, 'Product not found.');
        }

        const numericPrice =
          Number(updatedProduct.priceLabel.replace(/[^0-9.]/g, '')) || 0;
        if (!updatedProduct.isDefaultFree && numericPrice > 0) {
          await tx.insert(orders).values({
            id: `ord-${crypto.randomUUID().slice(0, 8)}`,
            productId: updatedProduct.id,
            productName: updatedProduct.name,
            customerName: 'Vault Member',
            customerEmail: 'member@savevault.app',
            amountCents: Math.round(numericPrice * 100),
            priceLabel: updatedProduct.priceLabel,
            status: 'paid',
            source: 'whop_store',
            createdAt: new Date().toISOString(),
          });
        }

        await tx.insert(activityEvents).values({
          id: `act-${crypto.randomUUID().slice(0, 8)}`,
          type: 'access_grant',
          fileId: null,
          fileName: updatedProduct.name,
          actorLabel: 'Member Checkout',
          timestamp: new Date().toISOString(),
        });

        return mapProductRow(updatedProduct);
      });
    } catch (error) {
      wrapDbError('access grant', error);
    }
  }
}
