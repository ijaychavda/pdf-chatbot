"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Check, FileText, Lock, Sparkles } from "lucide-react";
import { BrandMark } from "@/components/ui/primitives";

const EASE: [number, number, number, number] = [0.23, 1, 0.32, 1];

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="auth-ambient grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* Editorial panel */}
      <aside className="relative hidden overflow-hidden bg-[#060608] px-14 py-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-24 -top-24 h-[420px] w-[420px] rounded-full bg-[#0a84ff]/30 blur-[110px]" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 h-[420px] w-[420px] rounded-full bg-[#6e3aff]/25 blur-[120px]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />

        <Link href="/" className="relative z-10 flex items-center gap-2.5">
          <BrandMark size={32} />
          <span className="text-[15px] font-semibold tracking-[-0.02em]">PDF Chatbot</span>
        </Link>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: EASE }}
          className="relative z-10 max-w-lg"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
            Private RAG workspace
          </p>
          <h1 className="mt-5 text-[52px] font-semibold leading-[1.02] tracking-[-0.055em] xl:text-[64px]">
            Every answer.
            <br />
            <span className="bg-gradient-to-r from-white via-[#8ec5ff] to-[#b9a6ff] bg-clip-text text-transparent">
              Grounded in your PDFs.
            </span>
          </h1>
          <p className="mt-6 max-w-md text-[16px] leading-relaxed text-white/55">
            Upload your documents. Ask anything. Get cited answers, quizzes,
            flashcards, and a study workspace that remembers the source.
          </p>
          <div className="mt-9 space-y-3.5">
            {[
              [Sparkles, "Hybrid semantic + keyword retrieval"],
              [FileText, "Clickable citations to the exact page"],
              [Lock, "Private library with secure sessions"],
            ].map(([Icon, text]) => {
              const I = Icon as typeof Sparkles;
              return (
                <div key={text as string} className="flex items-center gap-3 text-[13.5px] text-white/70">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10">
                    <I className="h-3 w-3 text-white" />
                  </span>
                  {text as string}
                </div>
              );
            })}
          </div>
        </motion.div>

        <div className="relative z-10 flex items-center gap-2 text-[12px] text-white/40">
          <Check className="h-3.5 w-3.5" />
          Trusted by students, researchers, and teams
        </div>
      </aside>

      {/* Form panel */}
      <main className="relative flex flex-col items-center justify-center px-5 py-10 sm:px-10">
        <Link href="/" className="mb-8 flex items-center gap-2 lg:hidden">
          <BrandMark size={32} />
          <span className="text-[15px] font-semibold tracking-[-0.02em]">PDF Chatbot</span>
        </Link>
        <motion.div
          initial={{ opacity: 0, y: 18, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.65, ease: EASE }}
          className="w-full max-w-[420px]"
        >
          <div className="mb-7">
            <p className="apple-eyebrow">{title}</p>
            <h2 className="mt-2 text-[34px] font-semibold leading-[1.06] tracking-[-0.045em] sm:text-[40px]">
              {subtitle}
            </h2>
          </div>
          {children}
        </motion.div>
      </main>
    </div>
  );
}
