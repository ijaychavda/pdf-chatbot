"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { api } from "@/lib/api";
import { COLLECTION_COLORS, COLLECTION_ICONS, collectionIcon, hexToRgba } from "@/lib/collections";
import { cn, errorMessage } from "@/lib/format";
import type { CollectionOut } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/providers/toast-provider";

interface CollectionDialogProps {
  open: boolean;
  onClose: () => void;
  /** Existing collection to edit; omit to create a new one. */
  collection?: CollectionOut | null;
  onSaved?: (collection: CollectionOut) => void;
}

export function CollectionDialog({ open, onClose, collection = null, onSaved }: CollectionDialogProps) {
  const { toast } = useToast();
  const editing = Boolean(collection);
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLLECTION_COLORS[0].hex);
  const [icon, setIcon] = useState("folder");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(collection?.name ?? "");
    setColor(collection?.color ?? COLLECTION_COLORS[0].hex);
    setIcon(collection?.icon ?? "folder");
    setError(null);
    setBusy(false);
  }, [open, collection]);

  const submit = async () => {
    const cleaned = name.trim();
    if (!cleaned) {
      setError("Give your collection a name.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = collection
        ? await api.collections.update(collection.id, { name: cleaned, color, icon })
        : await api.collections.create({ name: cleaned, color, icon });
      toast.success(editing ? "Collection updated" : "Collection created", cleaned);
      onSaved?.(res.collection);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const PreviewIcon = collectionIcon(icon);

  return (
    <Sheet
      open={open}
      onClose={() => !busy && onClose()}
      title={editing ? "Edit collection" : "New collection"}
      description={
        editing
          ? "Update the name, color, or icon for this folder."
          : "Group related PDFs so you can chat with all of them at once."
      }
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={busy}>
            {editing ? "Save changes" : "Create collection"}
          </Button>
        </>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="flex items-center gap-3">
          <span
            className="grid size-12 shrink-0 place-items-center rounded-[14px] transition-colors"
            style={{ backgroundColor: hexToRgba(color, 0.16), color }}
          >
            <PreviewIcon className="size-[22px]" strokeWidth={2.1} />
          </span>
          <div className="min-w-0 flex-1">
            <label htmlFor="collection-name" className="mb-1.5 block text-[12.5px] font-medium text-muted">
              Name
            </label>
            <input
              id="collection-name"
              className="input-base"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Research Papers, Contracts, Exams"
              maxLength={80}
              autoComplete="off"
              aria-invalid={error ? "true" : undefined}
            />
          </div>
        </div>
        {error ? <p className="text-[13px] font-medium text-danger">{error}</p> : null}

        <div>
          <p className="mb-2 text-[12.5px] font-medium text-muted">Color</p>
          <div className="flex flex-wrap gap-2.5">
            {COLLECTION_COLORS.map((option) => {
              const active = option.hex.toLowerCase() === color.toLowerCase();
              return (
                <button
                  key={option.hex}
                  type="button"
                  aria-label={option.label}
                  aria-pressed={active}
                  title={option.label}
                  onClick={() => setColor(option.hex)}
                  className={cn(
                    "press grid size-9 place-items-center rounded-full transition-transform",
                    active && "ring-2 ring-offset-2 ring-offset-surface",
                  )}
                  style={{ backgroundColor: option.hex, ...(active ? ({ "--tw-ring-color": option.hex } as React.CSSProperties) : {}) }}
                >
                  {active ? <Check className="size-4 text-white" strokeWidth={3} /> : null}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-[12.5px] font-medium text-muted">Icon</p>
          <div className="grid grid-cols-6 gap-2">
            {COLLECTION_ICONS.map((entry) => {
              const Icon = entry.icon;
              const active = entry.id === icon;
              return (
                <button
                  key={entry.id}
                  type="button"
                  aria-label={entry.label}
                  aria-pressed={active}
                  title={entry.label}
                  onClick={() => setIcon(entry.id)}
                  className={cn(
                    "press grid aspect-square place-items-center rounded-[12px] transition-colors",
                    active ? "text-on-accent" : "bg-fill text-muted hover:bg-fill-strong hover:text-primary",
                  )}
                  style={active ? { backgroundColor: color } : undefined}
                >
                  <Icon className="size-[18px]" strokeWidth={2} />
                </button>
              );
            })}
          </div>
        </div>
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Sheet>
  );
}
