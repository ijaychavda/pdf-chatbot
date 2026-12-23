import {
  BookOpen,
  Briefcase,
  Building2,
  ChartColumn,
  Code2,
  FileText,
  FlaskConical,
  Folder,
  Globe2,
  GraduationCap,
  Heart,
  Layers,
  Lightbulb,
  PenLine,
  Scale,
  ShieldCheck,
  Star,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export const COLLECTION_COLORS: { hex: string; label: string }[] = [
  { hex: "#0A84FF", label: "Blue" },
  { hex: "#5E5CE6", label: "Indigo" },
  { hex: "#AF52DE", label: "Violet" },
  { hex: "#FF2D55", label: "Pink" },
  { hex: "#FF9500", label: "Orange" },
  { hex: "#34C759", label: "Green" },
  { hex: "#12A5B8", label: "Teal" },
  { hex: "#8E8E93", label: "Gray" },
];

export const COLLECTION_ICONS: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "folder", label: "Folder", icon: Folder },
  { id: "book", label: "Book", icon: BookOpen },
  { id: "scale", label: "Legal", icon: Scale },
  { id: "chart", label: "Finance", icon: ChartColumn },
  { id: "flask", label: "Research", icon: FlaskConical },
  { id: "graduation", label: "Study", icon: GraduationCap },
  { id: "briefcase", label: "Work", icon: Briefcase },
  { id: "file", label: "Documents", icon: FileText },
  { id: "layers", label: "Collection", icon: Layers },
  { id: "lightbulb", label: "Ideas", icon: Lightbulb },
  { id: "shield", label: "Policies", icon: ShieldCheck },
  { id: "pen", label: "Writing", icon: PenLine },
  { id: "building", label: "Company", icon: Building2 },
  { id: "wallet", label: "Budget", icon: Wallet },
  { id: "globe", label: "Global", icon: Globe2 },
  { id: "code", label: "Technical", icon: Code2 },
  { id: "star", label: "Favorites", icon: Star },
  { id: "heart", label: "Personal", icon: Heart },
];

const ICON_MAP: Record<string, LucideIcon> = Object.fromEntries(
  COLLECTION_ICONS.map((entry) => [entry.id, entry.icon]),
);

export function collectionIcon(id: string | null | undefined): LucideIcon {
  return (id && ICON_MAP[id]) || Folder;
}

export function collectionIconLabel(id: string | null | undefined): string {
  return COLLECTION_ICONS.find((entry) => entry.id === id)?.label ?? "Folder";
}

/** Convert a collection color (hex) to an rgba string with the given alpha. */
export function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || "#007AFF").replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean.padEnd(6, "0").slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(0, 122, 255, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Pick a readable foreground color for a colored tile (dark text on light colors). */
export function foregroundFor(hex: string): string {
  const clean = (hex || "#007AFF").replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean.padEnd(6, "0").slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return "#ffffff";
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.68 ? "#1c1c1e" : "#ffffff";
}
