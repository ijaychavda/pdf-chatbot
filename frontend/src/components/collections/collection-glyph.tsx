import { collectionIcon, hexToRgba } from "@/lib/collections";
import { cn } from "@/lib/format";

export function CollectionGlyph({
  color,
  icon,
  size = "md",
  className,
}: {
  color?: string | null;
  icon?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const Icon = collectionIcon(icon);
  const hex = color || "#007AFF";
  const sizeClass =
    size === "xs"
      ? "size-6 rounded-[7px] [&>svg]:size-3"
      : size === "sm"
        ? "size-8 rounded-[9px] [&>svg]:size-4"
        : size === "lg"
          ? "size-12 rounded-[14px] [&>svg]:size-[22px]"
          : "size-10 rounded-[12px] [&>svg]:size-[18px]";
  return (
    <span
      className={cn("inline-grid shrink-0 place-items-center", sizeClass, className)}
      style={{ backgroundColor: hexToRgba(hex, 0.15), color: hex }}
      aria-hidden
    >
      <Icon strokeWidth={2.1} />
    </span>
  );
}
