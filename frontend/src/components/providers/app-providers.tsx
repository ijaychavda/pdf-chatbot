"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { AuthProvider } from "@/components/providers/auth-provider";
import { ThemeProvider, useTheme } from "@/components/providers/theme-provider";
import { ToastProvider } from "@/components/providers/toast-provider";
import { UploadProvider } from "@/components/providers/upload-provider";
import { CommandPaletteProvider } from "@/components/layout/command-palette";
import { UploadQueueSheet } from "@/components/pdf/upload-queue-sheet";

function MotionPreference({ children }: { children: ReactNode }) {
  const { reduceMotion } = useTheme();
  return <MotionConfig reducedMotion={reduceMotion ? "always" : "user"}>{children}</MotionConfig>;
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <AuthProvider>
        <ThemeProvider>
          <MotionPreference>
            <UploadProvider>
              <CommandPaletteProvider>
                {children}
                <UploadQueueSheet />
              </CommandPaletteProvider>
            </UploadProvider>
          </MotionPreference>
        </ThemeProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
