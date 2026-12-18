/**
 * Guide topics: Garmoth guides and Black Desert Foundry guides about the same content are merged into one topic, so the
 * app shows ONE cheat sheet per boss / zone / system built from every source. Pure (no runtime imports) so
 * scripts/precondense-guides.mjs can use it under Node.
 */
export type Site = "garmoth" | "foundry";
export interface SourceRef { site: Site; slug: string; title: string; url: string; modified: string; category: string }
export type TopicKind = "boss" | "grind" | "other";
export interface TopicDef { id: string; title: string; kind?: TopicKind; sources: { site: Site; slug: string }[] }

/** Hand-checked merges (boss and zone content first; the auto-matcher below catches the obvious rest). */
export const MERGES: TopicDef[] = [
  { id: "black-shrine-solo", title: "Black Shrine (Solo)", kind: "boss", sources: [{ site: "garmoth", slug: "black-shrine-boss-blitz" }, { site: "garmoth", slug: "black-shrine-donghae-solo-revamp" }, { site: "foundry", slug: "boss-rush-black-shrine-guide" }] },
  { id: "black-shrine-party", title: "Black Shrine (Party / Group)", kind: "boss", sources: [{ site: "foundry", slug: "black-shrine-party-guide" }] },
  { id: "edania-bosses", title: "Edania Bosses (weekly & Inner Edania)", kind: "boss", sources: [{ site: "garmoth", slug: "edania-bosses" }, { site: "garmoth", slug: "inner-edania-part-2" }, { site: "foundry", slug: "edania-weekly-bosses-guide" }] },
  { id: "edania-part-2", title: "Edania Part 2", kind: "boss", sources: [{ site: "garmoth", slug: "edania-part-2" }] },
  { id: "edania-zones", title: "Edania Monster Zones", kind: "grind", sources: [{ site: "garmoth", slug: "edania-monster-zones" }, { site: "garmoth", slug: "edania-part-2-mob-zones" }, { site: "foundry", slug: "edania-monster-zones-guide" }, { site: "foundry", slug: "edania-inner-monster-zones-guide" }] },
  { id: "atoraxxion-vahmalkea", title: "Atoraxxion: Vahmalkea", kind: "boss", sources: [{ site: "garmoth", slug: "atoraxxion-vahmalkea" }, { site: "foundry", slug: "atoraxxion-dungeon-guide" }] },
  { id: "atoraxxion-sycrakea", title: "Atoraxxion: Sycrakea", kind: "boss", sources: [{ site: "garmoth", slug: "atoraxxion-sycrakea" }, { site: "foundry", slug: "atoraxxion-dungeon-guide-sycrakea" }] },
  { id: "atoraxxion-yolunakea", title: "Atoraxxion: Yolunakea", kind: "boss", sources: [{ site: "foundry", slug: "atoraxxion-dungeon-guide-yolunakea" }] },
  { id: "atoraxxion-orzekea", title: "Atoraxxion: Orzekea", kind: "boss", sources: [{ site: "garmoth", slug: "atoraxxion-orzekea" }, { site: "garmoth", slug: "orzekea-boss-guide" }, { site: "foundry", slug: "atoraxxion-dungeon-guide-orzekea" }] },
  { id: "loml-world-bosses", title: "Land of the Morning Light World Bosses", kind: "boss", sources: [{ site: "garmoth", slug: "loml-world-bosses" }, { site: "foundry", slug: "world-bosses-loml-guide" }] },
  { id: "world-bosses", title: "World Bosses (Kzarka, Nouver, Vell, Garmoth…)", kind: "boss", sources: [{ site: "foundry", slug: "world-bosses-dungeons-guide" }, { site: "garmoth", slug: "all-new-world-boss-loot" }, { site: "garmoth", slug: "rawr-rawr-world-boss" }] },
  { id: "dark-rifts", title: "Dark Rifts", kind: "boss", sources: [{ site: "garmoth", slug: "dark-rifts" }, { site: "foundry", slug: "dark-rift" }] },
  { id: "pit-of-the-undying", title: "Pit of the Undying", kind: "boss", sources: [{ site: "garmoth", slug: "pit-of-the-undying" }, { site: "foundry", slug: "pit-of-undying-crows-nest-questline" }] },
  { id: "magnus", title: "Abyss One: The Magnus", kind: "boss", sources: [{ site: "garmoth", slug: "abyss-one-the-magnus" }, { site: "foundry", slug: "abyss-one-magnus-walkthrough-guide" }] },
  { id: "altar-of-blood", title: "Altar of Blood", kind: "grind", sources: [{ site: "garmoth", slug: "altar-of-blood" }, { site: "foundry", slug: "altar-of-blood-guide" }] },
  { id: "golden-pig-cave", title: "Golden Pig Cave", kind: "grind", sources: [{ site: "garmoth", slug: "golden-pig-cave" }, { site: "foundry", slug: "golden-pig-cave-guide" }] },
  { id: "elvia-calpheon", title: "Elvia Realm: Calpheon", kind: "grind", sources: [{ site: "garmoth", slug: "elvia-realm-calpheon" }, { site: "foundry", slug: "calpheon-elvias-realm-guide" }] },
  { id: "marnis-realm", title: "Marni's Realm & Secret Room", kind: "grind", sources: [{ site: "garmoth", slug: "marnis-realm" }, { site: "foundry", slug: "marnis-secret-room-private-grinding-zones-guide" }] },
  { id: "dehkias-lantern", title: "Dehkia's Lantern & Dehkia zones", kind: "grind", sources: [{ site: "garmoth", slug: "dehkias-lantern" }, { site: "garmoth", slug: "new-dehkia-party-zones" }, { site: "foundry", slug: "dehkias-lantern-guide" }] },
  { id: "loot-scrolls", title: "Loot Scrolls", kind: "grind", sources: [{ site: "garmoth", slug: "obtaining-loot-scrolls" }, { site: "foundry", slug: "ancient-relic-scrolls-guide" }, { site: "foundry", slug: "cartian-spell-scroll-guide" }, { site: "foundry", slug: "pila-fe-scrolls-guide" }] },
  { id: "throne-of-edana", title: "Throne of Edana", sources: [{ site: "garmoth", slug: "throne-of-edana" }, { site: "foundry", slug: "throne-of-edana-guide" }] },
  { id: "krogdalo", title: "Krogdalo's Sanctuary & Krogdalo horse", sources: [{ site: "garmoth", slug: "krogdalos-sanctuary" }, { site: "garmoth", slug: "mythical-horse-krogdalo" }, { site: "foundry", slug: "krogdalos-sanctuary-guide" }, { site: "foundry", slug: "krogdalo-horse-and-donkey-gear-guide" }] },
  { id: "rich-merchants-ring", title: "Rich Merchant's Ring", sources: [{ site: "garmoth", slug: "rich-merchants-ring-guide" }, { site: "foundry", slug: "rich-merchants-ring" }] },
  { id: "infinite-potions", title: "Infinite HP / MP Potions", sources: [{ site: "garmoth", slug: "the-infinite-hp-potion" }, { site: "garmoth", slug: "the-infinite-mp-potion" }, { site: "garmoth", slug: "faster-infinite-potion-quests" }, { site: "foundry", slug: "infinite-potions-guide" }] },
  { id: "archaeologists-map", title: "Archaeologist's Map", sources: [{ site: "garmoth", slug: "archaeologists-map" }, { site: "foundry", slug: "archaeologists-map-guide" }] },
  { id: "upgraded-compass", title: "Upgraded Compass", sources: [{ site: "garmoth", slug: "lafi-bedmountains-upgraded-compass" }, { site: "foundry", slug: "upgraded-compass-guide" }] },
  { id: "season-servers", title: "Season Servers", sources: [{ site: "garmoth", slug: "season-server-guide" }, { site: "foundry", slug: "season-servers-guide" }, { site: "foundry", slug: "season-server-faq" }, { site: "foundry", slug: "season-graduation-and-early-graduation" }] },
  { id: "new-player", title: "New Player Guide", sources: [{ site: "garmoth", slug: "new-player-guide" }, { site: "foundry", slug: "new-player-guide" }] },
  { id: "red-battlefield", title: "Red Battlefield", sources: [{ site: "garmoth", slug: "red-battlefield" }, { site: "foundry", slug: "red-battlefield-guide" }] },
  { id: "war-of-the-roses", title: "War of the Roses", sources: [{ site: "garmoth", slug: "war-of-the-roses" }, { site: "foundry", slug: "war-of-the-roses-guide" }] },
  { id: "guild-league", title: "Guild League", sources: [{ site: "garmoth", slug: "guild-league" }, { site: "foundry", slug: "guild-league-guide" }] },
  { id: "arena-of-solare", title: "Arena of Solare", sources: [{ site: "garmoth", slug: "arena-of-solare" }, { site: "foundry", slug: "solares-arena-guide" }] },
  { id: "hardcore-pvp", title: "Hardcore PvP Server", sources: [{ site: "garmoth", slug: "hardcore-pvp-server" }, { site: "foundry", slug: "hardcore-pvp-server-guide" }] },
  { id: "dream-horses-t10", title: "Mythical / Dream Horses (Tier 10)", sources: [{ site: "garmoth", slug: "unlocking-mythical-horses-tier-10" }, { site: "foundry", slug: "dreamy-horses-tier-10" }] },
  { id: "voltarion", title: "Voltarion Dream Horse", sources: [{ site: "garmoth", slug: "voltarion-dream-horse" }, { site: "foundry", slug: "voltarion-dream-horse-guide" }] },
  { id: "vipikos", title: "Vipiko's Dreaming Horse (free T9)", sources: [{ site: "garmoth", slug: "vipikos-dreaming-horse" }, { site: "garmoth", slug: "free-mythical-dream-horse" }, { site: "foundry", slug: "free-t9-horse-vipikos-dreaming-horse" }] },
  { id: "old-moon-furniture", title: "Old Moon Furniture Workshop", sources: [{ site: "garmoth", slug: "old-moon-furniture-workshop" }, { site: "foundry", slug: "old-moon-furniture-workshop-guide" }] },
  { id: "star-of-nostos", title: "Star of Nostos", sources: [{ site: "garmoth", slug: "star-of-nostos" }, { site: "foundry", slug: "star-of-nostos-guide" }] },
  { id: "nouverikant", title: "Nouverikant Outfit", sources: [{ site: "garmoth", slug: "nouver-outfit-nouverikant" }, { site: "foundry", slug: "nouverikant-costume-guide" }] },
  { id: "la-orzeca", title: "La Orzeca Outfit", sources: [{ site: "garmoth", slug: "la-orzeca-outfit" }, { site: "foundry", slug: "la-orzeca-costume-guide" }] },
  { id: "allan-serbins-landscape", title: "Allan Serbin's Landscape", sources: [{ site: "garmoth", slug: "allan-serbins-landscape" }, { site: "foundry", slug: "allan-serbins-landscape-guide" }] },
  { id: "olvia-academy", title: "Olvia Academy", sources: [{ site: "foundry", slug: "olvia-academy-guide" }] },
  { id: "coupons", title: "Coupon Codes", sources: [{ site: "garmoth", slug: "garmoth-coupon-guide" }, { site: "foundry", slug: "coupon-codes" }] },
];

/** Foundry categories that aren't guides for this app (class guides live on Class Guides; install guides for other regions; old patch notes). */
export const FOUNDRY_SKIP_CATEGORIES = new Set([11, 1796, 1795]);

export const garmothUrl = (slug: string) => `https://garmoth.com/guides/post/${slug}`;
export const foundryUrl = (slug: string) => `https://www.blackdesertfoundry.com/${slug}/`;
