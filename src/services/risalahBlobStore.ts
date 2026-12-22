// src/services/risalahBlobStore.ts
// Circle-isolated IndexedDB binary storage for uploaded Step files and compiled Full Version artifacts.
// Ensures real PDF/PPT bytes remain available for compilation, preview, and download across page refreshes.

const DB_NAME = 'aicon_2027_risalah_blobs_v1';
const DB_VERSION = 1;
const STORE_EVIDENCE = 'evidence_blobs';
const STORE_COMPILED = 'compiled_full_versions';

export interface StoredEvidenceBlobRecord {
  key: string; // `${participationId}::${evidenceId}`
  participationId: string;
  evidenceId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  buffer: ArrayBuffer;
  savedAt: string;
}

export interface StoredCompiledBlobRecord {
  key: string; // `${participationId}::${fullVersionId}`
  participationId: string;
  fullVersionId: string;
  versionTag: string;
  format: 'PDF' | 'ZIP';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number | null;
  includedSteps: number[];
  missingSteps: number[];
  warnings: string[];
  buffer: ArrayBuffer;
  compiledAt: string;
}

// In-memory fallback for environments where IndexedDB is unavailable (e.g., private mode / tests)
const memoryEvidenceMap = new Map<string, StoredEvidenceBlobRecord>();
const memoryCompiledMap = new Map<string, StoredCompiledBlobRecord>();

function buildKey(participationId: string, itemId: string): string {
  return `${String(participationId).trim()}::${String(itemId).trim()}`;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openBlobDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_EVIDENCE)) {
          db.createObjectStore(STORE_EVIDENCE, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_COMPILED)) {
          db.createObjectStore(STORE_COMPILED, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export async function saveEvidenceBlob(params: {
  participationId: string;
  evidenceId: string;
  file: Blob;
  fileName: string;
  mimeType?: string;
}): Promise<void> {
  const { participationId, evidenceId, file, fileName, mimeType } = params;
  const buffer = await file.arrayBuffer();
  const record: StoredEvidenceBlobRecord = {
    key: buildKey(participationId, evidenceId),
    participationId,
    evidenceId,
    fileName,
    mimeType: mimeType || file.type || 'application/octet-stream',
    sizeBytes: buffer.byteLength,
    buffer,
    savedAt: new Date().toISOString()
  };

  memoryEvidenceMap.set(record.key, record);

  const db = await openBlobDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_EVIDENCE, 'readwrite');
      tx.objectStore(STORE_EVIDENCE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getEvidenceBlob(
  participationId: string,
  evidenceId: string
): Promise<StoredEvidenceBlobRecord | null> {
  const key = buildKey(participationId, evidenceId);
  const mem = memoryEvidenceMap.get(key);
  if (mem) return mem;

  const db = await openBlobDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_EVIDENCE, 'readonly');
      const req = tx.objectStore(STORE_EVIDENCE).get(key);
      req.onsuccess = () => {
        const res = req.result as StoredEvidenceBlobRecord | undefined;
        if (res && res.participationId === participationId) {
          memoryEvidenceMap.set(key, res);
          resolve(res);
          return;
        }
        resolve(null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveCompiledFullVersionBlob(
  record: Omit<StoredCompiledBlobRecord, 'key'>
): Promise<void> {
  const fullRecord: StoredCompiledBlobRecord = {
    ...record,
    key: buildKey(record.participationId, record.fullVersionId)
  };
  memoryCompiledMap.set(fullRecord.key, fullRecord);

  const db = await openBlobDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_COMPILED, 'readwrite');
      tx.objectStore(STORE_COMPILED).put(fullRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getCompiledFullVersionBlob(
  participationId: string,
  fullVersionId: string
): Promise<StoredCompiledBlobRecord | null> {
  const key = buildKey(participationId, fullVersionId);
  const mem = memoryCompiledMap.get(key);
  if (mem) return mem;

  const db = await openBlobDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_COMPILED, 'readonly');
      const req = tx.objectStore(STORE_COMPILED).get(key);
      req.onsuccess = () => {
        const res = req.result as StoredCompiledBlobRecord | undefined;
        if (res && res.participationId === participationId) {
          memoryCompiledMap.set(key, res);
          resolve(res);
          return;
        }
        resolve(null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}
