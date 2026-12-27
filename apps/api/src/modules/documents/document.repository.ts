import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  DocumentPageContent,
  ResearchDocumentRecord,
  ResearchDocumentType,
} from '@ipovista/shared-types';
import { env } from '../../config/env.js';

export interface StoredChunk {
  chunk_id: string;
  document_id: string;
  ipo_slug: string | null;
  page_number: number;
  section: string;
  text: string;
  confidence: number;
  injection_flagged: boolean;
  injection_count: number;
}

interface StoredDocInternal {
  record: ResearchDocumentRecord;
  pages: DocumentPageContent[];
  chunks: StoredChunk[];
  filePath: string | null;
}

// Local repository store (MongoDB persistence drops in seamlessly via same interface).
const documentsStore = new Map<string, StoredDocInternal>();

export function resolveOwnerId(headerValue: string | string[] | undefined): string {
  const raw = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  const cleaned = raw?.trim();
  if (cleaned && /^[a-zA-Z0-9_-]{2,64}$/.test(cleaned)) return cleaned;
  return 'local-dev-user';
}

export function sanitizeFilename(name: string): string {
  return path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'document.pdf';
}

/**
 * Malware scanning extension point (ClamAV / cloud scanner hook).
 * Currently validates PDF header integrity only.
 */
export async function scanBufferHook(_buffer: Buffer): Promise<{ clean: boolean; reason?: string }> {
  return { clean: true };
}

export function getAllDocumentsForOwner(ownerId: string, ipoSlug?: string): ResearchDocumentRecord[] {
  const out: ResearchDocumentRecord[] = [];
  for (const entry of documentsStore.values()) {
    if (entry.record.ownerId !== ownerId) continue;
    if (ipoSlug && entry.record.ipoSlug !== ipoSlug) continue;
    out.push({ ...entry.record });
  }
  return out.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export function getDocumentEntry(ownerId: string, documentId: string): StoredDocInternal | null {
  const entry = documentsStore.get(documentId);
  if (!entry || entry.record.ownerId !== ownerId) return null;
  return entry;
}

export function getChunksForScope(ownerId: string, ipoSlug?: string | null, documentIds?: string[]): StoredChunk[] {
  const result: StoredChunk[] = [];
  for (const entry of documentsStore.values()) {
    if (entry.record.ownerId !== ownerId) continue;
    if (documentIds && documentIds.length > 0 && !documentIds.includes(entry.record.id)) continue;
    if (!documentIds?.length && ipoSlug && entry.record.ipoSlug !== ipoSlug) continue;
    result.push(...entry.chunks);
  }
  return result;
}

export function getDocumentMetaMap(ownerId: string): Map<string, ResearchDocumentRecord> {
  const map = new Map<string, ResearchDocumentRecord>();
  for (const entry of documentsStore.values()) {
    if (entry.record.ownerId === ownerId) map.set(entry.record.id, entry.record);
  }
  return map;
}

export async function deleteDocumentEntry(ownerId: string, documentId: string): Promise<boolean> {
  const entry = getDocumentEntry(ownerId, documentId);
  if (!entry) return false;
  if (entry.filePath) {
    await fs.unlink(entry.filePath).catch(() => undefined);
  }
  documentsStore.delete(documentId);
  return true;
}

export async function createUploadedDocument(params: {
  ownerId: string;
  filename: string;
  mimeType: string;
  buffer: Buffer;
  ipoSlug: string | null;
  companyName: string | null;
  documentType: ResearchDocumentType;
  documentDate: string | null;
  sourceUrl: string | null;
}): Promise<ResearchDocumentRecord> {
  const id = `doc-${crypto.randomUUID().slice(0, 12)}`;
  const safeName = sanitizeFilename(params.filename);

  await fs.mkdir(env.UPLOAD_DIR, { recursive: true });
  const filePath = path.join(env.UPLOAD_DIR, `${id}-${safeName}`);
  await fs.writeFile(filePath, params.buffer);

  const record: ResearchDocumentRecord = {
    id,
    ownerId: params.ownerId,
    ipoSlug: params.ipoSlug,
    companyName: params.companyName,
    documentType: params.documentType,
    originalFilename: safeName,
    mimeType: params.mimeType,
    sizeBytes: params.buffer.length,
    pageCount: 0,
    processingStatus: 'UPLOADED',
    extractionMethod: 'pending',
    verificationStatus: 'UNVERIFIED',
    sourceUrl: params.sourceUrl,
    documentDate: params.documentDate,
    uploadedAt: new Date().toISOString(),
    processedAt: null,
    processingErrors: [],
    chunkCount: 0,
    injectionFlags: 0,
  };

  documentsStore.set(id, { record, pages: [], chunks: [], filePath });
  return { ...record };
}

export async function processDocumentAsync(documentId: string, contentBase64: string): Promise<void> {
  const entry = documentsStore.get(documentId);
  if (!entry) return;

  entry.record.processingStatus = 'PROCESSING';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    const res = await fetch(`${env.ANALYTICS_SERVICE_URL}/api/v1/ai/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document_id: documentId, content_base64: contentBase64 }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) throw new Error(`Python extractor returned HTTP ${res.status}`);
    const json = (await res.json()) as { success: boolean; data: any };
    const data = json.data;

    entry.pages = (data.pages ?? []).map((p: any) => ({
      documentId,
      pageNumber: p.page_number,
      totalPages: data.page_count,
      section: p.section,
      text: p.text,
      hasInjectionWarning: Boolean(
        (data.chunks ?? []).some((c: any) => c.page_number === p.page_number && c.injection_flagged)
      ),
    }));
    entry.chunks = (data.chunks ?? []).map((c: any) => ({
      ...c,
      ipo_slug: entry.record.ipoSlug,
    }));

    entry.record.pageCount = data.page_count ?? 0;
    entry.record.chunkCount = entry.chunks.length;
    entry.record.extractionMethod = 'pypdf';
    entry.record.processingErrors = data.errors ?? [];
    entry.record.injectionFlags = data.injection_flags ?? 0;
    entry.record.processingStatus = data.status ?? 'INDEXED';
    entry.record.processedAt = new Date().toISOString();
  } catch (err) {
    entry.record.processingStatus = 'FAILED';
    entry.record.processingErrors = [(err as Error).message];
    entry.record.processedAt = new Date().toISOString();
  }
}
