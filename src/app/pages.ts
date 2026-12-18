import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { LayoutDashboard, UserRound, Hammer, Scale, Skull, FlaskConical, Swords, BookOpen, ScrollText, Settings } from "lucide-react";
import type { PageId } from "./router";

export interface PageDef { id: PageId; label: string; group: string; icon: ComponentType<{ size?: number; className?: string }>; component: LazyExoticComponent<ComponentType> }

/** Sidebar order: grouped by what you're doing (your character → fighting → silver → reading up). */
export const PAGES: PageDef[] = [
  { id: "dashboard", group: "", label: "Dashboard", icon: LayoutDashboard, component: lazy(() => import("@/features/dashboard")) },
  { id: "character", group: "Character", label: "Character Planner", icon: UserRound, component: lazy(() => import("@/features/character")) },
  { id: "gear", group: "Character", label: "Gear & Enhancing", icon: Hammer, component: lazy(() => import("@/features/enhancing")) },
  { id: "grind", group: "Combat", label: "Grind Spots", icon: Swords, component: lazy(() => import("@/features/grind")) },
  { id: "bosses", group: "Combat", label: "World Boss Timer", icon: Skull, component: lazy(() => import("@/features/bosses")) },
  { id: "market", group: "Economy", label: "Marketplace Tracker", icon: Scale, component: lazy(() => import("@/features/market")) },
  { id: "lifeskill", group: "Economy", label: "Life Skills", icon: FlaskConical, component: lazy(() => import("@/features/lifeskill")) },
  { id: "classes", group: "Reference", label: "Class Guides", icon: BookOpen, component: lazy(() => import("@/features/classes")) },
  { id: "mechanics", group: "Reference", label: "Guides", icon: ScrollText, component: lazy(() => import("@/features/mechanics")) },
  { id: "settings", group: "App", label: "Settings", icon: Settings, component: lazy(() => import("@/features/settings")) },
];