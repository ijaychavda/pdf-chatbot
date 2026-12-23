"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Bookmark, Eye, FileText, GraduationCap, Lock, MessageSquareText, ShieldCheck } from "lucide-react";
import { ApiError, fetchPublicShare } from "@/lib/api";
import { errorMessage, formatDateTime, formatRelative } from "@/lib/format";
import type { PublicShareResponse } from "@/lib/types";
import { Markdown } from "@/components/chat/markdown";
import { BrandLockup } from "@/components/ui/brand";
import { Button } from "@/components/ui/button";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";

type SharedMessage = {
  id: string;
  role: string;
  content: string;
  created_at: string | null;
  citations?: Array<{ citation_num: number; document_name: string; page: number; section: string | null; snippet: string }>;
};

type SharedResource = {
  type: string;
  title?: string;
  name?: string;
  content?: string;
  tags?: string[];
  citations?: Array<{ document_name: string; page?: number; page_number?: number; section?: string | null; snippet: string; num?: number; citation_num?: number }>;
  messages?: SharedMessage[];
  summary_text?: string | null;
  insights?: { key_numbers?: string[]; dates?: string[]; entities?: string[] };
  starter_questions?: string[];
  documents?: Array<{ id: string; title: string; page_count?: number | null; summary_text?: string | null; tags?: string[] }>;
  questions?: Array<{ id: string; question: string; question_type: string; options: Record<string, string> }>;
  status?: string;
  percentage?: number;
  score?: number;
  total?: number;
  page_count?: number | null;
};

export default function PublicSharePage() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? "";
  const [data, setData] = useState<PublicShareResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(
    async (pw?: string) => {
      if (!token) return;
      setSubmitting(true);
      setError(null);
      try {
        const res = await fetchPublicShare(token, pw);
        setData(res);
        setNeedsPassword(false);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          const body = err.details as { detail?: string } | null;
          if (body?.detail === "password_required") {
            setNeedsPassword(true);
            setError(pw ? "That password isn't correct. Try again." : null);
          } else {
            setError("That password isn't correct. Try again.");
            setNeedsPassword(true);
          }
        } else {
          setError(errorMessage(err));
        }
      } finally {
        setLoading(false);
        setSubmitting(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const submitPassword = (event: FormEvent) => {
    event.preventDefault();
    if (!password.trim()) return;
    void load(password);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[880px] px-4 py-10 sm:px-6">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="mt-4 h-10 w-2/3" />
        <Skeleton className="mt-6 h-48 w-full rounded-[20px]" />
      </div>
    );
  }

  const resource = data?.resource as SharedResource | undefined;
  const title = resource?.title || resource?.name || "Shared item";

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="ios-glass-strong sticky top-0 z-20 flex h-14 items-center justify-between border-x-0 border-t-0 px-4 sm:px-6">
        <BrandLockup subtitle="Shared link" />
        <Link href="/login" className="text-[13px] font-semibold text-accent hover:underline">
          Open PDFChat
        </Link>
      </header>

      <main className="mx-auto w-full max-w-[920px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
        {needsPassword ? (
          <div className="mx-auto mt-10 max-w-[420px] rounded-[24px] bg-surface p-6 text-center shadow-float dark:border dark:border-white/[0.08]">
            <span className="mx-auto grid size-12 place-items-center rounded-[16px] bg-accent-soft text-accent">
              <Lock className="size-6" />
            </span>
            <h1 className="mt-4 text-[20px] font-semibold text-primary">Password protected</h1>
            <p className="mt-1.5 text-[13.5px] text-muted">Enter the password you received to view this shared item.</p>
            <form className="mt-4 space-y-3 text-left" onSubmit={submitPassword}>
              {error ? <InlineError message={error} /> : null}
              <input
                type="password"
                className="input-base w-full"
                placeholder="Share password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoFocus
              />
              <Button type="submit" fullWidth loading={submitting}>
                Unlock
              </Button>
            </form>
          </div>
        ) : error ? (
          <EmptyState
            icon={<ShieldCheck />}
            title="This link isn't available"
            description={error}
          />
        ) : !resource ? (
          <EmptyState icon={<ShieldCheck />} title="Nothing to show" description="This shared link is empty." />
        ) : (
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-faint">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-accent">
                {resource.type === "conversation" ? <MessageSquareText className="size-3.5" /> : null}
                {resource.type === "saved_note" ? <Bookmark className="size-3.5" /> : null}
                {resource.type === "quiz" ? <GraduationCap className="size-3.5" /> : null}
                {resource.type === "document" || resource.type === "collection" ? <FileText className="size-3.5" /> : null}
                {resource.type.replace("_", " ")}
              </span>
              <span className="inline-flex items-center gap-1 font-medium normal-case tracking-normal text-faint">
                <Eye className="size-3.5" /> {data?.view_count} views
              </span>
            </div>
            <h1 className="mt-3 text-[28px] font-bold leading-tight tracking-[-0.025em] text-primary sm:text-[34px]">
              {title}
            </h1>
            {data?.shared_at ? (
              <p className="mt-1.5 text-[13px] text-muted">
                Shared {formatRelative(data.shared_at)}
                {data.expires_at ? ` · expires ${formatDateTime(data.expires_at)}` : ""}
              </p>
            ) : null}

            {resource.type === "conversation" ? (
              <div className="mt-6 space-y-4">
                {(resource.messages || []).map((message) => (
                  <div
                    key={message.id}
                    className={
                      message.role === "user"
                        ? "ml-auto max-w-[85%] rounded-[20px] rounded-br-[6px] bg-accent px-4 py-3 text-[14px] leading-relaxed text-on-accent"
                        : "max-w-[92%] rounded-[20px] rounded-bl-[6px] bg-surface px-4 py-4 shadow-card dark:border dark:border-white/[0.06]"
                    }
                  >
                    {message.role === "assistant" ? (
                      <Markdown content={message.content} />
                    ) : (
                      <p className="whitespace-pre-wrap">{message.content}</p>
                    )}
                    {message.citations && message.citations.length > 0 ? (
                      <div className="mt-3 space-y-1.5 border-t border-separator pt-3">
                        {message.citations.map((citation) => (
                          <p key={citation.citation_num} className="text-[12px] leading-relaxed text-muted">
                            <span className="font-semibold text-primary">[{citation.citation_num}]</span> {citation.document_name} · p.{citation.page}
                            {citation.section ? ` · ${citation.section}` : ""} — &ldquo;{citation.snippet}&rdquo;
                          </p>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}

            {resource.type === "saved_note" ? (
              <article className="mt-6 rounded-[22px] bg-surface p-5 shadow-card dark:border dark:border-white/[0.06] sm:p-7">
                {resource.tags && resource.tags.length > 0 ? (
                  <div className="mb-3 flex flex-wrap gap-1.5">
                    {resource.tags.map((tag) => (
                      <span key={tag} className="rounded-full bg-fill px-2.5 py-1 text-[11.5px] font-semibold text-muted">#{tag}</span>
                    ))}
                  </div>
                ) : null}
                <Markdown content={resource.content || ""} />
                {resource.citations && resource.citations.length > 0 ? (
                  <div className="mt-5 border-t border-separator pt-4">
                    <h2 className="text-[13px] font-semibold uppercase tracking-[0.05em] text-faint">Sources</h2>
                    <div className="mt-2 space-y-2">
                      {resource.citations.map((citation, index) => (
                        <p key={index} className="text-[12.5px] leading-relaxed text-muted">
                          <span className="font-semibold text-primary">[{citation.num || citation.citation_num || index + 1}]</span>{" "}
                          {citation.document_name} · p.{citation.page || citation.page_number}
                          {citation.section ? ` · ${citation.section}` : ""} — &ldquo;{citation.snippet}&rdquo;
                        </p>
                      ))}
                    </div>
                  </div>
                ) : null}
              </article>
            ) : null}

            {resource.type === "document" ? (
              <div className="mt-6 space-y-4">
                <section className="rounded-[22px] bg-surface p-5 shadow-card dark:border dark:border-white/[0.06] sm:p-6">
                  <h2 className="text-[15.5px] font-semibold text-primary">Summary</h2>
                  <p className="mt-2 text-[14px] leading-relaxed text-secondary">
                    {resource.summary_text || "No summary is available for this document."}
                  </p>
                  {resource.page_count ? (
                    <p className="mt-2 text-[12px] text-faint">{resource.page_count} pages</p>
                  ) : null}
                </section>
                {resource.insights && (resource.insights.key_numbers?.length || resource.insights.dates?.length || resource.insights.entities?.length) ? (
                  <section className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    {[
                      { title: "Key numbers", values: resource.insights.key_numbers || [] },
                      { title: "Dates", values: resource.insights.dates || [] },
                      { title: "Entities", values: resource.insights.entities || [] },
                    ].map((group) => (
                      <div key={group.title} className="rounded-[18px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06]">
                        <h3 className="text-[12.5px] font-semibold uppercase tracking-[0.05em] text-faint">{group.title}</h3>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {group.values.length === 0 ? (
                            <span className="text-[12.5px] text-faint">None found</span>
                          ) : (
                            group.values.map((value) => (
                              <span key={value} className="rounded-full bg-fill px-2.5 py-1 text-[12px] font-medium text-secondary">{value}</span>
                            ))
                          )}
                        </div>
                      </div>
                    ))}
                  </section>
                ) : null}
                {resource.starter_questions && resource.starter_questions.length > 0 ? (
                  <section className="rounded-[22px] bg-surface p-5 shadow-card dark:border dark:border-white/[0.06]">
                    <h2 className="text-[15.5px] font-semibold text-primary">Starter questions</h2>
                    <ul className="mt-2.5 space-y-1.5 text-[13.5px] leading-relaxed text-secondary">
                      {resource.starter_questions.map((question) => (
                        <li key={question}>• {question}</li>
                      ))}
                    </ul>
                  </section>
                ) : null}
              </div>
            ) : null}

            {resource.type === "collection" ? (
              <div className="mt-6 space-y-3">
                {(resource.documents || []).length === 0 ? (
                  <EmptyState icon={<FileText />} title="No ready documents in this collection" />
                ) : (
                  (resource.documents || []).map((doc) => (
                    <div key={doc.id} className="rounded-[18px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06]">
                      <h2 className="text-[15px] font-semibold text-primary">{doc.title}</h2>
                      <p className="mt-1 text-[12px] text-faint">{doc.page_count || 0} pages</p>
                      {doc.summary_text ? (
                        <p className="mt-2 text-[13.5px] leading-relaxed text-secondary">{doc.summary_text}</p>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            ) : null}

            {resource.type === "quiz" ? (
              <div className="mt-6 space-y-3">
                {resource.status === "completed" ? (
                  <div className="rounded-[18px] bg-success-soft p-4 text-[14px] font-semibold text-success">
                    Score: {resource.score}/{resource.total} ({Math.round(resource.percentage || 0)}%)
                  </div>
                ) : null}
                {(resource.questions || []).map((question, index) => (
                  <div key={question.id} className="rounded-[18px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06]">
                    <p className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-faint">
                      Question {index + 1} · {question.question_type.replace("_", " ")}
                    </p>
                    <p className="mt-1.5 text-[14.5px] font-semibold leading-snug text-primary">{question.question}</p>
                    {question.question_type === "mcq" ? (
                      <div className="mt-2 space-y-1 text-[13px] text-secondary">
                        {Object.entries(question.options || {}).map(([label, value]) => (
                          <p key={label}>
                            <span className="font-semibold text-primary">{label}.</span> {value}
                          </p>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </main>
    </div>
  );
}
