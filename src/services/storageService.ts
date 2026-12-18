/**
 * Local-first persistence. Every persisted Zustand store uses a localStorage key starting with "bdc:".
 * Export = one JSON file with all of them; Import = validate, replace, reload.
 */
export const PREFIX = "bdc:";
export const BACKUP_FORMAT = "black-desert-companion-backup";

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: 1;
  exportedAt: string;
  data: Record<string, unknown>;
}

export function exportAll(): Backup {
  const data: Record<string, unknown> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (!k.startsWith(PREFIX)) continue;
    try {
      data[k] = JSON.parse(localStorage.getItem(k)!);
    } catch {
      data[k] = localStorage.getItem(k);
    }
  }
  return { format: BACKUP_FORMAT, version: 1, exportedAt: new Date().toISOString(), data };
}

export function downloadJson(filename: string, obj: unknown) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function pickJsonFile(): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "application/json,.json";
    inp.onchange = async () => {
      const f = inp.files?.[0];
      if (!f) return reject(new Error("No file chosen"));
      try {
        resolve(JSON.parse(await f.text()));
      } catch (e) {
        reject(new Error("Not a valid JSON file"));
      }
    };
    inp.click();
  });
}

export function importAll(obj: unknown, mode: "replace" | "merge" = "replace"): number {
  const b = obj as Backup;
  if (!b || b.format !== BACKUP_FORMAT || typeof b.data !== "object") throw new Error("This is not a Black Desert Companion backup file");
  if (mode === "replace") {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (k.startsWith(PREFIX)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  }
  let n = 0;
  for (const [k, v] of Object.entries(b.data)) {
    if (!k.startsWith(PREFIX)) continue;
    localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
    n++;
  }
  return n;
}

export function resetAll() {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (k.startsWith(PREFIX)) keys.push(k);
  }
  keys.forEach((k) => localStorage.removeItem(k));
}

export function storageBytes(): number {
  let n = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (k.startsWith(PREFIX)) n += k.length + (localStorage.getItem(k)?.length ?? 0);
  }
  return n * 2;
}
