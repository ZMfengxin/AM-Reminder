import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { CustomSoundMeta } from '../src/shared/types';

interface StoredMeta extends CustomSoundMeta {
  fileName: string;
}

export class ElectronSoundStore {
  private readonly baseDir: string;
  private readonly indexPath: string;

  constructor(userDataDir: string) {
    this.baseDir = path.join(userDataDir, 'custom-sounds-v2');
    this.indexPath = path.join(this.baseDir, 'index.json');
  }

  public list(): CustomSoundMeta[] {
    return this.readIndex().map(({ id, name, mimeType, size, createdAt }) => ({
      id,
      name,
      mimeType,
      size,
      createdAt,
    }));
  }

  public save(name: string, mimeType: string, bytes: Uint8Array): CustomSoundMeta {
    fs.mkdirSync(this.baseDir, { recursive: true });
    const id = `snd_${crypto.randomBytes(4).toString('hex')}`;
    const ext = this.extensionForMime(mimeType);
    const fileName = `${id}${ext}`;
    fs.writeFileSync(path.join(this.baseDir, fileName), Buffer.from(bytes));

    const item: StoredMeta = {
      id,
      name: name.trim().slice(0, 40) || '自定义提示音',
      mimeType: mimeType || 'audio/mpeg',
      size: bytes.byteLength,
      createdAt: Date.now(),
      fileName,
    };

    const next = [...this.readIndex(), item];
    this.writeIndex(next);
    return {
      id: item.id,
      name: item.name,
      mimeType: item.mimeType,
      size: item.size,
      createdAt: item.createdAt,
    };
  }

  public read(id: string): { mimeType: string; bytes: Uint8Array } | null {
    const item = this.readIndex().find((s) => s.id === id);
    if (!item) return null;
    const fullPath = path.join(this.baseDir, item.fileName);
    if (!fs.existsSync(fullPath)) return null;
    const buf = fs.readFileSync(fullPath);
    return {
      mimeType: item.mimeType,
      bytes: new Uint8Array(buf),
    };
  }

  public remove(id: string): void {
    const list = this.readIndex();
    const target = list.find((s) => s.id === id);
    if (target) {
      const fullPath = path.join(this.baseDir, target.fileName);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    }
    this.writeIndex(list.filter((s) => s.id !== id));
  }

  public clearAll(): void {
    if (fs.existsSync(this.baseDir)) {
      fs.rmSync(this.baseDir, { recursive: true, force: true });
    }
  }

  private readIndex(): StoredMeta[] {
    try {
      if (!fs.existsSync(this.indexPath)) return [];
      const parsed = JSON.parse(fs.readFileSync(this.indexPath, 'utf-8'));
      return Array.isArray(parsed) ? (parsed as StoredMeta[]) : [];
    } catch {
      return [];
    }
  }

  private writeIndex(items: StoredMeta[]): void {
    fs.mkdirSync(this.baseDir, { recursive: true });
    fs.writeFileSync(this.indexPath, JSON.stringify(items, null, 2), 'utf-8');
  }

  private extensionForMime(mime: string): string {
    if (mime.includes('wav')) return '.wav';
    if (mime.includes('ogg')) return '.ogg';
    if (mime.includes('aac') || mime.includes('mp4') || mime.includes('m4a')) return '.m4a';
    return '.mp3';
  }
}
