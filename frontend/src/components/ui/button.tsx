"use client";

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/format";

export type ButtonVariant = "primary" | "secondary" | "tinted" | "ghost" | "outline" | "danger" | "danger-soft" | "glass";
export type ButtonSize = "sm" | "md" | "lg" | "icon" | "icon-sm" | "icon-lg";

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-on-accent shadow-[0_1px_2px_rgba(0,0,0,0.10),inset_0_1px_0_rgba(255,255,255,0.18)] hover:bg-accent-hover disabled:hover:bg-accent",
  secondary: "bg-fill text-primary hover:bg-fill-strong",
  tinted: "bg-accent-soft text-accent hover:bg-accent-soft/80 hover:brightness-95",
  ghost: "text-muted hover:bg-fill hover:text-primary",
  outline: "border border-separator bg-surface text-primary shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:bg-secondary",
  danger: "bg-danger text-white shadow-[0_1px_2px_rgba(0,0,0,0.10)] hover:brightness-95",
  "danger-soft": "bg-danger-soft text-danger hover:brightness-95",
  glass: "ios-glass text-primary shadow-float hover:bg-surface",
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  sm: "h-8 gap-1.5 rounded-[10px] px-3 text-[13px]",
  md: "h-10 gap-2 rounded-[12px] px-4 text-[14px]",
  lg: "h-12 gap-2 rounded-[14px] px-5 text-[15px]",
  icon: "size-10 rounded-full",
  "icon-sm": "size-8 rounded-full",
  "icon-lg": "size-11 rounded-full",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant = "primary",
    size = "md",
    loading = false,
    leftIcon,
    rightIcon,
    fullWidth = false,
    disabled,
    children,
    type = "button",
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        "press inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap font-semibold leading-none tracking-[-0.005em] disabled:pointer-events-none disabled:opacity-50",
        VARIANT_CLASS[variant],
        SIZE_CLASS[size],
        fullWidth && "w-full",
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : leftIcon}
      {children}
      {!loading && rightIcon}
    </button>
  );
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  label: string;
  active?: boolean;
}

const ICON_SIZE: Record<"sm" | "md" | "lg", string> = {
  sm: "size-8",
  md: "size-10",
  lg: "size-11",
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { className, variant = "ghost", size = "md", label, active = false, children, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "press inline-flex shrink-0 items-center justify-center rounded-full disabled:pointer-events-none disabled:opacity-40",
        VARIANT_CLASS[variant],
        ICON_SIZE[size],
        active && "bg-accent-soft text-accent",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
});
