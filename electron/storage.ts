import fs from 'node:fs';
import path from 'node:path';
import { sanitizePersistedData } from '../src/shared/backup';
import { createDefaultPersistedData } from '../src/shared/defaults';
import type { PersistedAppData } from '../src/shared/types';

export class ElectronDataStore {
  private readonly filePath: string;

  constructor(userDataDir: string) {
    this.filePath = path.join(userDataDir, 'am-reminder-v2-data.json');
  }

  public load(): PersistedAppData {
    try {
      if (!fs.existsSync(this.filePath)) {
        return createDefaultPersistedData();
      }
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      return sanitizePersistedData(JSON.parse(raw));
    } catch {
      return createDefaultPersistedData();
    }
  }

  public save(data: PersistedAppData): void {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmpPath, this.filePath);
  }

  public reset(): PersistedAppData {
    const fresh = createDefaultPersistedData();
    this.save(fresh);
    return fresh;
  }
}
