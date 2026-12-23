"use client";

import { CloudUpload, FileUp, Plus } from "lucide-react";
import { useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { useUpload } from "@/components/providers/upload-provider";
import { cn } from "@/lib/format";

interface UploadDropzoneProps {
  collectionId?: string | null;
  variant?: "hero" | "compact";
  className?: string;
}

export function UploadDropzone({ collectionId = null, variant = "hero", className }: UploadDropzoneProps) {
  const { uploadFiles } = useUpload();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const depthRef = useRef(0);

  const openPicker = () => inputRef.current?.click();

  const handleFiles = (files: FileList | File[] | null) => {
    if (!files) return;
    const list = Array.from(files);
    if (list.length === 0) return;
    void uploadFiles(list, { collectionId });
    if (inputRef.current) inputRef.current.value = "";
  };

  const onDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    depthRef.current += 1;
    setDragging(true);
  };
  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    depthRef.current = Math.max(0, depthRef.current - 1);
    if (depthRef.current === 0) setDragging(false);
  };
  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  };
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    depthRef.current = 0;
    setDragging(false);
    handleFiles(event.dataTransfer?.files ?? null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openPicker();
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Upload documents"
      onClick={openPicker}
      onKeyDown={onKeyDown}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={cn(
        "group relative w-full cursor-pointer select-none overflow-hidden rounded-[20px] border-2 border-dashed transition-all duration-200",
        dragging
          ? "scale-[1.005] border-accent bg-accent-soft"
          : "border-separator-strong bg-surface/70 hover:border-accent/60 hover:bg-surface dark:bg-surface/60",
        variant === "hero" ? "ios-glass px-5 py-6 sm:px-7 sm:py-7" : "px-4 py-3.5",
        className,
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.txt,.md,.csv,.docx,.pptx,.xlsx,application/pdf,text/plain,text/markdown,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        multiple
        className="hidden"
        onChange={(event) => handleFiles(event.target.files)}
      />
      {variant === "hero" ? (
        <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <div
            className={cn(
              "grid size-14 shrink-0 place-items-center rounded-[18px] bg-accent-soft text-accent transition-transform duration-200",
              dragging ? "scale-110" : "group-hover:scale-105",
            )}
          >
            <CloudUpload className="size-7" strokeWidth={1.9} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[16px] font-semibold tracking-[-0.01em] text-primary">
              {dragging ? "Drop your files to upload" : "Drop PDFs, Office docs, and text files here"}
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              PDF, DOCX, PPTX, XLSX, TXT, MD, CSV · up to 50 MB each · multi-file upload supported
            </p>
          </div>
          <span className="press pointer-events-none inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-accent px-4 text-[14px] font-semibold text-on-accent shadow-[0_1px_2px_rgba(0,0,0,0.1)]">
            <FileUp className="size-4" />
            Choose files
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-accent-soft text-accent">
            {dragging ? <CloudUpload className="size-[18px]" /> : <Plus className="size-[18px]" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-semibold text-primary">
              {dragging ? "Drop files to upload" : "Drag & drop files here to upload"}
            </p>
            <p className="truncate text-[12px] text-muted">Multiple files · up to 50 MB each</p>
          </div>
          <span className="hidden text-[13px] font-semibold text-accent sm:inline">Browse</span>
        </div>
      )}
    </div>
  );
}
