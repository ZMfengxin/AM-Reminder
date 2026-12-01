import type { CustomSoundMeta } from '../shared/types';

const DB_NAME = 'am_reminder_v2_audio';
const DB_VERSION = 1;
const STORE_NAME = 'sounds';

interface StoredAudioRecord {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: number;
  blob: Blob;
}

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `snd_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `snd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export class AudioStore {
  public async list(): Promise<CustomSoundMeta[]> {
    if (window.electronAPI) {
      return window.electronAPI.listCustomSounds();
    }
    const db = await openAudioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const records = (req.result as StoredAudioRecord[]) || [];
        resolve(
          records.map(({ id, name, mimeType, size, createdAt }) => ({
            id,
            name,
            mimeType,
            size,
            createdAt,
          })),
        );
      };
      req.onerror = () => reject(req.error);
    });
  }

  public async save(file: File): Promise<CustomSoundMeta> {
    const cleanName = file.name.replace(/\.[^/.]+$/, '').slice(0, 40) || '自定义提示音';
    const mimeType = file.type || 'audio/mpeg';

    if (window.electronAPI) {
      const buffer = await file.arrayBuffer();
      return window.electronAPI.saveCustomSound(cleanName, mimeType, new Uint8Array(buffer));
    }

    const db = await openAudioDb();
    const record: StoredAudioRecord = {
      id: makeId(),
      name: cleanName,
      mimeType,
      size: file.size,
      createdAt: Date.now(),
      blob: file,
    };

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () =>
        resolve({
          id: record.id,
          name: record.name,
          mimeType: record.mimeType,
          size: record.size,
          createdAt: record.createdAt,
        });
      tx.onerror = () => reject(tx.error);
    });
  }

  public async loadPlayableUrl(id: string): Promise<string | null> {
    if (window.electronAPI) {
      const payload = await window.electronAPI.readCustomSound(id);
      if (!payload) return null;
      const copy = new Uint8Array(payload.bytes.byteLength);
      copy.set(payload.bytes);
      const blob = new Blob([copy.buffer], { type: payload.mimeType || 'audio/mpeg' });
      return URL.createObjectURL(blob);
    }

    const db = await openAudioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        const rec = req.result as StoredAudioRecord | undefined;
        resolve(rec ? URL.createObjectURL(rec.blob) : null);
      };
      req.onerror = () => reject(req.error);
    });
  }

  public async remove(id: string): Promise<void> {
    if (window.electronAPI) {
      await window.electronAPI.deleteCustomSound(id);
      return;
    }
    const db = await openAudioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async clearAll(): Promise<void> {
    if (window.electronAPI) {
      await window.electronAPI.clearCustomSounds();
      return;
    }
    const db = await openAudioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
