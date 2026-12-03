export type Lang = "en" | "ml";
export type Status =
  | "scheduled"
  | "postponed"
  | "cancelled"
  | "in_progress"
  | "awaiting_result"
  | "finalized";
export type Outcome = "home" | "draw" | "away";
export type FirstGoal = "home" | "away" | "nobody";
export function outcome(home: number, away: number): Outcome {
  return home > away ? "home" : home < away ? "away" : "draw";
}
export function points(
  predicted: { home: number; away: number; winner: Outcome; firstGoal: FirstGoal | null } | null,
  result: { home: number; away: number; winner: Outcome; firstGoal: FirstGoal | null },
) {
  if (!predicted) return 0;
  return (
    Number(predicted.home === result.home && predicted.away === result.away) +
    Number(predicted.winner === result.winner) +
    Number(
      predicted.firstGoal !== null &&
        result.firstGoal !== null &&
        predicted.firstGoal === result.firstGoal,
    )
  );
}
export function canPredict(status: Status, kickoff: string, now = new Date()) {
  try {
    const k =
      typeof kickoff === "string" && kickoff.includes(" ") && !kickoff.includes("T")
        ? kickoff.replace(" ", "T")
        : kickoff;
    const kickoffTime = new Date(k).getTime();
    if (isNaN(kickoffTime)) return false;
    return status === "scheduled" && now.getTime() < kickoffTime - 5_400_000;
  } catch {
    return false;
  }
}
export function ranks<T extends { points: number }>(rows: T[]) {
  const sorted = [...rows].sort((a, b) => b.points - a.points);
  let rank = 1;
  return sorted.map((r, i) => {
    if (
      i &&
      r.points !== sorted[i - 1].points
    )
      rank = i + 1;
    return { ...r, rank };
  });
}
export function ist(value: string | Date, lang: Lang = "en") {
  try {
    let d: Date;
    if (value instanceof Date) {
      d = value;
    } else if (typeof value === "string") {
      const normalized =
        value.includes(" ") && !value.includes("T")
          ? value.replace(" ", "T")
          : value;
      d = new Date(normalized);
    } else {
      d = new Date(value);
    }
    if (isNaN(d.getTime())) return "—";
    return (
      new Intl.DateTimeFormat(lang === "ml" ? "ml-IN" : "en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }).format(d) + " IST"
    );
  } catch {
    try {
      const d = new Date(value);
      if (isNaN(d.getTime())) return "—";
      return d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST";
    } catch {
      return String(value ?? "—");
    }
  }
}

export type ResultMatchStage = "league" | "sf_leg1" | "sf_leg2" | "final";

export interface KnockoutContext {
  stage: ResultMatchStage;
  leg1HomeGoals?: number;
  leg1AwayGoals?: number;
  leg1Finalized?: boolean;
}

/**
 * Classifies a fixture as league, SF Leg 1, SF Leg 2 (with Leg 1 aggregate context), or Grand Final.
 */
export function resolveMatchStage(
  fixture: {
    id?: string;
    knockout?: boolean | null;
    match_number?: number | null;
    kickoff?: string | Date;
    home_id?: string;
    away_id?: string;
    round_en?: string | null;
    stage_en?: string | null;
    schedule_note_en?: string | null;
  },
  allFixtures: Array<{
    id?: string;
    knockout?: boolean | null;
    status?: string;
    kickoff?: string | Date;
    home_id?: string;
    away_id?: string;
    result_home?: number | null;
    result_away?: number | null;
    home_goals?: number | null;
    away_goals?: number | null;
  }> = [],
): KnockoutContext {
  if (!fixture.knockout) return { stage: "league" };
  const stageText = String(fixture.stage_en ?? "").toLowerCase();
  const roundText = String(fixture.round_en ?? "").toLowerCase();
  const noteText = String(fixture.schedule_note_en ?? "").toLowerCase();
  const isFinal =
    (stageText.includes("final") && !stageText.includes("semi")) ||
    (roundText.includes("final") && !roundText.includes("semi")) ||
    noteText.includes("grand final") ||
    Number(fixture.match_number) === 35;
  if (isFinal) return { stage: "final" };

  const curKickoff = new Date(fixture.kickoff ?? 0).getTime();
  const leg1 = allFixtures
    .filter(
      (other) =>
        other.id !== fixture.id &&
        Boolean(other.knockout) &&
        other.status !== "cancelled" &&
        ((other.home_id === fixture.home_id && other.away_id === fixture.away_id) ||
          (other.home_id === fixture.away_id && other.away_id === fixture.home_id)) &&
        new Date(other.kickoff ?? 0).getTime() < curKickoff,
    )
    .sort((a, b) => new Date(a.kickoff ?? 0).getTime() - new Date(b.kickoff ?? 0).getTime())[0];

  if (!leg1) return { stage: "sf_leg1" };
  const leg1Finalized = leg1.status === "finalized";
  const l1Home = Number(leg1.result_home ?? leg1.home_goals ?? 0);
  const l1Away = Number(leg1.result_away ?? leg1.away_goals ?? 0);
  const leg1HomeGoals = leg1.home_id === fixture.home_id ? l1Home : l1Away;
  const leg1AwayGoals = leg1.home_id === fixture.home_id ? l1Away : l1Home;
  return { stage: "sf_leg2", leg1HomeGoals, leg1AwayGoals, leg1Finalized };
}

/**
 * Determines whether Extra Time (2x15m) and Penalty Shootout are required for a fixture result.
 */
export function evaluateTiebreakerRequirements(
  ctx: KnockoutContext,
  homeGoals: number,
  awayGoals: number,
  etHomeGoals: number | null,
  etAwayGoals: number | null,
) {
  if (ctx.stage === "league") {
    return {
      needsExtraTime: false,
      needsShootout: homeGoals === awayGoals,
      aggHome90: homeGoals,
      aggAway90: awayGoals,
      aggHomeTotal: homeGoals,
      aggAwayTotal: awayGoals,
    };
  }
  if (ctx.stage === "sf_leg1") {
    return {
      needsExtraTime: false,
      needsShootout: false,
      aggHome90: homeGoals,
      aggAway90: awayGoals,
      aggHomeTotal: homeGoals,
      aggAwayTotal: awayGoals,
    };
  }
  if (ctx.stage === "sf_leg2") {
    const aggHome90 = (ctx.leg1HomeGoals ?? 0) + homeGoals;
    const aggAway90 = (ctx.leg1AwayGoals ?? 0) + awayGoals;
    const needsExtraTime = Boolean(ctx.leg1Finalized) && aggHome90 === aggAway90;
    const aggHomeTotal = aggHome90 + (needsExtraTime ? (etHomeGoals ?? 0) : 0);
    const aggAwayTotal = aggAway90 + (needsExtraTime ? (etAwayGoals ?? 0) : 0);
    const needsShootout = needsExtraTime && aggHomeTotal === aggAwayTotal;
    return {
      needsExtraTime,
      needsShootout,
      aggHome90,
      aggAway90,
      aggHomeTotal,
      aggAwayTotal,
    };
  }
  const needsExtraTime = homeGoals === awayGoals;
  const aggHomeTotal = homeGoals + (needsExtraTime ? (etHomeGoals ?? 0) : 0);
  const aggAwayTotal = awayGoals + (needsExtraTime ? (etAwayGoals ?? 0) : 0);
  const needsShootout = needsExtraTime && aggHomeTotal === aggAwayTotal;
  return {
    needsExtraTime,
    needsShootout,
    aggHome90: homeGoals,
    aggAway90: awayGoals,
    aggHomeTotal,
    aggAwayTotal,
  };
}
