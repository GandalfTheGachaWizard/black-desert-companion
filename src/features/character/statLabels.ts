import data from "@/data/character.json";

/** Garmoth's English names for its short stat keys (extracted by scripts/extract-character.mjs). */
const LABELS = data.statLabels as Record<string, string>;
export const STAT_LABEL = (k: string) => LABELS[k] ?? k;

/** Sub-stats shown in the breakdown panel, in Garmoth's order of interest. */
export const SUB_STATS: { key: string; suffix?: string }[] = [
  { key: "eaam" }, { key: "hap" }, { key: "edth" }, { key: "edtad" }, { key: "edtd" }, { key: "chr" }, { key: "chrp", suffix: "%" },
  { key: "as" }, { key: "cs" }, { key: "asp", suffix: "%" }, { key: "csp", suffix: "%" }, { key: "ms" }, { key: "hp" }, { key: "mpwpsp" },
  { key: "ar", suffix: "%" }, { key: "mdr" }, { key: "dfm", suffix: "%" }, { key: "abad", suffix: "%" }, { key: "adad", suffix: "%" },
  { key: "asaed", suffix: "%" }, { key: "hev" }, { key: "hdr" }, { key: "stam" },
];
