import { useEffect } from "react";
import { create } from "zustand";
import { useSettings } from "@/store/settings";
import { loadBuffs, loadDb } from "./garmoth";
import type { BuffDef, Db } from "./logic";

/** Garmoth item/socket/buff tables shared by the page, the gear ring and the dashboard (loaded once per session). */
interface GarmothData {
  db: (Db & { fetchedAt: number; stale: boolean }) | null;
  buffs: Map<number, BuffDef> | null;
  loading: boolean;
  error: string | null;
}
export const useGarmothData = create<GarmothData>()(() => ({ db: null, buffs: null, loading: false, error: null }));

export async function ensureGarmoth(force = false) {
  const s = useGarmothData.getState();
  if ((s.loading || (s.db && s.buffs)) && !force) return;
  useGarmothData.setState({ loading: true, error: null });
  const region = useSettings.getState().region;
  try {
    const [db, buffs] = await Promise.all([loadDb(region, force), loadBuffs(region, force)]);
    useGarmothData.setState({ db, buffs, loading: false });
  } catch (e) {
    useGarmothData.setState({ loading: false, error: `Garmoth item data: ${e instanceof Error ? e.message : String(e)}` });
  }
}

export function useGarmoth() {
  const st = useGarmothData();
  useEffect(() => void ensureGarmoth(), []);
  return { ...st, reload: () => void ensureGarmoth(true) };
}
