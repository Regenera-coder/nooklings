/**
 * One save interface for the whole client. Progress is written to the browser; cloud save (cloud.ts) copies it from there.
 */
export interface SaveStore {
  load(): string | null;
  save(text: string): void;
  clear(): void;
}

/** Extra copies kept beside the save, so a save that cannot be read is never the end of it. */
export interface SaveCopies {
  /** The last save that opened without trouble. */
  lastGood(): string | null;
  keepGood(text: string): void;
  /** A save this version could not read, put aside untouched. */
  setAside(text: string): void;
  aside(): string | null;
  dropAside(): void;
}

/** Wraps a save store and reports every write, so cloud save knows the browser save changed. */
export class WatchedSaveStore implements SaveStore {
  onSave: (() => void) | null = null;

  constructor(private readonly inner: SaveStore) {}

  load(): string | null {
    return this.inner.load();
  }

  save(text: string): void {
    this.inner.save(text);
    this.onSave?.();
  }

  clear(): void {
    this.inner.clear();
  }
}

/** A Series 2 preview build keeps its own save, so trying it out can never touch the real one. */
const KEY = import.meta.env.VITE_SERIES2 === '1' ? 'nooklings.save:series2-preview' : 'nooklings.save';

export class LocalSaveStore implements SaveStore, SaveCopies {
  private memory: string | null = null;
  /** The last write did not go through (storage full or blocked): memory is newer than what is stored. */
  private failing = false;
  /** Called once when progress can no longer be written to this device. */
  onTrouble: (() => void) | null = null;

  /** Progress is not reaching this device's storage right now. */
  get inTrouble(): boolean {
    return this.failing;
  }

  load(): string | null {
    if (this.failing) return this.memory;
    return this.read(KEY) ?? this.memory;
  }

  save(text: string): void {
    this.memory = text;
    const ok = this.write(KEY, text);
    if (!ok && !this.failing) this.onTrouble?.();
    this.failing = !ok;
  }

  clear(): void {
    this.memory = null;
    this.failing = false;
    this.remove(KEY);
  }

  lastGood(): string | null {
    return this.read(`${KEY}.good`);
  }

  keepGood(text: string): void {
    this.write(`${KEY}.good`, text);
  }

  setAside(text: string): void {
    this.write(`${KEY}.aside`, text);
  }

  aside(): string | null {
    return this.read(`${KEY}.aside`);
  }

  dropAside(): void {
    this.remove(`${KEY}.aside`);
  }

  private read(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private write(key: string, text: string): boolean {
    try {
      window.localStorage.setItem(key, text);
      return true;
    } catch {
      return false;
    }
  }

  private remove(key: string): void {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}
