import { test } from "node:test";
import assert from "node:assert/strict";
import { points, ranks, canPredict, resolveMatchStage, evaluateTiebreakerRequirements } from "../src/lib/domain";
import { normalizeAccountIdentifier, phoneAuthEmail } from "../src/lib/account";
test("account identifiers normalize email and Indian/international mobile numbers", () => {
  assert.deepEqual(normalizeAccountIdentifier(" MEMBER@Example.COM "), {
    kind: "email",
    value: "member@example.com",
  });
  assert.deepEqual(normalizeAccountIdentifier("98765 43210"), {
    kind: "phone",
    value: "+919876543210",
  });
  assert.deepEqual(normalizeAccountIdentifier("0044 7700 900123"), {
    kind: "phone",
    value: "+447700900123",
  });
  assert.equal(
    phoneAuthEmail("+91 98765 43210"),
    "phone-919876543210@sbkpredictions.vercel.app",
  );
  assert.throws(() => normalizeAccountIdentifier("123"));
});
test("three prediction questions earn one point each", () => {
  const result = { home: 2, away: 1, winner: "home" as const, firstGoal: "away" as const };
  assert.equal(points({ home: 2, away: 1, winner: "home", firstGoal: "away" }, result), 3);
  assert.equal(points({ home: 1, away: 0, winner: "home", firstGoal: "home" }, result), 1);
  assert.equal(points({ home: 2, away: 1, winner: "away", firstGoal: "home" }, result), 1);
  assert.equal(points(null, result), 0);
  assert.equal(points({ home: 1, away: 1, winner: "draw", firstGoal: "nobody" }, { home: 0, away: 0, winner: "draw", firstGoal: "nobody" }), 2);
});
test("equal total points share competition rank", () => {
  assert.deepEqual(
    ranks([
      { points: 8, exact: 1, correct: 2 },
      { points: 8, exact: 1, correct: 2 },
      { points: 8, exact: 1, correct: 1 },
      { points: 8, exact: 0, correct: 3 },
      { points: 3, exact: 0, correct: 1 },
    ]).map((r) => r.rank),
    [1, 1, 1, 1, 5],
  );
});
test("deadline immediately before, at and after; rescheduling and match states", () => {
  const kickoff = "2026-09-25T14:30:00Z";
  assert.equal(
    canPredict("scheduled", kickoff, new Date("2026-09-25T12:59:59.999Z")),
    true,
  );
  assert.equal(
    canPredict("scheduled", kickoff, new Date("2026-09-25T13:00:00.000Z")),
    false,
  );
  assert.equal(
    canPredict("scheduled", kickoff, new Date("2026-09-25T13:00:00.001Z")),
    false,
  );
  assert.equal(
    canPredict(
      "scheduled",
      "2026-09-25T16:00:00Z",
      new Date("2026-09-25T14:25:00Z"),
    ),
    true,
  );
  for (const s of [
    "postponed",
    "cancelled",
    "finalized",
    "in_progress",
    "awaiting_result",
  ] as const)
    assert.equal(
      canPredict(s, kickoff, new Date("2026-09-25T14:00:00Z")),
      false,
    );
});

test("knockout stage resolution and tiebreaker requirements follow SF Leg 1, Leg 2, and Final rules", () => {
  const leg1 = {
    id: "sf-l1",
    knockout: true,
    match_number: 31,
    status: "finalized",
    kickoff: "2026-12-01T14:00:00Z",
    home_id: "teamA",
    away_id: "teamB",
    result_home: 1,
    result_away: 0,
    round_en: "Semi-Finals",
  };
  const leg2 = {
    id: "sf-l2",
    knockout: true,
    match_number: 33,
    status: "scheduled",
    kickoff: "2026-12-05T14:00:00Z",
    home_id: "teamB",
    away_id: "teamA",
    round_en: "Semi-Finals",
  };
  const finalMatch = {
    id: "final",
    knockout: true,
    match_number: 35,
    status: "scheduled",
    kickoff: "2026-12-10T14:00:00Z",
    home_id: "teamA",
    away_id: "teamC",
    round_en: "Grand Final",
  };
  const all = [leg1, leg2, finalMatch];

  // SF Leg 1 draw requires neither ET nor shootout
  const ctx1 = resolveMatchStage(leg1, all);
  assert.equal(ctx1.stage, "sf_leg1");
  assert.deepEqual(evaluateTiebreakerRequirements(ctx1, 0, 0, null, null), {
    needsExtraTime: false,
    needsShootout: false,
    aggHome90: 0,
    aggAway90: 0,
    aggHomeTotal: 0,
    aggAwayTotal: 0,
  });

  // SF Leg 2: Leg 1 was TeamA 1-0 TeamB; if Leg 2 is 0-0 draw, Agg is TeamB 0-1 TeamA -> no ET/shootout!
  const ctx2 = resolveMatchStage(leg2, all);
  assert.equal(ctx2.stage, "sf_leg2");
  assert.equal(ctx2.leg1HomeGoals, 0);
  assert.equal(ctx2.leg1AwayGoals, 1);
  assert.deepEqual(evaluateTiebreakerRequirements(ctx2, 0, 0, null, null), {
    needsExtraTime: false,
    needsShootout: false,
    aggHome90: 0,
    aggAway90: 1,
    aggHomeTotal: 0,
    aggAwayTotal: 1,
  });

  // SF Leg 2: if Leg 2 is 1-0 (Agg 1-1), ET IS required; if ET is 1-0 -> decided without shootout!
  const leg2Tied = evaluateTiebreakerRequirements(ctx2, 1, 0, 1, 0);
  assert.equal(leg2Tied.needsExtraTime, true);
  assert.equal(leg2Tied.needsShootout, false);
  assert.equal(leg2Tied.aggHomeTotal, 2);
  assert.equal(leg2Tied.aggAwayTotal, 1);

  // SF Leg 2: if ET is 0-0 -> still 1-1 -> shootout IS required!
  const leg2Pens = evaluateTiebreakerRequirements(ctx2, 1, 0, 0, 0);
  assert.equal(leg2Pens.needsExtraTime, true);
  assert.equal(leg2Pens.needsShootout, true);

  // Grand Final: 90m draw requires ET; ET winner avoids shootout; ET draw requires shootout
  const ctxFinal = resolveMatchStage(finalMatch, all);
  assert.equal(ctxFinal.stage, "final");
  assert.equal(evaluateTiebreakerRequirements(ctxFinal, 2, 1, null, null).needsExtraTime, false);
  assert.equal(evaluateTiebreakerRequirements(ctxFinal, 1, 1, 1, 0).needsExtraTime, true);
  assert.equal(evaluateTiebreakerRequirements(ctxFinal, 1, 1, 1, 0).needsShootout, false);
  assert.equal(evaluateTiebreakerRequirements(ctxFinal, 1, 1, 0, 0).needsShootout, true);
});
