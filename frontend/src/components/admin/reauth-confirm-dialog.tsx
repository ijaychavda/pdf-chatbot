"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn, errorMessage } from "@/lib/format";
import { ConfirmDialog } from "@/components/ui/sheet";

interface ReauthConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  mode?: "password" | "email";
  expectedEmail?: string;
  confirmLabel?: string;
  tone?: "danger" | "primary";
  onConfirm: (value: string) => Promise<void> | void;
  children?: ReactNode;
  label?: string;
  placeholder?: string;
}

export function ReauthConfirmDialog({
  open,
  onClose,
  title,
  description,
  mode = "password",
  expectedEmail,
  confirmLabel = "Confirm",
  tone = "danger",
  onConfirm,
  children,
  label,
  placeholder,
}: ReauthConfirmDialogProps) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setValue("");
      setError(null);
    }
  }, [open]);

  const emailMismatch =
    mode === "email" && expectedEmail
      ? value.trim().toLowerCase() !== expectedEmail.trim().toLowerCase()
      : false;
  const disabled = !value.trim() || emailMismatch;

  const handleConfirm = async () => {
    if (disabled) return;
    setError(null);
    try {
      await onConfirm(value);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      tone={tone}
      onConfirm={handleConfirm}
      confirmDisabled={disabled}
    >
      <div className="space-y-2.5">
        {children}
        <label className="block text-[12.5px] font-medium text-muted" htmlFor="reauth-input">
          {label ?? (mode === "email" ? `Type ${expectedEmail ?? "your email"} to confirm` : "Confirm with your password")}
        </label>
        <input
          id="reauth-input"
          type={mode === "password" ? "password" : "text"}
          autoComplete={mode === "password" ? "current-password" : "off"}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          placeholder={placeholder ?? (mode === "email" ? expectedEmail : "Password")}
          aria-invalid={error || emailMismatch ? "true" : undefined}
          className={cn("input-base h-10 rounded-[11px] text-[13.5px]")}
        />
        {mode === "email" && expectedEmail && value && emailMismatch && !error ? (
          <p className="text-[12px] text-danger">The email doesn&apos;t match. Type it exactly to continue.</p>
        ) : null}
        {error ? (
          <p role="alert" className="text-[12.5px] font-medium text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </ConfirmDialog>
  );
}
