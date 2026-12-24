"use client";

import React, { useEffect, useState } from "react";
import { Flame, TrendingUp } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { EmptyState } from "@/components/ui/primitives";

export default function StudyPage() {
  const [data, setData] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    apiFetch<Record<string, unknown>>("/api/v1/quiz/study-analytics").then(setData).catch(() => {});
  }, []);

  const attempts = (data?.trendline as Array<Record<string, unknown>>) || [];
  const mastery = (data?.topic_mastery as Array<Record<string, unknown>>) || [];

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-7 lg:px-8 space-y-5">
      <div>
        <h1 className="text-[32px] sm:text-[36px] font-bold tracking-[-0.03em] leading-tight">Study Analytics</h1>
        <p className="mt-0.5 text-[14px] text-[var(--text-secondary)]">Quiz trends, topic mastery, and your study streak.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="ios-card p-5">
          <p className="text-[12px] font-medium text-[var(--text-secondary)]">Quizzes taken</p>
          <p className="mt-2 text-[30px] font-bold tabular-nums">{Number(data?.quizzes_taken || 0)}</p>
        </div>
        <div className="ios-card p-5">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]"><Flame className="h-3.5 w-3.5 text-[var(--warning)]" /> Weekly streak</p>
          <p className="mt-2 text-[30px] font-bold tabular-nums">{Number(data?.weekly_streak_days || 0)} days</p>
        </div>
        <div className="ios-card p-5">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]"><TrendingUp className="h-3.5 w-3.5 text-[var(--success)]" /> Topics tracked</p>
          <p className="mt-2 text-[30px] font-bold tabular-nums">{mastery.length}</p>
        </div>
      </div>
      {attempts.length === 0 ? (
        <EmptyState icon={<TrendingUp className="h-6 w-6" />} title="No quiz data yet" description="Complete a quiz to unlock score trends and topic mastery." />
      ) : (
        <div className="ios-card overflow-hidden divide-y divide-[var(--separator)]">
          {attempts.map((item, idx) => (
            <div key={idx} className="flex items-center justify-between px-4 py-3 text-[13px]">
              <span className="truncate font-semibold">{String(item.title || "Quiz")}</span>
              <span className="tabular-nums text-[var(--text-secondary)]">{Number(item.score || 0)}/{Number(item.total || 0)} · {Number(item.percentage || 0)}%</span>
            </div>
          ))}
        </div>
      )}
      {mastery.length > 0 ? (
        <div className="ios-card p-5 space-y-3">
          <h2 className="text-[16px] font-bold">Topic mastery</h2>
          {mastery.map((topic, idx) => (
            <div key={idx} className="space-y-1">
              <div className="flex justify-between text-[12.5px]">
                <span className="truncate font-medium">{String(topic.topic || "General")}</span>
                <span className="tabular-nums text-[var(--text-tertiary)]">{Number(topic.accuracy || 0)}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-secondary)]">
                <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${Number(topic.accuracy || 0)}%` }} />
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
