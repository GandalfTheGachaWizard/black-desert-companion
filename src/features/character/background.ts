import { registerBackground } from "@/app/background";
import { useCharacter } from "./store";
import { syncAll } from "./derived";

/** Auto re-sync of Garmoth characters: once at app launch (toggle on the Character Planner), then every 6 hours. */
registerBackground("character-sync", 6 * 3600_000, async () => {
  const st = useCharacter.getState();
  if (!st.autoSync || !st.characters.some((c) => c.source === "garmoth")) return;
  await syncAll(false);
});
