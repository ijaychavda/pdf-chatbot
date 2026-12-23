import { cn, initials } from "@/lib/format";
import type { User } from "@/lib/types";

export function UserAvatar({
  user,
  size = "md",
  className,
}: {
  user: Pick<User, "full_name" | "avatar_url"> | null | undefined;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const sizeClass = {
    xs: "size-7 text-[10.5px]",
    sm: "size-8 text-[11.5px]",
    md: "size-9 text-[12.5px]",
    lg: "size-11 text-[14px]",
    xl: "size-16 text-[20px]",
  }[size];
  if (user?.avatar_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.avatar_url}
        alt={user.full_name || "Avatar"}
        className={cn("shrink-0 rounded-full object-cover", sizeClass, className)}
      />
    );
  }
  return (
    <span
      className={cn(
        "grid shrink-0 select-none place-items-center rounded-full bg-gradient-to-br from-[#5AC8FA] via-[#0A84FF] to-[#5856D6] font-semibold tracking-[0.01em] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]",
        sizeClass,
        className,
      )}
      aria-hidden
    >
      {initials(user?.full_name || "")}
    </span>
  );
}
