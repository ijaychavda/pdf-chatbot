from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta

from app.models import utcnow


@dataclass
class SM2Result:
    interval_days: int
    ease_factor: float
    repetitions: int
    next_review_at: datetime


def schedule_sm2(
    *,
    quality: int,
    repetitions: int,
    interval_days: int,
    ease_factor: float,
    now: datetime | None = None,
) -> SM2Result:
    """SuperMemo SM-2 spaced repetition scheduling.

    quality: 0 (blackout) .. 5 (perfect recall). Quality below 3 resets repetitions.
    """
    now = now or utcnow()
    q = max(0, min(5, int(quality)))
    ef = float(ease_factor or 2.5)
    ef_new = min(3.0, ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))
    if ef_new < 1.3:
        ef_new = 1.3

    if q < 3:
        reps_new = 0
        interval = 1
    else:
        reps_new = int(repetitions or 0) + 1
        if reps_new == 1:
            interval = 1
        elif reps_new == 2:
            interval = 6
        else:
            interval = max(1, int(round(max(1, int(interval_days or 1)) * ef_new)))
    interval = max(1, min(3650, int(interval)))
    return SM2Result(
        interval_days=int(interval),
        ease_factor=round(ef_new, 4),
        repetitions=reps_new,
        next_review_at=now + timedelta(days=int(interval)),
    )
