import { useEffect, useState, type ReactNode } from "react";
import { Bell, BookOpen, Bug, Coffee, Copy, Database, Download, HardDrive, Info, KeyRound, LogOut, RefreshCw, Scale, Trash2, Upload, User, Volume2 } from "lucide-react";
import { Card, Chip, Modal, NumberField, PageHeader, Select, Stepper, Toggle } from "@/components/ui";
import { REGIONS, useSettings, type Region } from "@/store/settings";
import { useAlerts } from "@/store/alerts";
import { cacheInfo, clearCache, type CacheInfo } from "@/services/http";
import { chime, notify } from "@/services/notificationService";
import { downloadJson, exportAll, importAll, pickJsonFile, resetAll, storageBytes } from "@/services/storageService";
import { keptShare } from "@/services/marketService";
import { openUrl } from "@/services/platform";
import { bugReportUrl, CHANGELOG_URL, clearLogs, getLogs, KOFI, logText, onLogs, REPO, systemInfo } from "@/services/diagnostics";
import { copyText } from "@/services/notificationService";
import { APP_VERSION } from "@/components/layout/TopBar";
import { checkForUpdate, isNewer, useUpdate } from "@/services/updates";
import { useCharacter } from "@/features/character/store";
import { syncAll } from "@/features/character/derived";
import { checkAccount, connectAccount, disconnectAccount, useGarmothAccount } from "@/services/garmoth/account";
import { PREMADE, useMech } from "@/features/mechanics/data";
import { ago, int, pct } from "@/lib/format";
import guideBriefs from "@/data/guide-briefs.json";
import grindSnap from "@/data/grind-spots.json";
import bossSnap from "@/data/bosses-schedule.json";

/** A made-up example for the family-name placeholder, picked at random each launch. */
const EXAMPLES = ["Velkarion", "Ashenmoor", "Duskwhisper", "Thornvale", "Kzaran_Hollow", "Mirelight", "Ravencrest", "Sablewind", "Emberglade", "Oakshade_Kin"];
const exampleFamily = EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)];

const mb = (b: number) => (b >= 1 << 20 ? `${(b / (1 << 20)).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export default function SettingsPage() {
  return (
    <div className="pb-4">
      <PageHeader title="Settings" subtitle="Everything is stored on this PC. Back it up or move it to another PC with Export / Import." />
      <div className="grid grid-cols-2 gap-4 max-[1250px]:grid-cols-1">
        <div className="space-y-4">
          <Profile />
          <Market />
          <Alerts />
          <CharacterSync />
          <GarmothAccount />
        </div>
        <div className="space-y-4">
          <Support />
          <Guides />
          <Data />
          <Cache />
          <Diagnostics />
          <About />
        </div>
      </div>
    </div>
  );
}

function Row({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-4 border-b border-line/50 py-2.5 last:border-0">
      <div className="min-w-0 flex-1">
        <div className="text-[13px]">{label}</div>
        {hint && <div className="text-[11.5px] text-ink-3">{hint}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}
const T = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => <span className="flex items-center gap-2">{icon}{children}</span>;

function TextField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return <input className="field w-56" value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onBlur={() => onChange(v.trim())} onKeyDown={(e) => e.key === "Enter" && onChange(v.trim())} />;
}

// ------------------------------------------------------------------ profile
function Profile() {
  const s = useSettings();
  return (
    <Card title={<T icon={<User size={14} />}>Profile</T>} bodyClass="py-1">
      <Row label="Family name" hint="Shown on the dashboard"><TextField value={s.familyName} onChange={(v) => s.set({ familyName: v })} placeholder={`e.g. ${exampleFamily}`} /></Row>
      <Row label="Guild name" hint="Shown on your profile and in Discord callouts"><TextField value={s.guildName} onChange={(v) => s.set({ guildName: v })} placeholder="Your guild" /></Row>
      <Row label="Server region" hint="Market prices, world-boss schedule and grind prices">
        <Select className="w-44" value={s.region} onChange={(v) => s.set({ region: v as Region })} options={REGIONS} />
      </Row>
    </Card>
  );
}

// ------------------------------------------------------------------ market
function Market() {
  const s = useSettings();
  const keep = keptShare({ valuePack: s.valuePack, merchantRing: s.merchantRing, familyFame: s.familyFame });
  return (
    <Card title={<T icon={<Scale size={14} />}>Market & tax</T>} actions={<Chip tone="gold">you keep {pct(keep * 100, 2, false)}</Chip>} bodyClass="py-1">
      <Row label="Value Pack" hint="Used by every after-tax number (market, grind silver/hr, gear worth)"><Toggle checked={s.valuePack} onChange={(v) => s.set({ valuePack: v })} /></Row>
      <Row label="Rich Merchant's Ring"><Toggle checked={s.merchantRing} onChange={(v) => s.set({ merchantRing: v })} /></Row>
      <Row label="Family fame" hint="1,000 / 4,000 / 7,000+ give a small extra tax bonus"><NumberField className="w-28" value={s.familyFame} onChange={(v) => s.set({ familyFame: Math.max(0, Math.round(v)) })} placeholder="0" /></Row>
      <Row label="Market refresh" hint="How often watchlist prices and alerts update in the background (minutes)"><Stepper value={s.marketRefreshMin} min={5} max={240} step={5} onChange={(v) => s.set({ marketRefreshMin: v })} /></Row>
    </Card>
  );
}

// ------------------------------------------------------------------ alerts
function Alerts() {
  const s = useSettings();
  const alerts = useAlerts();
  return (
    <Card title={<T icon={<Bell size={14} />}>Alerts</T>} bodyClass="py-1">
      <Row label="Desktop notifications" hint="World bosses, wars, market price alerts, buffs"><Toggle checked={s.pushNotifications} onChange={(v) => s.set({ pushNotifications: v })} /></Row>
      <Row label="Sound"><button type="button" className="btn h-7 px-2" onClick={() => chime()} title="Play the alert sound"><Volume2 size={13} />Test</button><Toggle checked={s.soundAlerts} onChange={(v) => s.set({ soundAlerts: v })} /></Row>
      <Row label="World boss warning" hint="Minutes before spawn"><Stepper value={s.bossWarnMinutes} min={1} max={60} onChange={(v) => s.set({ bossWarnMinutes: v })} /></Row>
      <Row label="Extra 15-minute warning" hint="For world bosses and node/conquest wars"><Toggle checked={s.warn15m} onChange={(v) => s.set({ warn15m: v })} /></Row>
      <Row label="Test" hint={`${alerts.items.length} alerts in the Black Spirit drawer`}>
        <button type="button" className="btn h-7 px-2" onClick={() => notify("Test alert", "Notifications are working.", { kind: "system" })}>Send test</button>
        <button type="button" className="btn h-7 px-2" disabled={!alerts.items.length} onClick={() => alerts.clear()}>Clear history</button>
      </Row>
    </Card>
  );
}

// ------------------------------------------------------------------ character
function CharacterSync() {
  const autoSync = useCharacter((s) => s.autoSync);
  const chars = useCharacter((s) => s.characters);
  const set = useCharacter((s) => s.set);
  const [busy, setBusy] = useState<string | null>(null);
  const linked = chars.filter((c) => c.source === "garmoth").length;
  return (
    <Card title={<T icon={<RefreshCw size={14} />}>Garmoth characters</T>} bodyClass="py-1">
      <Row label="Sync on launch" hint="Re-download public Garmoth characters every time the app starts"><Toggle checked={autoSync} onChange={(v) => set({ autoSync: v })} /></Row>
      <Row label="Sync now" hint={`${linked} linked character${linked === 1 ? "" : "s"}${busy ? ` · ${busy}` : ""}`}>
        <button type="button" className="btn h-7 px-2" disabled={!linked || busy === "syncing…"} onClick={async () => { setBusy("syncing…"); const e = await syncAll(true); setBusy(e.length ? `${e.length} failed` : "done"); }}>
          <RefreshCw size={13} />Sync
        </button>
      </Row>
    </Card>
  );
}

/**
 * Garmoth login (owner-approved): lets the Character Planner save crystal and consumable presets to the user's account.
 * The token is stored on this PC only, outside Export / Import / Reset and bug reports.
 */
function GarmothAccount() {
  const acc = useGarmothAccount();
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (acc.hasToken && !acc.user && !acc.checking && !acc.error) void checkAccount(); }, [acc.hasToken, acc.user, acc.checking, acc.error]);
  const connect = async () => { setBusy(true); const u = await connectAccount(token); setBusy(false); if (u) setToken(""); };
  return (
    <Card title={<T icon={<KeyRound size={14} />}>Garmoth account</T>} actions={acc.user && <Chip tone="good">connected</Chip>} bodyClass="py-1">
      {acc.user ? (
        <Row label={<>Signed in as <b>{acc.user.name}</b></>} hint="Crystal and consumable presets can be saved to your Garmoth account from the Character Planner.">
          <button type="button" className="btn h-7 px-2" onClick={disconnectAccount}><LogOut size={13} />Disconnect</button>
        </Row>
      ) : (
        <div className="space-y-2 py-2.5">
          <p className="text-[12px] text-ink-2">
            To save presets to Garmoth, paste your Garmoth login token: on garmoth.com (signed in) open the browser's developer tools →
            Application / Storage → Cookies → https://garmoth.com and copy the value of <code className="text-ink">garmoth_token</code>.
          </p>
          <div className="flex gap-2">
            <input className="field min-w-0 flex-1" type="password" autoComplete="off" spellCheck={false} value={token} placeholder="garmoth_token value"
              onChange={(e) => setToken(e.target.value)} onKeyDown={(e) => e.key === "Enter" && token.trim() && connect()} aria-label="Garmoth login token" />
            <button type="button" className="btn-gold shrink-0" disabled={busy || acc.checking || !token.trim()} onClick={connect}>{busy || acc.checking ? "Checking…" : "Connect"}</button>
          </div>
          {acc.error && <div className="text-[12px] text-bad">{acc.error}</div>}
        </div>
      )}
      <div className="border-t border-line/50 py-2 text-[11px] text-ink-3">
        The token gives this app the same access as your Garmoth login. It stays on this PC (not in exports or bug reports) and is only sent to api.garmoth.com.
        Garmoth has no official API for this; if it changes, saving may stop working until the app is updated. Disconnect removes the token from this PC.
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ guides
function Guides() {
  const mine = useMech((x) => x.briefs);
  const setMech = useMech((x) => x.set);
  const pm = guideBriefs as unknown as { takenAt: string };
  const n = Object.keys(mine).length;
  return (
    <Card title={<T icon={<BookOpen size={14} />}>Guides</T>} bodyClass="py-1">
      <Row label="Pre-made cheat sheets" hint={`Shipped with the app and refreshed with each update${pm.takenAt ? ` (last ${pm.takenAt.slice(0, 10)})` : ""}`}>
        <Chip tone="gold">{Object.keys(PREMADE).length} guides</Chip>
      </Row>
      <Row label="Cached extracts" hint={`${n} rule-based sheet${n === 1 ? "" : "s"} for guides without a pre-made one, kept on this PC`}>
        <button type="button" className="btn h-7 px-2" disabled={!n} onClick={() => setMech({ briefs: {} })}><Trash2 size={13} />Clear</button>
      </Row>
    </Card>
  );
}

// ------------------------------------------------------------------ backup
function Data() {
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | "reset" | { obj: unknown }>(null);
  const bytes = storageBytes();
  const apply = (mode: "replace" | "merge" | "reset") => {
    try {
      if (mode === "reset") resetAll();
      else if (confirm && confirm !== "reset") importAll(confirm.obj, mode);
      location.reload();
    } catch (e) {
      setMsg((e as Error).message);
      setConfirm(null);
    }
  };
  return (
    <Card title={<T icon={<Database size={14} />}>Your data</T>} actions={<span className="text-[11px] text-ink-3">{mb(bytes)} stored</span>} bodyClass="py-1">
      <Row label="Export backup" hint="Characters, watchlist, alerts, war schedule, sessions, settings: one JSON file">
        <button type="button" className="btn h-7 px-2" onClick={() => { downloadJson(`bdc-backup-${new Date().toISOString().slice(0, 10)}.json`, exportAll()); setMsg("Backup downloaded."); }}><Download size={13} />Export</button>
      </Row>
      <Row label="Import backup" hint="Load a backup file (the app reloads)">
        <button type="button" className="btn h-7 px-2" onClick={async () => { try { setConfirm({ obj: await pickJsonFile() }); } catch (e) { setMsg((e as Error).message); } }}><Upload size={13} />Import</button>
      </Row>
      <Row label="Reset everything" hint="Delete all your data in this app (export first!)">
        <button type="button" className="btn h-7 border-bad/50 px-2 text-bad" onClick={() => setConfirm("reset")}><Trash2 size={13} />Reset</button>
      </Row>
      {msg && <div className="pb-2 text-[12px] text-ink-2">{msg}</div>}
      <Modal open={confirm !== null} onClose={() => setConfirm(null)} title={confirm === "reset" ? "Reset everything?" : "Import backup?"} width="max-w-sm"
        footer={confirm === "reset"
          ? <><button type="button" className="btn" onClick={() => setConfirm(null)}>Cancel</button><button type="button" className="btn-gold" onClick={() => apply("reset")}>Delete all</button></>
          : <><button type="button" className="btn" onClick={() => setConfirm(null)}>Cancel</button><button type="button" className="btn" onClick={() => apply("merge")}>Merge</button><button type="button" className="btn-gold" onClick={() => apply("replace")}>Replace</button></>}>
        {confirm === "reset"
          ? "Characters, watchlists, alerts, war schedule, grind sessions and settings will be deleted. This can't be undone."
          : "Replace swaps all your current data for the backup. Merge only overwrites the parts the backup contains."}
      </Modal>
    </Card>
  );
}

// ------------------------------------------------------------------ cache
function Cache() {
  const [info, setInfo] = useState<CacheInfo | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => cacheInfo().then(setInfo).catch((e) => setErr(String(e?.message ?? e)));
  useEffect(() => void load(), []);
  const clear = async (w: "http" | "img") => { await clearCache(w); await load(); };
  return (
    <Card title={<T icon={<HardDrive size={14} />}>Offline cache</T>} actions={info && <span className="text-[11px] text-ink-3">{mb(info.http_bytes + info.img_bytes)}</span>} bodyClass="py-1">
      {err && <div className="py-2 text-[12px] text-bad">{err}</div>}
      <Row label="Pages & prices" hint={info ? `${int(info.http_files)} files, ${mb(info.http_bytes)}: keeps every page working offline` : "…"}>
        <button type="button" className="btn h-7 px-2" disabled={!info?.http_files} onClick={() => void clear("http")}>Clear</button>
      </Row>
      <Row label="Images" hint={info ? `${int(info.img_files)} files, ${mb(info.img_bytes)}: icons and guide pictures` : "…"}>
        <button type="button" className="btn h-7 px-2" disabled={!info?.img_files} onClick={() => void clear("img")}>Clear</button>
      </Row>
      {info?.path && <div className="truncate pb-2 text-[11px] text-ink-3" title={info.path}>{info.path}</div>}
    </Card>
  );
}

// ------------------------------------------------------------------ about
// ------------------------------------------------------------------ diagnostics
function Diagnostics() {
  const [n, setN] = useState(0);
  useEffect(() => onLogs(() => setN((x) => x + 1)), []);
  const logs = getLogs();
  const errors = logs.filter((l) => l.level === "error").length;
  const s = systemInfo();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  void n;
  return (
    <Card title={<T icon={<Bug size={14} />}>Diagnostics &amp; bug reports</T>} bodyClass="py-1">
      <Row label="This install" hint={`${s.os} · ${s.runtime} · ${s.screen}`}><span className="num text-[12.5px]">v{s.version}</span></Row>
      <Row label="Log" hint={`${logs.length} entries${errors ? `, ${errors} errors` : ""} · errors, warnings and failed requests from this PC; nothing is sent automatically`}>
        <button type="button" className="btn h-8" onClick={() => setOpen(true)}>View</button>
        <button type="button" className="btn h-8" onClick={async () => { if (await copyText(logText())) { setCopied(true); setTimeout(() => setCopied(false), 1500); } }}><Copy size={13} />{copied ? "Copied" : "Copy"}</button>
        <button type="button" className="btn h-8" onClick={() => downloadJson(`bdc-log-${new Date().toISOString().slice(0, 10)}.json`, { info: s, logs })}><Download size={13} />Export</button>
        <button type="button" className="btn-ghost h-8 px-2" title="Clear the log" onClick={clearLogs}><Trash2 size={13} /></button>
      </Row>
      <Row label="Report a bug" hint="Opens a GitHub issue pre-filled with the app version, your OS and the latest log lines. You can edit everything before sending.">
        <button type="button" className="btn-gold h-8" onClick={() => openUrl(bugReportUrl())}><Bug size={13} />Report a bug</button>
      </Row>
      <Row label="Suggest a feature"><button type="button" className="btn h-8" onClick={() => openUrl(`${REPO}/issues/new?template=feature_request.yml`)}>Open</button></Row>
      <Modal open={open} onClose={() => setOpen(false)} width="max-w-4xl" title="Diagnostics log" footer={<button type="button" className="btn" onClick={() => setOpen(false)}>Close</button>}>
        <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-md border border-line bg-frame p-3 text-[11.5px] text-ink-2">{logText()}</pre>
      </Modal>
    </Card>
  );
}

function UpdateRow() {
  const { latest, checkedAt, error } = useUpdate();
  const [busy, setBusy] = useState(false);
  const newer = isNewer(latest);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {newer ? <Chip tone="gold">v{latest!.version} available</Chip> : latest ? <Chip tone="good">Up to date</Chip> : null}
      <span className="text-[11.5px] text-ink-3">{error ? "Update check failed (offline?)" : checkedAt ? `checked ${ago(checkedAt)}` : "checks GitHub at launch and every 6 h"}</span>
      <button type="button" className="btn h-7 px-2" disabled={busy} onClick={async () => { setBusy(true); await checkForUpdate(true); setBusy(false); }}><RefreshCw size={13} />Check for updates</button>
      {newer && <button type="button" className="btn-gold h-7 px-2" onClick={() => openUrl(latest!.url)}><Download size={13} />Download</button>}
      {newer && latest!.notes && (
        <details className="w-full text-[12px]">
          <summary className="cursor-pointer text-ink-2">What's new in v{latest!.version}</summary>
          <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded-md border border-line bg-frame p-2 font-sans text-[11.5px] text-ink-2">{latest!.notes}</pre>
        </details>
      )}
    </div>
  );
}

function Support() {
  return (
    <Card title={<T icon={<Coffee size={14} />}>Support development</T>} bodyClass="flex flex-wrap items-center gap-3 p-3 text-[12.5px]">
      <span className="min-w-0 flex-1 text-ink-2">Black Desert Companion is free and stays free. If it saves you time or silver, you can buy the developer a coffee.</span>
      <button type="button" className="btn-gold h-8 px-3" onClick={() => openUrl(KOFI)}><Coffee size={14} />Support on Ko-fi</button>
    </Card>
  );
}

function About() {
  const g = grindSnap as unknown as { takenAt: string };
  const b = bossSnap as unknown as { takenAt: string };
  const pm = guideBriefs as unknown as { takenAt: string };
  return (
    <Card title={<T icon={<Info size={14} />}>About</T>} bodyClass="space-y-2 text-[12.5px]">
      <div><b className="title-display text-gold-hi">Black Desert Companion</b> <span className="text-ink-3">v{APP_VERSION}</span></div>
      <UpdateRow />
      <div className="text-ink-2">Live data from Garmoth, arsha.io (Central Market) and BDO Class Hub, with offline copies bundled:</div>
      <ul className="space-y-0.5 text-ink-2">
        <li>Grind spots · {g.takenAt ? `${g.takenAt.slice(0, 10)} (${ago(Date.parse(g.takenAt))})` : "–"}</li>
        <li>World boss schedule · {b.takenAt ? b.takenAt.slice(0, 10) : "–"}</li>
        <li>Pre-made guide sheets · {pm.takenAt ? pm.takenAt.slice(0, 10) : "–"}</li>
      </ul>
      <div className="flex flex-wrap gap-2">
        {[["Garmoth", "https://garmoth.com"], ["arsha.io", "https://api.arsha.io"], ["BDO Class Hub", "https://bdoclasshub.com"]].map(([n, u]) => (
          <button key={u} type="button" className="btn h-7 px-2" onClick={() => openUrl(u)}>{n}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn h-7 px-2" onClick={() => openUrl(CHANGELOG_URL)}>Changelog</button>
      </div>
      <div className="text-[11px] text-ink-3">Not affiliated with Pearl Abyss or Garmoth. No logins, no game memory reads, no market automation.</div>
    </Card>
  );
}