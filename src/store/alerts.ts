import { create } from "zustand";
import { persisted } from "./persist";

export interface Alert {
  id: string;
  kind: "boss" | "market" | "routine" | "buff" | "system";
  title: string;
  body: string;
  at: number; // epoch ms
  read: boolean;
}

interface AlertsState {
  items: Alert[];
  push: (a: Omit<Alert, "id" | "at" | "read">) => void;
  markAllRead: () => void;
  remove: (id: string) => void;
  clear: () => void;
}

export const useAlerts = create<AlertsState>()(
  persisted<AlertsState>("alerts")((set) => ({
    items: [],
    push: (a) =>
      set((s) => ({ items: [{ ...a, id: crypto.randomUUID(), at: Date.now(), read: false }, ...s.items].slice(0, 100) })),
    markAllRead: () => set((s) => ({ items: s.items.map((i) => ({ ...i, read: true })) })),
    remove: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
    clear: () => set({ items: [] }),
  })),
);
