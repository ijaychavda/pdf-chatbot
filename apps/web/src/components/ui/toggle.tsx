"use client";

import { cn } from "@/lib/format";

export function Toggle({
  checked,
  onChange,
  disabled = false,
  label,
  id,
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
  id?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "press relative inline-flex h-[30px] w-[50px] shrink-0 items-center rounded-full border-0 p-[2px] transition-colors duration-200 disabled:opacity-40",
        checked ? "bg-success" : "bg-fill-strong",
        className,
      )}
    >
      <span
        className={cn(
          "pointer-events-none block size-[26px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.22),0_0_0_0.5px_rgba(0,0,0,0.06)] transition-transform duration-200 ease-[cubic-bezier(0.3,1.3,0.5,1)]",
          checked ? "translate-x-[20px]" : "translate-x-0",
        )}
      />
    </button>
  );
}
