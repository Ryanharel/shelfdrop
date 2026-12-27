/**
 * Mobile-safe batch resilience helpers:
 * 1. Screen WakeLock (keeps iOS/Android screen awake during large multi-photo batches)
 * 2. IndexedDB Draft Queue (persists prepared photos locally so interrupted uploads can resume with 1 tap)
 */

const DB_NAME = "shelfdrop_batch_recovery_v1";
const STORE_NAME = "pending_photos";

export interface QueuedPhotoItem {
  id: string;
  name: string;
  type: string;
  blob: Blob;
  savedAt: number;
}

type WakeLockSentinelLike = {
  released?: boolean;
  release: () => Promise<void>;
};

let activeWakeLock: WakeLockSentinelLike | null = null;

export async function acquireScreenWakeLock(): Promise<boolean> {
  try {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock?.request) return false;
    activeWakeLock = await nav.wakeLock.request("screen");
    return true;
  } catch {
    return false;
  }
}

export async function releaseScreenWakeLock(): Promise<void> {
  try {
    if (activeWakeLock && !activeWakeLock.released) {
      await activeWakeLock.release();
    }
  } catch {
    // ignore
  } finally {
    activeWakeLock = null;
  }
}

function openDraftDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB open error"));
  });
}

export async function persistBatchQueue(items: { id: string; file: File }[]): Promise<void> {
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const now = Date.now();
      for (const it of items) {
        const rec: QueuedPhotoItem = {
          id: it.id,
          name: it.file.name,
          type: it.file.type || "image/jpeg",
          blob: it.file,
          savedAt: now,
        };
        store.put(rec);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Non-fatal on restricted private browsing
  }
}

export async function removeBatchQueueItem(id: string): Promise<void> {
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function clearBatchQueue(): Promise<void> {
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function loadInterruptedBatch(): Promise<QueuedPhotoItem[]> {
  try {
    const db = await openDraftDb();
    const items = await new Promise<QueuedPhotoItem[]>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as QueuedPhotoItem[]) || []);
      req.onerror = () => resolve([]);
    });
    db.close();
    // Ignore stale drafts older than 48 hours
    const cutoff = Date.now() - 48 * 60 * 60 * 1000;
    return items.filter((it) => it.savedAt >= cutoff);
  } catch {
    return [];
  }
}

export function queuedItemsToFiles(items: QueuedPhotoItem[]): File[] {
  return items.map(
    (it) => new File([it.blob], it.name, { type: it.type || "image/jpeg", lastModified: it.savedAt })
  );
}
