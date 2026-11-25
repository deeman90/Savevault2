import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { isNeonConfigured } from './src/db/index.ts';
import { NeonVaultRepository, StoreError } from './src/db/repository.ts';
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
} from './src/types.ts';

function resolveServerPort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }
  const envPort = Number(process.env.PORT);
  if (
    envPort === 8080 &&
    (process.env.NODE_ENV !== 'production' || fs.existsSync('/app/control-plane-api'))
  ) {
    return 3000;
  }
  return Number.isInteger(envPort) && envPort > 0 ? envPort : 3000;
}

const PORT = resolveServerPort();
const ROOT_DIR = process.cwd();
const DATA_DIR = path.join(ROOT_DIR, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const RESOLVED_UPLOADS_DIR = path.resolve(UPLOADS_DIR);
const VAULT_FILE = path.join(DATA_DIR, 'vault.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function resolveUploadPath(storedFilename: string): string | null {
  const safeName = path.basename(storedFilename);
  if (!safeName || safeName === '.' || safeName === '..') return null;
  const resolved = path.resolve(RESOLVED_UPLOADS_DIR, safeName);
  if (!resolved.startsWith(RESOLVED_UPLOADS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function sanitizeHeaderFilename(filename: string): string {
  return path.basename(filename).replace(/[\r\n"\\]/g, '_') || 'download';
}

function createValidSamplePdf(title: string, subtitle: string, bodyLines: string[]): Buffer {
  const escapePdfText = (str: string) =>
    str.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const textOps = [
    'BT',
    '/F1 20 Tf',
    '56 730 Td',
    `(${escapePdfText(title)}) Tj`,
    '0 -26 Td',
    '/F1 11 Tf',
    `(${escapePdfText(subtitle)}) Tj`,
    '0 -28 Td',
  ];

  bodyLines.forEach((line, idx) => {
    if (idx > 0) textOps.push('0 -18 Td');
    textOps.push(`(${escapePdfText(line)}) Tj`);
  });
  textOps.push('ET');

  const streamContent = textOps.join('\n');
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function createSampleWav(durationSeconds = 2, sampleRate = 22050): Buffer {
  const numSamples = durationSeconds * sampleRate;
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const beatEnv = Math.exp(-((t % 0.5) * 6));
    const tone =
      Math.sin(2 * Math.PI * 220 * t) * 0.45 +
      Math.sin(2 * Math.PI * 330 * t) * 0.3 +
      Math.sin(2 * Math.PI * 440 * t) * 0.25;
    const sample = Math.max(-1, Math.min(1, tone * beatEnv * 0.6));
    buffer.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }
  return buffer;
}

function ensureSeedFiles() {
  const seedSpecs: Array<{ filename: string; content: string | Buffer }> = [
    {
      filename: 'seed-ledger.csv',
      content: [
        'Month,Product Tier,Gross Revenue,Active Members,Churn Rate,Net Payout',
        '2026-07,Pro Creator Bundle,8410.00,290,2.1%,8157.70',
        '2026-08,Pro Creator Bundle,9860.00,340,1.9%,9564.20',
        '2026-09,All-Access Lifetime Vault,14304.00,96,0.0%,13874.88',
        '2026-10,Pro Creator Bundle,11890.00,410,1.7%,11533.30',
        '2026-11,All-Access Lifetime Vault,16688.00,112,0.0%,16187.36',
      ].join('\n'),
    },
    {
      filename: 'seed-tokens.json',
      content: JSON.stringify(
        {
          system: 'Editorial Grid System',
          version: '2.4',
          palette: {
            canvas: '#FAFAFA',
            surface: '#FFFFFF',
            ink: '#09090B',
            muted: '#52525B',
            accent: '#FF542E',
          },
          typography: {
            display: 'Plus Jakarta Sans',
            body: 'DM Sans',
            mono: 'JetBrains Mono',
          },
          spacingScale: [4, 8, 12, 16, 24, 32, 48, 64],
        },
        null,
        2,
      ),
    },
    {
      filename: 'seed-grid-guide.md',
      content: [
        '# Editorial Layout & Grid Architecture',
        '',
        '## 1. Baseline 12-Column Grid',
        '- Desktop container max-width: 1280px with 24px gutters.',
        '- Maintain single-elevation surface contrast with 1px hairline dividers.',
        '- Reserve high-chroma coral accents strictly for primary action triggers.',
        '',
        '## 2. Typographic Hierarchy',
        '- Display headlines: Plus Jakarta Sans (600/700), tight tracking (-0.02em).',
        '- Body copy: DM Sans (400/500), line-height 1.6.',
        '- Tabular metrics: JetBrains Mono with tabular-nums enabled.',
        '',
        '## 3. Member Vault Export Checklist',
        '1. Compress high-DPI assets before uploading to member folders.',
        '2. Link each premium folder to its corresponding Whop Product pass.',
        '3. Mark confidential strategy briefs as Preview Only when needed.',
      ].join('\n'),
    },
    {
      filename: 'seed-playbook.pdf',
      content: createValidSamplePdf(
        'Creator Digital Vault Playbook (2026 Edition)',
        'Prepared for Save Vault Members  |  Edition 2.4',
        [
          'Chapter 1: Structuring Paid File Collections on Whop',
          'Group deliverables into clear outcome-driven folders rather than raw dumps.',
          'Pair a free starter resource with gated Pro and Lifetime tiers to drive upgrades.',
          '',
          'Chapter 2: Preview-Only vs Single-Click Downloads',
          'Use Preview-Only permissions for proprietary playbooks and live roadmaps.',
          'Enable one-click downloads for templates, Figma kits, CSV sheets, and audio stems.',
          '',
          'Chapter 3: Bundling Product Access Passes',
          'Attach multiple folders to an All-Access pass so buyers unlock future drops',
          'automatically without manual fulfillment or broken external links.',
        ],
      ),
    },
    {
      filename: 'seed-grid-marks.svg',
      content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" width="640" height="400">
  <rect width="640" height="400" fill="#F4F4F5"/>
  <rect x="48" y="48" width="544" height="304" rx="16" fill="#FFFFFF" stroke="#E4E4E7" stroke-width="2"/>
  <circle cx="148" cy="200" r="56" fill="#09090B"/>
  <circle cx="292" cy="200" r="56" fill="#FF542E"/>
  <rect x="392" y="144" width="112" height="112" rx="20" fill="#E4E4E7"/>
  <path d="M424 200h48M448 176v48" stroke="#09090B" stroke-width="6" stroke-linecap="round"/>
  <text x="48" y="382" font-family="sans-serif" font-size="14" fill="#52525B">Studio Grid Marks — Vector Pack Sample</text>
</svg>`,
    },
    {
      filename: 'seed-audio-loop.wav',
      content: createSampleWav(2, 22050),
    },
    {
      filename: 'seed-launch-checklist.md',
      content: [
        '# Whop Files Launch Checklist',
        '',
        '- [x] Connect Starter Pack files to Free Tier so new visitors can test downloads',
        '- [x] Upload clean 4:3 cover artwork for each folder and product bundle',
        '- [x] Verify Preview-Only mode on executive strategy PDFs',
        '- [ ] Publish seasonal drop announcement to community hub',
      ].join('\n'),
    },
  ];

  for (const spec of seedSpecs) {
    const targetPath = path.join(UPLOADS_DIR, spec.filename);
    if (!fs.existsSync(targetPath)) {
      fs.writeFileSync(targetPath, spec.content);
    }
  }
}

function getFileSize(filename: string): number {
  const full = path.join(UPLOADS_DIR, filename);
  return fs.existsSync(full) ? fs.statSync(full).size : 1024;
}

function createInitialVaultState(): VaultStatePayload {
  ensureSeedFiles();

  const settings: HubSettings = {
    hubName: 'Save Vault',
    creatorHandle: '@savevault',
    tagline: 'Curated templates, design systems, playbooks, and studio stems for paying members.',
    pageTitle: '',
    pageSubtitle: '',
    allowPublicPreviews: true,
    defaultPermission: 'download',
    showDownloadCounts: true,
    trialActivated: false,
    hideGetStarted: false,
  };

  const products: ProductTier[] = [
    {
      id: 'prod-free',
      name: 'Free Starter Pass',
      priceLabel: '$0',
      billingCycle: 'Free forever',
      description: 'Open access to starter checklists and foundational grid documentation.',
      memberCount: 1420,
      isDefaultFree: true,
    },
    {
      id: 'prod-pro',
      name: 'Pro Creator Bundle',
      priceLabel: '$5',
      billingCycle: 'per month',
      description: 'Unlocks every folder, playbook PDF, template kit, and studio audio stem.',
      memberCount: 410,
    },
    {
      id: 'prod-lifetime',
      name: 'All-Access Lifetime Vault',
      priceLabel: '$500',
      billingCycle: 'one-time',
      description: 'Unlocks every folder, proprietary strategy PDFs, and lossless studio audio stems.',
      memberCount: 112,
    },
  ];

  const folders: VaultFolder[] = [
    {
      id: 'folder-systems',
      name: '01. Notion & Finance Systems',
      description: 'Revenue ledgers, launch checklists, and creator operating templates.',
      coverUrl: '/src/assets/images/cover_notion_system_1795509775945.jpg',
      sortOrder: 1,
      createdAt: '2026-10-12T10:00:00Z',
    },
    {
      id: 'folder-design',
      name: '02. UI & Editorial Design Kits',
      description: 'Token JSON specs, grid layout guides, and vector interface marks.',
      coverUrl: '/src/assets/images/cover_design_kit_1795509774856.jpg',
      sortOrder: 2,
      createdAt: '2026-10-18T14:30:00Z',
    },
    {
      id: 'folder-playbooks',
      name: '03. Playbooks & Research PDFs',
      description: 'Executive monetization guides and member-only tactical briefings.',
      coverUrl: '/src/assets/images/cover_trading_playbook_1795509774780.jpg',
      sortOrder: 3,
      createdAt: '2026-11-02T09:15:00Z',
    },
    {
      id: 'folder-audio',
      name: '04. Audio & Creator Stems',
      description: 'Royalty-free ambient pulses and studio loop stems for video creators.',
      coverUrl: '/src/assets/images/cover_sound_pack_1795509775074.jpg',
      sortOrder: 4,
      createdAt: '2026-11-10T16:45:00Z',
    },
  ];

  const files: VaultFile[] = [
    {
      id: 'file-checklist',
      name: 'Whop Files Launch Checklist',
      originalFilename: 'Creator_Launch_Checklist.md',
      folderId: 'folder-systems',
      description: 'Step-by-step release checklist for configuring gated downloads and cover assets.',
      category: 'doc',
      mimeType: 'text/markdown',
      sizeBytes: getFileSize('seed-launch-checklist.md'),
      thumbnailUrl: '/src/assets/images/cover_notion_system_1795509775945.jpg',
      accessPermission: 'download',
      requiredProductIds: [],
      downloads: 842,
      views: 1510,
      revision: '1.4',
      createdAt: '2026-10-14T11:20:00Z',
      updatedAt: '2026-11-18T08:15:00Z',
      storedFilename: 'seed-launch-checklist.md',
    },
    {
      id: 'file-ledger',
      name: 'Q4 Creator Revenue & Payout Ledger',
      originalFilename: 'Q4_Creator_Revenue_Ledger.csv',
      folderId: 'folder-systems',
      description: 'Structured CSV ledger tracking monthly recurring tiers, churn, and net payouts.',
      category: 'doc',
      mimeType: 'text/csv',
      sizeBytes: getFileSize('seed-ledger.csv'),
      thumbnailUrl: '/src/assets/images/cover_notion_system_1795509775945.jpg',
      accessPermission: 'download',
      requiredProductIds: ['prod-pro', 'prod-lifetime'],
      downloads: 318,
      views: 612,
      revision: '2.1',
      createdAt: '2026-10-20T15:00:00Z',
      updatedAt: '2026-11-19T12:00:00Z',
      storedFilename: 'seed-ledger.csv',
    },
    {
      id: 'file-grid-guide',
      name: 'Editorial Layout & Grid Architecture',
      originalFilename: 'UI_Grid_Architecture_Guide.md',
      folderId: 'folder-design',
      description: 'Spacing math, typographic scale, and clean card discipline reference manual.',
      category: 'doc',
      mimeType: 'text/markdown',
      sizeBytes: getFileSize('seed-grid-guide.md'),
      thumbnailUrl: '/src/assets/images/cover_design_kit_1795509774856.jpg',
      accessPermission: 'download',
      requiredProductIds: [],
      downloads: 619,
      views: 1104,
      revision: '1.2',
      createdAt: '2026-10-22T09:30:00Z',
      updatedAt: '2026-11-11T17:10:00Z',
      storedFilename: 'seed-grid-guide.md',
    },
    {
      id: 'file-tokens',
      name: 'Editorial Design Tokens Spec',
      originalFilename: 'Editorial_Design_Tokens.json',
      folderId: 'folder-design',
      description: 'Production JSON design tokens ready for Tailwind CSS and Figma variables.',
      category: 'code',
      mimeType: 'application/json',
      sizeBytes: getFileSize('seed-tokens.json'),
      thumbnailUrl: '/src/assets/images/cover_design_kit_1795509774856.jpg',
      accessPermission: 'download',
      requiredProductIds: ['prod-pro', 'prod-lifetime'],
      downloads: 274,
      views: 495,
      revision: '2.4',
      createdAt: '2026-10-28T13:10:00Z',
      updatedAt: '2026-11-20T10:05:00Z',
      storedFilename: 'seed-tokens.json',
    },
    {
      id: 'file-svg-marks',
      name: 'Studio Grid Marks Vector Pack',
      originalFilename: 'Studio_Grid_Marks.svg',
      folderId: 'folder-design',
      description: 'Clean geometric vector emblem components for storefront and product headers.',
      category: 'image',
      mimeType: 'image/svg+xml',
      sizeBytes: getFileSize('seed-grid-marks.svg'),
      thumbnailUrl: '/src/assets/images/cover_design_kit_1795509774856.jpg',
      accessPermission: 'download',
      requiredProductIds: ['prod-pro', 'prod-lifetime'],
      downloads: 196,
      views: 408,
      revision: '1.0',
      createdAt: '2026-11-01T14:40:00Z',
      updatedAt: '2026-11-12T09:00:00Z',
      storedFilename: 'seed-grid-marks.svg',
    },
    {
      id: 'file-playbook',
      name: 'Creator Digital Vault Playbook',
      originalFilename: 'Creator_Digital_Vault_Playbook_2026.pdf',
      folderId: 'folder-playbooks',
      description: 'Comprehensive PDF briefing on tiered membership vaults and preview-only gating.',
      category: 'pdf',
      mimeType: 'application/pdf',
      sizeBytes: getFileSize('seed-playbook.pdf'),
      thumbnailUrl: '/src/assets/images/cover_trading_playbook_1795509774780.jpg',
      accessPermission: 'view_only',
      requiredProductIds: ['prod-pro', 'prod-lifetime'],
      downloads: 0,
      views: 389,
      revision: '2.4',
      createdAt: '2026-11-05T16:20:00Z',
      updatedAt: '2026-11-21T11:45:00Z',
      storedFilename: 'seed-playbook.pdf',
    },
    {
      id: 'file-audio-stem',
      name: 'Analog Pulse Loop 120 BPM',
      originalFilename: 'Analog_Pulse_Loop_120BPM.wav',
      folderId: 'folder-audio',
      description: '24-bit style synthesized rhythmic chord stem ready for creator video intros.',
      category: 'audio',
      mimeType: 'audio/wav',
      sizeBytes: getFileSize('seed-audio-loop.wav'),
      thumbnailUrl: '/src/assets/images/cover_sound_pack_1795509775074.jpg',
      accessPermission: 'download',
      requiredProductIds: ['prod-pro', 'prod-lifetime'],
      downloads: 147,
      views: 312,
      revision: '1.1',
      createdAt: '2026-11-14T18:00:00Z',
      updatedAt: '2026-11-22T15:30:00Z',
      storedFilename: 'seed-audio-loop.wav',
    },
  ];

  const activity: ActivityEvent[] = [
    {
      id: 'act-1',
      type: 'download',
      fileId: 'file-ledger',
      fileName: 'Q4 Creator Revenue & Payout Ledger',
      actorLabel: 'Member #408 (Pro Bundle)',
      timestamp: '2026-11-23T22:18:00Z',
    },
    {
      id: 'act-2',
      type: 'preview',
      fileId: 'file-playbook',
      fileName: 'Creator Digital Vault Playbook',
      actorLabel: 'Member #109 (Lifetime Vault)',
      timestamp: '2026-11-23T21:44:00Z',
    },
    {
      id: 'act-3',
      type: 'download',
      fileId: 'file-audio-stem',
      fileName: 'Analog Pulse Loop 120 BPM',
      actorLabel: 'Member #109 (Lifetime Vault)',
      timestamp: '2026-11-23T20:10:00Z',
    },
    {
      id: 'act-4',
      type: 'upload',
      fileId: 'file-tokens',
      fileName: 'Editorial Design Tokens Spec',
      actorLabel: 'Creator Admin',
      timestamp: '2026-11-20T10:05:00Z',
    },
  ];

  return { settings, products, folders, files, orders: [], activity };
}

function loadVault(): VaultStatePayload {
  ensureSeedFiles();
  if (!fs.existsSync(VAULT_FILE)) {
    const initial = createInitialVaultState();
    fs.writeFileSync(VAULT_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
  const raw = fs.readFileSync(VAULT_FILE, 'utf8');
  const parsed = JSON.parse(raw) as VaultStatePayload;
  if (!Array.isArray(parsed.orders)) parsed.orders = [];
  if (typeof parsed.settings.pageTitle !== 'string') parsed.settings.pageTitle = '';
  if (typeof parsed.settings.pageSubtitle !== 'string') parsed.settings.pageSubtitle = '';
  if (typeof parsed.settings.trialActivated !== 'boolean') parsed.settings.trialActivated = false;
  if (typeof parsed.settings.hideGetStarted !== 'boolean') parsed.settings.hideGetStarted = false;
  return parsed;
}

function saveVault(state: VaultStatePayload) {
  fs.writeFileSync(VAULT_FILE, JSON.stringify(state, null, 2));
}

function detectCategory(mimeType: string, filename: string): FileCategory {
  const ext = path.extname(filename).toLowerCase();
  if (mimeType === 'application/pdf' || ext === '.pdf') return 'pdf';
  if (mimeType.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif'].includes(ext)) return 'image';
  if (mimeType.startsWith('audio/') || ['.mp3', '.wav', '.ogg', '.m4a', '.flac'].includes(ext)) return 'audio';
  if (mimeType.startsWith('video/') || ['.mp4', '.webm', '.mov'].includes(ext)) return 'video';
  if (['.json', '.ts', '.tsx', '.js', '.css', '.html', '.py'].includes(ext)) return 'code';
  return 'doc';
}

function parseActiveProducts(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function hasFileAccess(file: VaultFile, activeProductIds: string[], isAdmin: boolean): boolean {
  if (isAdmin) return true;
  if (!file.requiredProductIds || file.requiredProductIds.length === 0) return true;
  return file.requiredProductIds.some((reqId) => activeProductIds.includes(reqId));
}

function pushActivity(
  vault: VaultStatePayload,
  event: Omit<ActivityEvent, 'id' | 'timestamp'>,
) {
  vault.activity.unshift({
    ...event,
    id: `act-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
  });
  if (vault.activity.length > 50) {
    vault.activity = vault.activity.slice(0, 50);
  }
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const safeExt = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '');
    cb(null, `upload-${Date.now()}-${crypto.randomUUID().slice(0, 6)}${safeExt}`);
  },
});

function getMimeTypeFromFilename(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  const map: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.m4a': 'audio/mp4',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.json': 'application/json',
    '.csv': 'text/csv',
    '.md': 'text/markdown',
    '.txt': 'text/plain',
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.ts': 'text/typescript',
    '.tsx': 'text/typescript',
    '.py': 'text/x-python',
  };
  return map[ext] || 'application/octet-stream';
}

const upload = multer({
  storage,
  limits: { fileSize: 150 * 1024 * 1024 },
});

const MAX_DB_BLOB_BYTES = 20 * 1024 * 1024;
const neonRepo = new NeonVaultRepository(() => loadVault());

function handleRouteError(res: express.Response, err: unknown) {
  if (err instanceof StoreError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  const message = err instanceof Error ? err.message : 'Internal server error.';
  res.status(500).json({ error: message });
}

async function resolveDiskFileWithNeonFallback(
  file: VaultFile,
): Promise<string | null> {
  ensureSeedFiles();
  const diskPath = resolveUploadPath(file.storedFilename);
  if (!diskPath) return null;
  if (fs.existsSync(diskPath)) return diskPath;

  if (isNeonConfigured()) {
    const blob = await neonRepo.getFileBlob(file.storedFilename);
    if (blob) {
      fs.writeFileSync(diskPath, blob.buffer);
      return diskPath;
    }
  }
  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', async (_req, res) => {
    if (!isNeonConfigured()) {
      res.json({ ok: true, storage: 'local', connected: true });
      return;
    }
    try {
      ensureSeedFiles();
      await neonRepo.getVaultState();
      res.json({ ok: true, storage: 'neon', connected: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Neon connection failed.';
      res.status(503).json({ ok: false, storage: 'neon', connected: false, error: message });
    }
  });

  app.get('/api/vault', async (_req, res) => {
    try {
      ensureSeedFiles();
      if (isNeonConfigured()) {
        const vault = await neonRepo.getVaultState();
        res.json(vault);
        return;
      }
      res.json(loadVault());
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.patch('/api/settings', async (req, res) => {
    try {
      const {
        hubName,
        creatorHandle,
        tagline,
        pageTitle,
        pageSubtitle,
        allowPublicPreviews,
        defaultPermission,
        showDownloadCounts,
        trialActivated,
        hideGetStarted,
      } = req.body ?? {};

      if (isNeonConfigured()) {
        const updated = await neonRepo.updateSettings({
          hubName,
          creatorHandle,
          tagline,
          pageTitle,
          pageSubtitle,
          allowPublicPreviews,
          defaultPermission,
          showDownloadCounts,
          trialActivated,
          hideGetStarted,
        });
        res.json(updated);
        return;
      }

      const vault = loadVault();
      if (typeof hubName === 'string' && hubName.trim()) vault.settings.hubName = hubName.trim();
      if (typeof creatorHandle === 'string' && creatorHandle.trim())
        vault.settings.creatorHandle = creatorHandle.trim();
      if (typeof tagline === 'string') vault.settings.tagline = tagline.trim();
      if (typeof pageTitle === 'string') vault.settings.pageTitle = pageTitle.trim();
      if (typeof pageSubtitle === 'string') vault.settings.pageSubtitle = pageSubtitle.trim();
      if (typeof allowPublicPreviews === 'boolean')
        vault.settings.allowPublicPreviews = allowPublicPreviews;
      if (defaultPermission === 'download' || defaultPermission === 'view_only')
        vault.settings.defaultPermission = defaultPermission;
      if (typeof showDownloadCounts === 'boolean')
        vault.settings.showDownloadCounts = showDownloadCounts;
      if (typeof trialActivated === 'boolean')
        vault.settings.trialActivated = trialActivated;
      if (typeof hideGetStarted === 'boolean')
        vault.settings.hideGetStarted = hideGetStarted;
      saveVault(vault);
      res.json(vault.settings);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/folders', async (req, res) => {
    try {
      const { name, description, coverUrl } = req.body ?? {};
      if (typeof name !== 'string' || !name.trim()) {
        res.status(400).json({ error: 'Folder name is required.' });
        return;
      }

      if (isNeonConfigured()) {
        const folder = await neonRepo.createFolder({ name, description, coverUrl });
        res.status(201).json(folder);
        return;
      }

      const vault = loadVault();
      const folder: VaultFolder = {
        id: `folder-${crypto.randomUUID().slice(0, 8)}`,
        name: name.trim(),
        description: typeof description === 'string' ? description.trim() : '',
        coverUrl:
          typeof coverUrl === 'string' && coverUrl.trim()
            ? coverUrl.trim()
            : '/src/assets/images/cover_notion_system_1795509775945.jpg',
        sortOrder: vault.folders.length + 1,
        createdAt: new Date().toISOString(),
      };
      vault.folders.push(folder);
      saveVault(vault);
      res.status(201).json(folder);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.patch('/api/folders/:id', async (req, res) => {
    try {
      const { name, description, coverUrl } = req.body ?? {};

      if (isNeonConfigured()) {
        const updated = await neonRepo.updateFolder(req.params.id, {
          name,
          description,
          coverUrl,
        });
        res.json(updated);
        return;
      }

      const vault = loadVault();
      const folder = vault.folders.find((f) => f.id === req.params.id);
      if (!folder) {
        res.status(404).json({ error: 'Folder not found.' });
        return;
      }
      if (typeof name === 'string' && name.trim()) folder.name = name.trim();
      if (typeof description === 'string') folder.description = description.trim();
      if (typeof coverUrl === 'string' && coverUrl.trim()) folder.coverUrl = coverUrl.trim();
      saveVault(vault);
      res.json(folder);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.delete('/api/folders/:id', async (req, res) => {
    try {
      if (isNeonConfigured()) {
        const result = await neonRepo.deleteFolder(req.params.id);
        res.json(result);
        return;
      }

      const vault = loadVault();
      if (vault.folders.length <= 1) {
        res.status(400).json({ error: 'At least one folder must remain in the vault.' });
        return;
      }
      const idx = vault.folders.findIndex((f) => f.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Folder not found.' });
        return;
      }
      const fallbackFolder = vault.folders.find((f) => f.id !== req.params.id)!;
      vault.files.forEach((file) => {
        if (file.folderId === req.params.id) {
          file.folderId = fallbackFolder.id;
        }
      });
      vault.folders.splice(idx, 1);
      saveVault(vault);
      res.json({ deletedId: req.params.id, reassignedTo: fallbackFolder.id });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/upload', upload.single('file'), async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'No file attached.' });
        return;
      }

      const useNeon = isNeonConfigured();
      const availableFolders = useNeon ? await neonRepo.getFolders() : loadVault().folders;
      const {
        name,
        folderId,
        description,
        accessPermission,
        requiredProductIds,
        thumbnailUrl,
        revision,
      } = req.body ?? {};

      const targetFolderId =
        typeof folderId === 'string' && availableFolders.some((f) => f.id === folderId)
          ? folderId
          : availableFolders[0]?.id ?? 'folder-systems';

      const folderObj = availableFolders.find((f) => f.id === targetFolderId);
      const parsedProducts = (() => {
        if (Array.isArray(requiredProductIds)) return requiredProductIds.map(String);
        if (typeof requiredProductIds === 'string' && requiredProductIds.trim()) {
          try {
            const parsed = JSON.parse(requiredProductIds);
            return Array.isArray(parsed) ? parsed.map(String) : [];
          } catch {
            return parseActiveProducts(requiredProductIds);
          }
        }
        return [];
      })();

      const permission: AccessPermission =
        accessPermission === 'view_only' ? 'view_only' : 'download';
      const resolvedThumb =
        typeof thumbnailUrl === 'string' && thumbnailUrl.trim()
          ? thumbnailUrl.trim()
          : folderObj?.coverUrl ?? '/src/assets/images/cover_notion_system_1795509775945.jpg';
      const resolvedRevision =
        typeof revision === 'string' && revision.trim() ? revision.trim() : '1.0';

      const cleanTitle =
        typeof name === 'string' && name.trim()
          ? name.trim()
          : req.file.originalname.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');

      const now = new Date().toISOString();
      const detectedMime =
        req.file.mimetype && req.file.mimetype !== 'application/octet-stream'
          ? req.file.mimetype
          : getMimeTypeFromFilename(req.file.originalname);

      const newFile: VaultFile = {
        id: `file-${crypto.randomUUID().slice(0, 8)}`,
        name: cleanTitle,
        originalFilename: req.file.originalname,
        folderId: targetFolderId,
        description:
          typeof description === 'string' && description.trim()
            ? description.trim()
            : 'Uploaded digital deliverable ready for member access.',
        category: detectCategory(detectedMime, req.file.originalname),
        mimeType: detectedMime,
        sizeBytes: req.file.size,
        thumbnailUrl: resolvedThumb,
        accessPermission: permission,
        requiredProductIds: parsedProducts,
        downloads: 0,
        views: 0,
        revision: resolvedRevision,
        createdAt: now,
        updatedAt: now,
        storedFilename: req.file.filename,
      };

      if (useNeon) {
        let blob: { mimeType: string; buffer: Buffer } | undefined;
        const diskPath = resolveUploadPath(req.file.filename);
        if (diskPath && req.file.size <= MAX_DB_BLOB_BYTES && fs.existsSync(diskPath)) {
          blob = { mimeType: detectedMime, buffer: fs.readFileSync(diskPath) };
        }
        const savedFile = await neonRepo.createSingleFile(newFile, blob);
        res.status(201).json({ mode: 'single', file: savedFile });
        return;
      }

      const vault = loadVault();
      vault.files.unshift(newFile);
      pushActivity(vault, {
        type: 'upload',
        fileId: newFile.id,
        fileName: newFile.name,
        actorLabel: 'Creator Admin',
      });
      saveVault(vault);
      res.status(201).json({ mode: 'single', file: newFile });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/upload-folder', upload.array('files', 100), async (req, res) => {
    try {
      const uploadedFiles = (req.files as Express.Multer.File[] | undefined) ?? [];
      if (uploadedFiles.length === 0) {
        res.status(400).json({ error: 'No files found in the selected folder.' });
        return;
      }

      const useNeon = isNeonConfigured();
      const availableFolders = useNeon ? await neonRepo.getFolders() : loadVault().folders;
      const {
        folderId,
        createNewFolder,
        newFolderName,
        description,
        accessPermission,
        requiredProductIds,
        thumbnailUrl,
        revision,
      } = req.body ?? {};

      const resolvedThumb =
        typeof thumbnailUrl === 'string' && thumbnailUrl.trim()
          ? thumbnailUrl.trim()
          : '/src/assets/images/cover_notion_system_1795509775945.jpg';

      let newFolderRecord: VaultFolder | undefined;
      let targetFolder: VaultFolder | undefined;

      if (createNewFolder === 'true' && typeof newFolderName === 'string' && newFolderName.trim()) {
        newFolderRecord = {
          id: `folder-${crypto.randomUUID().slice(0, 8)}`,
          name: newFolderName.trim(),
          description:
            typeof description === 'string' && description.trim()
              ? description.trim()
              : `Uploaded folder containing ${uploadedFiles.length} deliverables.`,
          coverUrl: resolvedThumb,
          sortOrder: availableFolders.length + 1,
          createdAt: new Date().toISOString(),
        };
        targetFolder = newFolderRecord;
      } else if (typeof folderId === 'string') {
        targetFolder = availableFolders.find((f) => f.id === folderId);
      }

      if (!targetFolder) {
        targetFolder = availableFolders[0];
      }

      const parsedProducts = (() => {
        if (Array.isArray(requiredProductIds)) return requiredProductIds.map(String);
        if (typeof requiredProductIds === 'string' && requiredProductIds.trim()) {
          try {
            const parsed = JSON.parse(requiredProductIds);
            return Array.isArray(parsed) ? parsed.map(String) : [];
          } catch {
            return parseActiveProducts(requiredProductIds);
          }
        }
        return [];
      })();

      const permission: AccessPermission =
        accessPermission === 'view_only' ? 'view_only' : 'download';
      const resolvedRevision =
        typeof revision === 'string' && revision.trim() ? revision.trim() : '1.0';
      const now = new Date().toISOString();

      const createdFiles: VaultFile[] = [];
      const blobEntries: Array<{ storedFilename: string; mimeType: string; buffer: Buffer }> = [];

      for (const item of uploadedFiles) {
        const baseName = path.basename(item.originalname);
        const diskPath = resolveUploadPath(item.filename);
        if (baseName === '.DS_Store' || baseName === 'Thumbs.db') {
          if (diskPath && fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
          continue;
        }

        const detectedMime =
          item.mimetype && item.mimetype !== 'application/octet-stream'
            ? item.mimetype
            : getMimeTypeFromFilename(baseName);
        const displayTitle = baseName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');

        const newFile: VaultFile = {
          id: `file-${crypto.randomUUID().slice(0, 8)}`,
          name: displayTitle || baseName,
          originalFilename: baseName,
          folderId: targetFolder.id,
          description:
            typeof description === 'string' && description.trim()
              ? description.trim()
              : `Uploaded inside ${targetFolder.name}.`,
          category: detectCategory(detectedMime, baseName),
          mimeType: detectedMime,
          sizeBytes: item.size,
          thumbnailUrl: resolvedThumb || targetFolder.coverUrl,
          accessPermission: permission,
          requiredProductIds: parsedProducts,
          downloads: 0,
          views: 0,
          revision: resolvedRevision,
          createdAt: now,
          updatedAt: now,
          storedFilename: item.filename,
        };

        createdFiles.push(newFile);
        if (useNeon && diskPath && item.size <= MAX_DB_BLOB_BYTES && fs.existsSync(diskPath)) {
          blobEntries.push({
            storedFilename: item.filename,
            mimeType: detectedMime,
            buffer: fs.readFileSync(diskPath),
          });
        }
      }

      if (createdFiles.length === 0) {
        res.status(400).json({ error: 'No valid deliverable files found inside the folder.' });
        return;
      }

      if (useNeon) {
        const batchResult = await neonRepo.createFolderUploadBatch({
          newFolder: newFolderRecord,
          targetFolderId: targetFolder.id,
          targetFolderName: targetFolder.name,
          files: createdFiles,
          blobs: blobEntries,
        });
        res.status(201).json({
          mode: 'folder',
          folder: batchResult.folder,
          count: batchResult.files.length,
          files: batchResult.files,
        });
        return;
      }

      const vault = loadVault();
      if (newFolderRecord) {
        vault.folders.push(newFolderRecord);
      }
      for (const file of [...createdFiles].reverse()) {
        vault.files.unshift(file);
      }
      pushActivity(vault, {
        type: 'upload',
        fileName: `${createdFiles.length} files into ${targetFolder.name}`,
        actorLabel: 'Creator Admin',
      });
      saveVault(vault);
      res.status(201).json({
        mode: 'folder',
        folder: targetFolder,
        count: createdFiles.length,
        files: createdFiles,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.patch('/api/files/:id', async (req, res) => {
    try {
      const {
        name,
        description,
        folderId,
        accessPermission,
        requiredProductIds,
        thumbnailUrl,
        revision,
      } = req.body ?? {};

      if (isNeonConfigured()) {
        const updated = await neonRepo.updateFile(req.params.id, {
          name,
          description,
          folderId,
          accessPermission,
          requiredProductIds,
          thumbnailUrl,
          revision,
        });
        res.json(updated);
        return;
      }

      const vault = loadVault();
      const file = vault.files.find((f) => f.id === req.params.id);
      if (!file) {
        res.status(404).json({ error: 'File not found.' });
        return;
      }

      if (typeof name === 'string' && name.trim()) file.name = name.trim();
      if (typeof description === 'string') file.description = description.trim();
      if (typeof folderId === 'string' && vault.folders.some((f) => f.id === folderId)) {
        file.folderId = folderId;
      }
      if (accessPermission === 'download' || accessPermission === 'view_only') {
        file.accessPermission = accessPermission;
      }
      if (Array.isArray(requiredProductIds)) {
        file.requiredProductIds = requiredProductIds.map(String);
      }
      if (typeof thumbnailUrl === 'string' && thumbnailUrl.trim()) {
        file.thumbnailUrl = thumbnailUrl.trim();
      }
      if (typeof revision === 'string' && revision.trim()) {
        file.revision = revision.trim();
      }
      file.updatedAt = new Date().toISOString();
      saveVault(vault);
      res.json(file);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.delete('/api/files/:id', async (req, res) => {
    try {
      let storedFilename: string;
      if (isNeonConfigured()) {
        const removed = await neonRepo.deleteFile(req.params.id);
        storedFilename = removed.storedFilename;
      } else {
        const vault = loadVault();
        const idx = vault.files.findIndex((f) => f.id === req.params.id);
        if (idx === -1) {
          res.status(404).json({ error: 'File not found.' });
          return;
        }
        const [removed] = vault.files.splice(idx, 1);
        storedFilename = removed.storedFilename;
        saveVault(vault);
      }

      const diskPath = resolveUploadPath(storedFilename);
      if (diskPath && fs.existsSync(diskPath) && !path.basename(diskPath).startsWith('seed-')) {
        fs.unlinkSync(diskPath);
      }
      res.json({ deletedId: req.params.id });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/files/:id/content', async (req, res) => {
    try {
      const useNeon = isNeonConfigured();
      const file = useNeon
        ? await neonRepo.getFileById(req.params.id)
        : loadVault().files.find((f) => f.id === req.params.id) ?? null;

      if (!file) {
        res.status(404).json({ error: 'File not found.' });
        return;
      }

      const isAdmin = req.query.mode === 'admin';
      const activeProducts = parseActiveProducts(req.query.activeProducts);
      if (!hasFileAccess(file, activeProducts, isAdmin)) {
        res.status(403).json({ error: 'Active product pass required to preview this file.' });
        return;
      }

      const diskPath = await resolveDiskFileWithNeonFallback(file);
      if (!diskPath) {
        res.status(404).json({ error: 'Stored file missing on disk.' });
        return;
      }

      if (req.query.track === '1') {
        const actorLabel = isAdmin ? 'Creator Admin' : 'Active Member';
        if (useNeon) {
          await neonRepo.recordFileView(file, actorLabel);
        } else {
          const vault = loadVault();
          const target = vault.files.find((f) => f.id === file.id);
          if (target) {
            target.views += 1;
            pushActivity(vault, {
              type: 'preview',
              fileId: target.id,
              fileName: target.name,
              actorLabel,
            });
            saveVault(vault);
          }
        }
      }

      res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${sanitizeHeaderFilename(file.originalFilename)}"`,
      );
      res.sendFile(diskPath);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/files/:id/download', async (req, res) => {
    try {
      const useNeon = isNeonConfigured();
      const file = useNeon
        ? await neonRepo.getFileById(req.params.id)
        : loadVault().files.find((f) => f.id === req.params.id) ?? null;

      if (!file) {
        res.status(404).json({ error: 'File not found.' });
        return;
      }

      const isAdmin = req.query.mode === 'admin';
      const activeProducts = parseActiveProducts(req.query.activeProducts);

      if (!hasFileAccess(file, activeProducts, isAdmin)) {
        res.status(403).json({ error: 'Product pass required to download this file.' });
        return;
      }

      if (!isAdmin && file.accessPermission === 'view_only') {
        res.status(403).json({ error: 'Creator has restricted this file to preview-only mode.' });
        return;
      }

      const diskPath = await resolveDiskFileWithNeonFallback(file);
      if (!diskPath) {
        res.status(404).json({ error: 'Stored file missing on disk.' });
        return;
      }

      const actorLabel = isAdmin ? 'Creator Admin' : 'Active Member';
      if (useNeon) {
        await neonRepo.recordFileDownload(file, actorLabel);
      } else {
        const vault = loadVault();
        const target = vault.files.find((f) => f.id === file.id);
        if (target) {
          target.downloads += 1;
          pushActivity(vault, {
            type: 'download',
            fileId: target.id,
            fileName: target.name,
            actorLabel,
          });
          saveVault(vault);
        }
      }

      res.download(diskPath, sanitizeHeaderFilename(file.originalFilename));
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/products', async (req, res) => {
    try {
      const { name, priceLabel, billingCycle, description, coverUrl, attachedFileIds } =
        req.body ?? {};
      if (typeof name !== 'string' || !name.trim()) {
        res.status(400).json({ error: 'Product name is required.' });
        return;
      }

      if (isNeonConfigured()) {
        const product = await neonRepo.createProduct({
          name,
          priceLabel,
          billingCycle,
          description,
          coverUrl,
          attachedFileIds: Array.isArray(attachedFileIds)
            ? attachedFileIds.map(String)
            : undefined,
        });
        res.status(201).json(product);
        return;
      }

      const vault = loadVault();
      const product: ProductTier = {
        id: `prod-${crypto.randomUUID().slice(0, 8)}`,
        name: name.trim(),
        priceLabel: typeof priceLabel === 'string' && priceLabel.trim() ? priceLabel.trim() : '$19',
        billingCycle:
          typeof billingCycle === 'string' && billingCycle.trim()
            ? billingCycle.trim()
            : 'one-time',
        description:
          typeof description === 'string'
            ? description.trim()
            : 'Grants member access to linked vault deliverables.',
        memberCount: 0,
        coverUrl:
          typeof coverUrl === 'string' && coverUrl.trim()
            ? coverUrl.trim()
            : '/src/assets/images/cover_notion_system_1795509775945.jpg',
      };
      vault.products.push(product);
      if (Array.isArray(attachedFileIds)) {
        attachedFileIds.forEach((fid) => {
          const file = vault.files.find((f) => f.id === fid);
          if (file && !file.requiredProductIds.includes(product.id)) {
            file.requiredProductIds.push(product.id);
          }
        });
      }
      saveVault(vault);
      res.status(201).json(product);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.patch('/api/products/:id', async (req, res) => {
    try {
      const { name, priceLabel, billingCycle, description, coverUrl } = req.body ?? {};

      if (isNeonConfigured()) {
        const updated = await neonRepo.updateProduct(req.params.id, {
          name,
          priceLabel,
          billingCycle,
          description,
          coverUrl,
        });
        res.json(updated);
        return;
      }

      const vault = loadVault();
      const product = vault.products.find((p) => p.id === req.params.id);
      if (!product) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      if (typeof name === 'string' && name.trim()) product.name = name.trim();
      if (typeof priceLabel === 'string' && priceLabel.trim()) product.priceLabel = priceLabel.trim();
      if (typeof billingCycle === 'string' && billingCycle.trim())
        product.billingCycle = billingCycle.trim();
      if (typeof description === 'string') product.description = description.trim();
      if (typeof coverUrl === 'string' && coverUrl.trim()) product.coverUrl = coverUrl.trim();
      saveVault(vault);
      res.json(product);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.delete('/api/products/:id', async (req, res) => {
    try {
      if (isNeonConfigured()) {
        const result = await neonRepo.deleteProduct(req.params.id);
        res.json(result);
        return;
      }

      const vault = loadVault();
      const product = vault.products.find((p) => p.id === req.params.id);
      if (!product) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      if (product.isDefaultFree) {
        res.status(400).json({ error: 'Default starter pass cannot be deleted.' });
        return;
      }
      vault.products = vault.products.filter((p) => p.id !== req.params.id);
      vault.files.forEach((f) => {
        f.requiredProductIds = f.requiredProductIds.filter((id) => id !== req.params.id);
      });
      saveVault(vault);
      res.json({ deletedId: req.params.id });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/orders', async (req, res) => {
    try {
      const { productId, customerName, customerEmail, source } = req.body ?? {};
      if (typeof productId !== 'string' || !productId.trim()) {
        res.status(400).json({ error: 'Product ID is required.' });
        return;
      }

      if (isNeonConfigured()) {
        const order = await neonRepo.createOrder({
          productId,
          customerName,
          customerEmail,
          source,
        });
        res.status(201).json(order);
        return;
      }

      const vault = loadVault();
      const product = vault.products.find((p) => p.id === productId);
      if (!product) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      const numericPrice = Number(product.priceLabel.replace(/[^0-9.]/g, '')) || 0;
      const order: OrderRecord = {
        id: `ord-${crypto.randomUUID().slice(0, 8)}`,
        productId: product.id,
        productName: product.name,
        customerName:
          typeof customerName === 'string' && customerName.trim()
            ? customerName.trim()
            : 'Whop Buyer',
        customerEmail:
          typeof customerEmail === 'string' && customerEmail.trim()
            ? customerEmail.trim()
            : 'buyer@example.com',
        amountCents: Math.round(numericPrice * 100),
        priceLabel: product.priceLabel,
        status: 'paid',
        source: source === 'checkout_link' ? 'checkout_link' : 'whop_store',
        createdAt: new Date().toISOString(),
      };
      vault.orders.unshift(order);
      product.memberCount += 1;
      pushActivity(vault, {
        type: 'access_grant',
        fileName: product.name,
        actorLabel: `${order.customerName} (${order.priceLabel})`,
      });
      saveVault(vault);
      res.status(201).json(order);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/access/grant', async (req, res) => {
    try {
      const { productId } = req.body ?? {};
      if (typeof productId !== 'string' || !productId.trim()) {
        res.status(400).json({ error: 'Product ID is required.' });
        return;
      }

      if (isNeonConfigured()) {
        const product = await neonRepo.grantAccess(productId);
        res.json(product);
        return;
      }

      const vault = loadVault();
      const product = vault.products.find((p) => p.id === productId);
      if (!product) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      product.memberCount += 1;
      const numericPrice = Number(product.priceLabel.replace(/[^0-9.]/g, '')) || 0;
      if (!product.isDefaultFree && numericPrice > 0) {
        vault.orders.unshift({
          id: `ord-${crypto.randomUUID().slice(0, 8)}`,
          productId: product.id,
          productName: product.name,
          customerName: 'Vault Member',
          customerEmail: 'member@savevault.app',
          amountCents: Math.round(numericPrice * 100),
          priceLabel: product.priceLabel,
          status: 'paid',
          source: 'whop_store',
          createdAt: new Date().toISOString(),
        });
      }
      pushActivity(vault, {
        type: 'access_grant',
        fileName: product.name,
        actorLabel: 'Member Checkout',
      });
      saveVault(vault);
      res.json(product);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vitePromise = createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
    vitePromise.catch((err) => {
      console.error('Failed to initialize Vite middleware:', err);
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Save Vault server running on http://0.0.0.0:${PORT}`);
  });

  httpServer.on('error', (err) => {
    console.error('HTTP server error:', err);
    process.exit(1);
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
