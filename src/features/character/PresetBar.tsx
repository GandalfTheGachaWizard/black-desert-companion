import { useEffect, useState } from "react";
import { CloudUpload, Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { Checkbox, Modal, cx } from "@/components/ui";
import { navigate } from "@/app/router";
import { checkAccount, useGarmothAccount } from "@/services/garmoth/account";

export interface BarItem { id: string; name: string; garmothId: number | null; owner: string | null; readOnly?: boolean; dirty: boolean }

/**
 * Preset picker shared by crystal and consumable presets: choose, create, copy, rename, delete, save to Garmoth.
 * `extra` = choices that aren't presets (e.g. "No crystals"); their ids must not collide with preset ids.
 */
export function PresetBar({ label, items, value, extra = [], onSelect, onNew, onCopy, onRename, onDelete, onSave }: {
  label: string;
  items: BarItem[];
  value: string;
  extra?: { id: string; label: string }[];
  onSelect: (id: string) => void;
  onNew: () => void;
  onCopy?: () => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string, onGarmoth: boolean) => Promise<void>;
  onSave: (id: string) => Promise<void>;
}) {
  const acc = useGarmothAccount();
  // a stored token is checked once per session (who it belongs to decides which presets can be saved)
  useEffect(() => { if (acc.hasToken && !acc.user && !acc.checking && !acc.error) void checkAccount(); }, [acc.hasToken, acc.user, acc.checking, acc.error]);
  const cur = items.find((i) => i.id === value) ?? null;
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState("");
  const [del, setDel] = useState(false);
  const [alsoGarmoth, setAlsoGarmoth] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const mine = !!cur && !cur.readOnly && (!cur.owner || cur.owner === acc.user?.url);
  const run = async (f: () => Promise<void>, ok: string) => {
    setBusy(true); setMsg(null);
    try { await f(); setMsg({ ok: true, text: ok }); } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) }); } finally { setBusy(false); }
  };
  const status = !cur ? null : cur.readOnly ? "read-only" : !cur.garmothId ? "app only" : cur.dirty ? "unsaved" : "on Garmoth";
  const statusTip = !cur ? undefined : cur.readOnly ? "Shared by another Garmoth user: copy it to edit" : !cur.garmothId ? "Not on Garmoth yet" : cur.dirty ? "Changed since it was loaded from / saved to Garmoth" : "Same as on Garmoth";
  return (
    <div className="space-y-1.5">
      {renaming && cur ? (
        <input autoFocus className="field h-8 w-full text-[12.5px]" value={name} aria-label={`${label} name`} onChange={(e) => setName(e.target.value)}
          onBlur={() => { if (name.trim()) onRename(cur.id, name.trim()); setRenaming(false); }}
          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setRenaming(false); }} />
      ) : (
        <select className="field h-8 w-full cursor-pointer text-[12.5px]" value={value} aria-label={label} onChange={(e) => { setMsg(null); onSelect(e.target.value); }}>
          {extra.map((o) => <option key={o.id} value={o.id} className="bg-panel">{o.label}</option>)}
          {items.map((i) => <option key={i.id} value={i.id} className="bg-panel">{i.name}{i.dirty && !i.readOnly ? " •" : ""}</option>)}
        </select>
      )}
      <div className="flex items-center gap-1 text-[11px]">
        <span className={cx("min-w-0 flex-1 truncate", cur?.dirty && !cur.readOnly ? "text-warn" : "text-ink-3")} title={statusTip}>{status}</span>
        <button type="button" className="btn-ghost h-6 px-1" title={`New ${label.toLowerCase()} from what is shown`} onClick={onNew}><Plus size={13} /></button>
        {onCopy && cur && <button type="button" className="btn-ghost h-6 px-1" title="Copy into a new preset" onClick={onCopy}><Copy size={12} /></button>}
        {cur && !cur.readOnly && <button type="button" className="btn-ghost h-6 px-1" title="Rename" onClick={() => { setName(cur.name); setRenaming(true); }}><Pencil size={12} /></button>}
        {cur && <button type="button" className="btn-ghost h-6 px-1 hover:text-bad" title="Delete preset" onClick={() => { setAlsoGarmoth(true); setDel(true); }}><Trash2 size={12} /></button>}
        {cur && !cur.readOnly && (acc.user ? (
          <button type="button" className={cx("ml-1 h-6 shrink-0 px-2 text-[11.5px]", cur.dirty ? "btn-gold" : "btn")} disabled={busy || !cur.dirty || !mine}
            title={!mine ? "This preset belongs to another Garmoth account" : cur.dirty ? `Save to Garmoth as ${acc.user.name}` : "Garmoth has this version"}
            aria-label={cur.dirty ? "Save to Garmoth" : "Saved on Garmoth"} onClick={() => run(() => onSave(cur.id), "Saved to Garmoth")}>
            <CloudUpload size={12} />{busy ? "Saving…" : cur.dirty ? "Save" : "Saved"}
          </button>
        ) : (
          <button type="button" className="btn-ghost ml-1 h-6 shrink-0 px-1.5 text-[11.5px]" title="Connect your Garmoth account to save presets there"
            onClick={() => navigate("settings")}><CloudUpload size={12} />Connect</button>
        ))}
      </div>
      {msg && <div className={cx("text-[11.5px]", msg.ok ? "text-good" : "text-bad")} role={msg.ok ? "status" : "alert"}>{msg.text}</div>}
      <Modal open={del && !!cur} onClose={() => setDel(false)} title={`Delete "${cur?.name ?? ""}"?`}
        footer={<>
          <button type="button" className="btn" onClick={() => setDel(false)}>Cancel</button>
          <button type="button" className="btn-gold" disabled={busy} onClick={() => cur && run(async () => { await onDelete(cur.id, alsoGarmoth && mine && !!cur.garmothId); setDel(false); }, "Deleted")}>Delete</button>
        </>}>
        <div className="space-y-2 text-[13px]">
          <p>The preset is removed from the app{cur?.garmothId && mine && acc.user ? "" : " (Garmoth is not changed)"}. Builds that use it are left without one.</p>
          {cur?.garmothId && mine && acc.user && <Checkbox checked={alsoGarmoth} onChange={setAlsoGarmoth} label="Also delete it on Garmoth" />}
        </div>
      </Modal>
    </div>
  );
}
