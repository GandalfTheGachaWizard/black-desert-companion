import { createJSONStorage, persist, type PersistOptions } from "zustand/middleware";
import { PREFIX } from "@/services/storageService";

/** Persist a store to localStorage under "bdc:<name>" (picked up by Export/Import in Settings). */
export function persisted<T>(name: string, version = 1, extra: Partial<PersistOptions<T>> = {}) {
  return (fn: Parameters<typeof persist<T>>[0]) =>
    persist<T>(fn, { name: PREFIX + name, version, storage: createJSONStorage(() => localStorage), ...extra } as PersistOptions<T>);
}
