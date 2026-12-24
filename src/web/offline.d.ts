// The shapes the website uses from offline.js (plain JavaScript, tested in tests/offline.test.js).
export interface Store { get(shelf: string, key: string): Promise<any>; all(shelf: string): Promise<any[]>; keys(shelf: string): Promise<string[]>; put(shelf: string, key: string, value: unknown): Promise<void>; del(shelf: string, key: string): Promise<void>; empty(shelf: string): Promise<void> }
export const PRIVATE: Set<string>;
export function idbStore(name?: string): Store | null;
export function memoryStore(): Store;
export function wipe(store: Store, o?: { unsentToo?: boolean }): Promise<void>;
export function rememberPerson(store: Store, uid: string, person: object, now?: number): Promise<void>;
export function lastPerson(store: Store, now?: number): Promise<Record<string, unknown> | null>;
export function offlineDb<T extends object>(raw: T, o: { store: Store; uid: string; online?: () => boolean; wait?: number; slow?: number; patience?: number; later?: (f: () => void) => unknown; now?: () => number }): T & { offline: { close(): void } };
