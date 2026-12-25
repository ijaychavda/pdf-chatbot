"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  BrainCircuit,
  Check,
  FileText,
  Lock,
  MessageSquareText,
  Quote,
  Search,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { useAuth } from "@/components/providers";
import { BrandMark } from "@/components/ui/primitives";
import Loader from "@/components/kokonutui/loader";

const EASE: [number, number, number, number] = [0.23, 1, 0.32, 1];

const FEATURES = [
  {
    icon: Search,
    title: "Hybrid retrieval",
    copy: "Dense semantic embeddings meet keyword search, reranking, and MMR so the right passage surfaces first.",
  },
  {
    icon: MessageSquareText,
    title: "Answers with receipts",
    copy: "Every claim links back to the page it came from. Open the PDF beside the chat and verify in one click.",
  },
  {
    icon: BrainCircuit,
    title: "Study that adapts",
    copy: "Turn any document into Q&A banks, interactive quizzes, flashcards, and focused study sessions.",
  },
  {
    icon: Zap,
    title: "Fast by default",
    copy: "Streaming answers, local-first indexing, and an interface designed to stay out of your way.",
  },
];

const CHAPTERS = [
  {
    step: "01",
    kicker: "Upload",
    title: "Bring every source together.",
    copy: "Drop PDFs, contracts, papers, slides, or notes. Text, tables, and scanned pages are extracted, chunked, and indexed automatically.",
  },
  {
    step: "02",
    kicker: "Ask",
    title: "Ask like you talk.",
    copy: "Choose one document or your whole library. Get a direct answer with clickable citations, follow-up questions, and the exact source page.",
  },
  {
    step: "03",
    kicker: "Understand",
    title: "Turn answers into knowledge.",
    copy: "Compare documents, generate quizzes, review flashcards, and save the insights worth returning to.",
  },
];

function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 28, filter: "blur(6px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.75, delay, ease: EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const mockupY = useTransform(
    scrollY,
    [0, 700],
    reduceMotion ? [0, 0] : [0, 80],
  );
  const mockupScale = useTransform(
    scrollY,
    [0, 700],
    reduceMotion ? [1, 1] : [1, 0.95],
  );

  useEffect(() => {
    if (!loading && user) {
      router.replace(user.force_password_reset ? "/settings" : "/dashboard");
    }
  }, [user, loading, router]);

  if (loading || user) {
    return (
      <div className="apple-canvas flex min-h-screen items-center justify-center">
        <Loader
          size="md"
          title="PDF Chatbot"
          subtitle="Opening your private RAG workspace"
        />
      </div>
    );
  }

  return (
    <div className="apple-canvas min-h-screen overflow-x-hidden text-[var(--text-primary)] selection:bg-[var(--accent-soft)]">
      {/* Global nav */}
      <header className="fixed inset-x-0 top-0 z-50">
        <div className="mx-auto flex h-12 max-w-6xl items-center justify-between px-5 sm:px-8">
          <div className="pointer-events-none absolute inset-0 -z-10 bg-[var(--bg-glass)] backdrop-blur-2xl saturate-150" />
          <Link href="/" className="flex items-center gap-2">
            <BrandMark size={24} />
            <span className="text-[14px] font-semibold tracking-[-0.02em]">
              PDF Chatbot
            </span>
          </Link>
          <nav className="hidden items-center gap-7 text-[12px] text-[var(--text-secondary)] md:flex">
            <a href="#overview" className="transition hover:text-[var(--text-primary)]">Overview</a>
            <a href="#workflow" className="transition hover:text-[var(--text-primary)]">How it works</a>
            <a href="#features" className="transition hover:text-[var(--text-primary)]">Features</a>
            <a href="#privacy" className="transition hover:text-[var(--text-primary)]">Privacy</a>
          </nav>
          <div className="flex items-center gap-5 text-[12px]">
            <Link href="/login" className="text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]">
              Sign in
            </Link>
            <Link href="/signup" className="inline-flex items-center gap-1 font-medium text-[var(--accent)] transition hover:opacity-70">
              Get started <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section id="overview" className="relative px-5 pb-24 pt-32 sm:px-8 sm:pt-40">
        <div className="pointer-events-none absolute left-1/2 top-24 -z-10 h-[460px] w-[760px] max-w-[92vw] -translate-x-1/2 rounded-full bg-[var(--accent)]/10 blur-[110px]" />
        <div className="mx-auto max-w-5xl text-center">
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE }}
            className="apple-eyebrow"
          >
            Private RAG workspace
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 26, filter: "blur(10px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.9, delay: 0.08, ease: EASE }}
            className="apple-hero-title mx-auto mt-5 max-w-6xl"
          >
            Every answer.
            <br />
            <span className="apple-gradient-text">Grounded in your PDFs.</span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.22, ease: EASE }}
            className="mx-auto mt-7 max-w-2xl text-[17px] leading-relaxed text-[var(--text-secondary)] sm:text-[20px]"
          >
            Upload your documents. Ask anything. Get cited answers, quizzes,
            flashcards, and a study workspace that remembers the source.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.34, ease: EASE }}
            className="mt-9 flex flex-wrap items-center justify-center gap-x-8 gap-y-4"
          >
            <Link
              href="/signup"
              className="ios-btn-primary inline-flex items-center gap-2 px-7 py-3 text-[15px]"
            >
              Start for free
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-[15px] font-medium text-[var(--accent)] transition hover:opacity-70"
            >
              Sign in to your workspace
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </motion.div>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.55, duration: 0.8 }}
            className="mt-5 text-[12px] text-[var(--text-tertiary)]"
          >
            No credit card · Private library · PDF, DOCX, PPTX, XLSX, TXT, MD
          </motion.p>
        </div>

        {/* Product mockup */}
        <motion.div
          style={{ y: mockupY, scale: mockupScale }}
          initial={{ opacity: 0, y: 60 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, delay: 0.45, ease: EASE }}
          className="relative mx-auto mt-20 max-w-5xl"
        >
          <div className="apple-surface relative overflow-hidden p-2 sm:p-3">
            <div className="ios-glass flex items-center gap-2 rounded-[22px] border-b border-[var(--separator)] px-4 py-2.5">
              <div className="flex gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--separator)]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--separator)]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--separator)]" />
              </div>
              <span className="mx-auto rounded-full bg-[var(--bg-secondary)]/70 px-4 py-1 text-[11px] text-[var(--text-secondary)]">
                pdfchat.app / workspace / helios-report.pdf
              </span>
            </div>
            <div className="grid gap-3 p-3 sm:grid-cols-12 sm:p-4">
              <div className="hidden rounded-[22px] bg-[var(--bg-secondary)]/60 p-4 sm:col-span-3 sm:block">
                <div className="flex items-center gap-2">
                  <BrandMark size={24} />
                  <span className="text-[12px] font-semibold">Library</span>
                </div>
                <div className="mt-5 space-y-2">
                  {["Helios Solar Report", "Q3 Budget Review", "Study Notes", "Contract v4"].map((name, i) => (
                    <div
                      key={name}
                      className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-[11.5px] ${i === 0 ? "bg-[var(--bg-surface)] font-semibold shadow-sm" : "text-[var(--text-secondary)]"}`}
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{name}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-[22px] border border-[var(--separator)] bg-[var(--bg-surface)] p-4 sm:col-span-9 sm:p-6">
                <div className="ml-auto max-w-[75%] rounded-[18px] rounded-br-md bg-[var(--accent)] px-4 py-2.5 text-[13px] text-white">
                  What is the Helios solar budget and when did it launch?
                </div>
                <div className="mt-5 flex gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0A84FF] to-[#5E5CE6] text-white">
                    <Sparkles className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="rounded-[18px] rounded-tl-md bg-[var(--bg-secondary)]/60 px-4 py-3 text-[13px] leading-relaxed">
                      The Helios solar project has a budget of{" "}
                      <strong>$42 million</strong> and launched in{" "}
                      <strong>June 2024</strong>.
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--separator)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)]">
                        <Quote className="h-3 w-3 text-[var(--accent)]" />
                        Helios report · p. 12
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--separator)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)]">
                        <Quote className="h-3 w-3 text-[var(--accent)]" />
                        Budget review · p. 3
                      </span>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {["Compare with Nimbus", "Generate a quiz", "Save to bookmarks"].map((f) => (
                        <span key={f} className="rounded-full bg-[var(--accent-soft)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--accent)]">
                          {f}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="apple-float pointer-events-none absolute -left-4 top-1/3 hidden rounded-2xl border border-[var(--separator)] bg-[var(--bg-glass-strong)] px-3.5 py-2.5 text-[11.5px] font-medium shadow-[var(--shadow-float)] backdrop-blur-2xl sm:flex sm:items-center sm:gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--success)]" />
            100% cited answers
          </div>
          <div className="apple-float pointer-events-none absolute -right-5 bottom-16 hidden rounded-2xl border border-[var(--separator)] bg-[var(--bg-glass-strong)] px-3.5 py-2.5 text-[11.5px] font-medium shadow-[var(--shadow-float)] backdrop-blur-2xl [animation-delay:1.6s] sm:flex sm:items-center sm:gap-2">
            <BrainCircuit className="h-4 w-4 text-[var(--indigo)]" />
            Quiz generated in seconds
          </div>
        </motion.div>
      </section>

      {/* Statement strip */}
      <section className="border-y border-[var(--separator)] bg-[var(--bg-surface)]/60">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-y-10 px-5 py-16 text-center sm:px-8 lg:grid-cols-4">
          {[
            ["Hybrid", "semantic + keyword RAG"],
            ["Instant", "clickable page citations"],
            ["Multi-format", "PDF, DOCX, PPTX, XLSX"],
            ["All-in-one", "chat, quiz, flashcards"],
          ].map(([big, small], i) => (
            <Reveal key={big} delay={i * 0.07}>
              <p className="text-[28px] font-semibold tracking-[-0.04em] sm:text-[34px]">{big}</p>
              <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{small}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Scroll story */}
      <section id="workflow" className="mx-auto max-w-6xl px-5 py-28 sm:px-8 sm:py-36">
        <Reveal className="max-w-3xl">
          <p className="apple-eyebrow">How it works</p>
          <h2 className="apple-section-title mt-4">
            From document
            <br />
            to understanding.
          </h2>
          <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-[var(--text-secondary)]">
            One calm workspace takes you from a folder of files to answers you
            can trust — and remember.
          </p>
        </Reveal>

        <div className="mt-20 space-y-24 sm:space-y-36">
          {CHAPTERS.map((chapter, idx) => (
            <div
              key={chapter.step}
              className={`grid items-center gap-10 lg:grid-cols-2 lg:gap-20 ${idx % 2 === 1 ? "lg:[&>*:first-child]:order-2" : ""}`}
            >
              <Reveal>
                <div className="flex items-center gap-3">
                  <span className="text-[13px] font-semibold tabular-nums text-[var(--accent)]">
                    {chapter.step}
                  </span>
                  <span className="h-px w-8 bg-[var(--separator)]" />
                  <span className="apple-eyebrow">{chapter.kicker}</span>
                </div>
                <h3 className="mt-5 text-[32px] font-semibold leading-[1.08] tracking-[-0.04em] sm:text-[46px]">
                  {chapter.title}
                </h3>
                <p className="mt-5 max-w-md text-[16px] leading-relaxed text-[var(--text-secondary)] sm:text-[17px]">
                  {chapter.copy}
                </p>
              </Reveal>
              <Reveal delay={0.12}>
                {idx === 0 && (
                  <div className="apple-surface p-5 sm:p-7">
                    <div className="flex items-center justify-between">
                      <p className="text-[13px] font-semibold">Upload documents</p>
                      <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)]">Ready</span>
                    </div>
                    <div className="mt-5 rounded-[22px] border border-dashed border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 px-5 py-9 text-center">
                      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--bg-surface)] text-[var(--accent)] shadow-sm">
                        <FileText className="h-5 w-5" />
                      </div>
                      <p className="text-[14px] font-medium">Drop PDFs or documents here</p>
                      <p className="mt-1 text-[12px] text-[var(--text-secondary)]">Indexed in seconds · 10 files at a time</p>
                    </div>
                    <div className="mt-4 space-y-2">
                      {["Helios Solar Report.pdf", "Q3 Budget Review.pdf"].map((f) => (
                        <div key={f} className="flex items-center gap-3 rounded-2xl bg-[var(--bg-secondary)]/60 px-3.5 py-3">
                          <FileText className="h-4 w-4 text-[var(--accent)]" />
                          <span className="flex-1 truncate text-[12.5px] font-medium">{f}</span>
                          <Check className="h-4 w-4 text-[var(--success)]" />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {idx === 1 && (
                  <div className="apple-surface p-5 sm:p-7">
                    <div className="rounded-[20px] bg-[var(--bg-secondary)]/55 p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">Question</p>
                      <p className="mt-1.5 text-[14px] font-medium">Compare the Helios and Nimbus energy outputs.</p>
                    </div>
                    <div className="mt-4 rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-4">
                      <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--accent)]">
                        <Sparkles className="h-3.5 w-3.5" /> Grounded answer
                      </div>
                      <p className="mt-2.5 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
                        Helios budgets <strong className="text-[var(--text-primary)]">$42M</strong> for solar,
                        while Nimbus runs <strong className="text-[var(--text-primary)]">18 turbines</strong> at
                        90 MW.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent)]">Helios · p.12</span>
                        <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent)]">Nimbus · p.4</span>
                      </div>
                    </div>
                  </div>
                )}
                {idx === 2 && (
                  <div className="apple-surface p-5 sm:p-7">
                    <div className="flex items-center justify-between">
                      <p className="text-[13px] font-semibold">Quiz · Helios Report</p>
                      <span className="text-[12px] font-semibold tabular-nums text-[var(--accent)]">3 / 3</span>
                    </div>
                    <div className="mt-5 space-y-3">
                      <div className="rounded-[18px] border border-[var(--separator)] bg-[var(--bg-surface)] p-4">
                        <p className="text-[13px] font-medium">What is the Helios solar budget?</p>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <span className="rounded-xl border border-[var(--success)]/35 bg-[var(--success-soft)] px-3 py-2 text-[12px] font-medium text-[var(--success)]">$42 million</span>
                          <span className="rounded-xl bg-[var(--bg-secondary)]/60 px-3 py-2 text-[12px] text-[var(--text-secondary)]">$18 million</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 rounded-[18px] bg-[var(--bg-secondary)]/55 px-4 py-3">
                        <BookOpen className="h-4 w-4 text-[var(--indigo)]" />
                        <span className="text-[12.5px] text-[var(--text-secondary)]">6 flashcards generated</span>
                      </div>
                    </div>
                  </div>
                )}
              </Reveal>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="bg-[var(--bg-surface)]/70 py-28 sm:py-36">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <Reveal className="max-w-2xl">
            <p className="apple-eyebrow">Built for depth</p>
            <h2 className="apple-section-title mt-4">Thoughtful in every detail.</h2>
          </Reveal>
          <div className="mt-14 grid gap-4 sm:grid-cols-2">
            {FEATURES.map((feature, i) => {
              const Icon = feature.icon;
              return (
                <Reveal key={feature.title} delay={i * 0.08}>
                  <div className="apple-card-hover ios-card h-full p-7 sm:p-8">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-5 text-[21px] font-semibold tracking-[-0.03em]">{feature.title}</h3>
                    <p className="mt-2 text-[14.5px] leading-relaxed text-[var(--text-secondary)]">{feature.copy}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* Privacy */}
      <section id="privacy" className="mx-auto max-w-6xl px-5 py-28 sm:px-8 sm:py-36">
        <Reveal>
          <div className="relative overflow-hidden rounded-[36px] bg-[#0b0b0f] px-7 py-14 text-white sm:px-14 sm:py-20">
            <div className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-[#2997ff]/25 blur-[90px]" />
            <div className="pointer-events-none absolute -bottom-28 -left-16 h-80 w-80 rounded-full bg-[#7c4dff]/20 blur-[100px]" />
            <div className="relative grid gap-12 lg:grid-cols-2 lg:items-center">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/45">Private by design</p>
                <h2 className="mt-4 text-[36px] font-semibold leading-[1.05] tracking-[-0.045em] sm:text-[52px]">
                  Your documents stay yours.
                </h2>
                <p className="mt-5 max-w-md text-[16px] leading-relaxed text-white/60">
                  Every retrieval, answer, and study item is scoped to your
                  account. Sessions are protected with secure cookies and CSRF
                  protection — no tracking scripts, no noise.
                </p>
                <Link href="/signup" className="mt-8 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-[14px] font-semibold text-black transition hover:opacity-85">
                  Create your workspace <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              <div className="space-y-3">
                {[
                  [Lock, "Encrypted sessions", "HttpOnly cookies, CSRF tokens, and revocable devices."],
                  [ShieldCheck, "Grounded by default", "Strict retrieval refuses to invent answers when evidence is thin."],
                  [FileText, "Your library, exportable", "Download your data and documents whenever you want."],
                ].map(([Icon, title, copy]) => {
                  const I = Icon as typeof Lock;
                  return (
                    <div key={title as string} className="flex gap-4 rounded-[22px] border border-white/10 bg-white/[0.055] p-5 backdrop-blur-xl">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white">
                        <I className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-[14.5px] font-semibold">{title as string}</p>
                        <p className="mt-1 text-[12.5px] leading-relaxed text-white/55">{copy as string}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* Final CTA */}
      <section className="px-5 pb-32 text-center sm:px-8">
        <Reveal className="mx-auto max-w-4xl">
          <p className="apple-eyebrow">Ready when you are</p>
          <h2 className="apple-section-title mt-5">
            Read less.
            <br />
            <span className="apple-gradient-text">Know more.</span>
          </h2>
          <p className="mx-auto mt-6 max-w-xl text-[17px] leading-relaxed text-[var(--text-secondary)]">
            Start with one PDF. Ask your first question in under a minute.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
            <Link href="/signup" className="ios-btn-primary inline-flex items-center gap-2 px-7 py-3 text-[15px]">
              Start for free <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/login" className="apple-link text-[15px]">
              Already have an account?
            </Link>
          </div>
        </Reveal>
      </section>

      <footer className="border-t border-[var(--separator)] px-5 py-8 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-[12px] text-[var(--text-tertiary)] sm:flex-row">
          <div className="flex items-center gap-2">
            <BrandMark size={20} />
            <span>PDF Chatbot · Private RAG workspace</span>
          </div>
          <div className="flex gap-6">
            <Link href="/login" className="hover:text-[var(--text-primary)]">Sign in</Link>
            <Link href="/signup" className="hover:text-[var(--text-primary)]">Create account</Link>
            <Link href="/forgot-password" className="hover:text-[var(--text-primary)]">Reset password</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
