import { z } from "zod";
import { transaction, type DB, type Row } from "./db";
import { resolveMatchStage, evaluateTiebreakerRequirements } from "./domain";
const uuid = z.string().uuid(),
  name = z.string().trim().min(2).max(100),
  text = z.string().trim().max(10000),
  goals = z.number().int().min(0).max(20);
const bool = z.boolean();
export const schemas = {
  profile: z.object({
    display_name: name.max(50),
    language: z.enum(["en", "ml"]),
  }),
  prediction: z.object({
    fixture_id: uuid,
    home_goals: goals,
    away_goals: goals,
    predicted_winner: z.enum(["home", "draw", "away"]),
    first_goal: z.enum(["home", "away", "nobody"]),
  }),
  review: z.object({
    member_id: uuid,
    membership: z.enum(["approved", "rejected", "suspended"]),
    note: text,
  }),
  promote: z.object({ member_id: uuid }),
  deleteFixture: z.object({ fixture_id: uuid }),
  adminPrediction: z.object({
    member_id: uuid,
    fixture_id: uuid,
    home_goals: goals,
    away_goals: goals,
    predicted_winner: z.enum(["home", "draw", "away"]),
    first_goal: z.enum(["home", "away", "nobody"]),
  }),
  news: z.object({
    id: uuid.optional(),
    slug: z.string().trim().min(2).max(100),
    category: z.string().trim().default("football"),
    tags: z.union([z.string(), z.array(z.string())]).transform((v) => 
      (typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : v)
    ).default([]),
    title_en: name,
    title_ml: name,
    excerpt_en: text.optional().nullable(),
    excerpt_ml: text.optional().nullable(),
    content_en: text.optional().nullable(),
    content_ml: text.optional().nullable(),
    image_url: text.optional().nullable(),
    image_caption_en: text.max(300).optional().nullable(),
    image_caption_ml: text.max(300).optional().nullable(),
    author_credit: text.max(120).optional().nullable(),
    is_breaking: bool.default(false),
    is_featured: bool.default(false),
    published: bool.default(false),
    published_at: z.union([z.string(), z.date()]).transform(d => d ? new Date(d).toISOString() : null).optional().nullable(),
  }),
  deleteNews: z.object({ id: uuid }),
  newsSection: z.object({
    id: uuid.optional(),
    slug: z.string().trim().min(2).max(50).regex(/^[a-z0-9-]+$/),
    name_en: name,
    name_ml: name,
    accent_color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).default("#0f3d99"),
    sort_order: z.number().int().min(0).max(999).default(10),
    active: bool.default(true),
  }),
  deleteNewsSection: z.object({ id: uuid }),
  teams: z.object({
    id: uuid.optional(),
    name_en: name,
    name_ml: text.max(100),
    short_name: z.string().trim().min(1).max(8),
    badge: z.union([
      z.literal(""),
      z.url().refine((v) => v.startsWith("https://")),
    ]),
    fair_play_rank: z.number().int().min(1).max(999).nullable().default(null),
    active: bool,
  }),
  rounds: z.object({
    id: uuid.optional(),
    name_en: name,
    name_ml: name,
    sort_order: z.number().int().min(0).max(999),
    active: bool,
    stage_en: text.max(100).default(""),
    stage_ml: text.max(100).default(""),
    starts_at: z.iso.datetime({ offset: true }).nullable().default(null),
    ends_at: z.iso.datetime({ offset: true }).nullable().default(null),
  }),
  players: z.object({
    id: uuid.optional(),
    team_id: uuid,
    name_en: name,
    name_ml: text.max(100),
    shirt_number: z.number().int().min(1).max(99).nullable(),
    active: bool,
  }),
  fixtures: z
    .object({
      id: uuid.optional(),
      match_number: z.number().int().min(1).max(9999).nullable(),
      round_id: uuid,
      home_id: uuid,
      away_id: uuid,
      kickoff: z.iso.datetime({ offset: true }),
      venue_en: text.max(200),
      venue_ml: text.max(200),
      status: z.enum([
        "scheduled",
        "postponed",
        "cancelled",
        "in_progress",
        "awaiting_result",
      ]),
      knockout: bool,
      demo: bool,
      schedule_note_en: text.max(500),
      schedule_note_ml: text.max(500),
    })
    .refine((v) => v.home_id !== v.away_id)
    .refine((v) => v.demo || v.match_number !== null),
  results: z.object({
    fixture_id: uuid,
    home_goals: goals,
    away_goals: goals,
    extra_time_home_goals: goals.nullable().default(null),
    extra_time_away_goals: goals.nullable().default(null),
    winner: z.enum(["home", "draw", "away"]),
    first_goal: z.enum(["home", "away", "nobody"]),
    shootout_winner: z.enum(["home", "away"]).nullable().default(null),
    reason: text.max(1000),
    expected_updated_at: z.iso
      .datetime({ offset: true })
      .nullable()
      .default(null),
    goal_events: z.array(z.object({
      team_id: uuid,
      scorer_id: uuid,
      assist_id: uuid.nullable(),
      minute: z.number().int().min(1).max(130),
      added_time: z.number().int().min(0).max(30),
      event_type: z.enum(["goal", "penalty", "own_goal"]),
    })).max(40).default([]),
    shootout_kicks: z.array(z.object({
      team_id: uuid,
      player_id: uuid,
      scored: z.boolean(),
    })).max(40).default([]),
  }),
  announcements: z.object({
    id: uuid.optional(),
    title_en: name,
    title_ml: name,
    body_en: text.min(2),
    body_ml: text.min(2),
    published: bool,
    starts_at: z.iso.datetime({ offset: true }).nullable(),
    ends_at: z.iso.datetime({ offset: true }).nullable(),
  }),
  rules: z.object({
    body_en: text.min(10),
    body_ml: text.min(10),
    contact: text.max(500),
  }),
  syncKnockouts: z.object({ force: z.boolean().optional() }).default({}),
};
export const fixtureSelect = `SELECT f.*,h.name_en home_en,h.name_ml home_ml,h.short_name home_short,h.badge home_badge,a.name_en away_en,a.name_ml away_ml,a.short_name away_short,a.badge away_badge,o.name_en round_en,o.name_ml round_ml,o.stage_en,o.stage_ml,p.home_goals predicted_home,p.away_goals predicted_away,p.predicted_winner,p.first_goal predicted_first_goal,p.updated_at saved_at,r.home_goals result_home,r.away_goals result_away,r.extra_time_home_goals result_et_home,r.extra_time_away_goals result_et_away,r.winner result_winner,r.first_goal result_first_goal,r.shootout_winner result_shootout_winner,r.updated_at result_at,sbk.fixture_prediction_count(f.id) prediction_count,CASE WHEN f.status='finalized' THEN sbk.prediction_points(p.home_goals,p.away_goals,p.predicted_winner,p.first_goal,r.home_goals,r.away_goals,r.winner,r.first_goal) ELSE NULL END points FROM sbk.fixtures f JOIN sbk.teams h ON h.id=f.home_id JOIN sbk.teams a ON a.id=f.away_id JOIN sbk.rounds o ON o.id=f.round_id LEFT JOIN sbk.predictions p ON p.fixture_id=f.id AND p.member_id=sbk.uid() LEFT JOIN sbk.results r ON r.fixture_id=f.id`;
export async function loadPublicSportsData() {
  return transaction(null, async (db) => ({
    fixtures: (await db.query("SELECT * FROM sbk.public_fixtures()")).rows,
    table: (await db.query("SELECT * FROM sbk.public_points_table() ORDER BY table_position,name_en")).rows,
    players: (await db.query("SELECT * FROM sbk.public_player_stats()")).rows,
    rounds: (await db.query("SELECT * FROM sbk.public_rounds()")).rows,
    predictions: (await db.query("SELECT * FROM sbk.public_prediction_standings()")).rows,
    memberPredictions: (await db.query("SELECT * FROM sbk.public_locked_predictions()")).rows,
    events: (await db.query("SELECT * FROM sbk.public_match_events()")).rows,
    shootoutKicks: (await db.query("SELECT * FROM sbk.public_shootout_kicks()")).rows,
      news: (await db.query("SELECT * FROM sbk.public_news_feed()")).rows,
      newsSections: (await db.query("SELECT * FROM sbk.public_news_sections()")).rows,
      generatedAt: new Date().toISOString(),
  }));
}
export async function loadPublicPlayerStats() {
  return transaction(null, async (db) => ({
    players: (await db.query("SELECT * FROM sbk.public_player_stats()")).rows,
    generatedAt: new Date().toISOString(),
  }));
}
async function lockedMemberPredictions(db: DB, memberIds: string[]) {
  if (!memberIds.length) return [];
  return (
    await db.query(
      `SELECT * FROM (
         SELECT p.member_id,p.fixture_id,p.home_goals,p.away_goals,p.predicted_winner,p.first_goal,p.updated_at,
           f.match_number,f.kickoff,f.status,h.name_en home_en,h.name_ml home_ml,a.name_en away_en,a.name_ml away_ml,
           o.name_en round_en,o.name_ml round_ml,r.home_goals result_home,r.away_goals result_away,r.first_goal result_first_goal,
           CASE WHEN f.status='finalized' THEN sbk.prediction_points(
             p.home_goals,p.away_goals,p.predicted_winner,p.first_goal,
             r.home_goals,r.away_goals,r.winner,r.first_goal
           ) ELSE NULL END points,
           row_number() OVER(PARTITION BY p.member_id ORDER BY f.kickoff DESC,p.updated_at DESC) item_number
         FROM sbk.predictions p
         JOIN sbk.fixtures f ON f.id=p.fixture_id
         JOIN sbk.teams h ON h.id=f.home_id
         JOIN sbk.teams a ON a.id=f.away_id
         JOIN sbk.rounds o ON o.id=f.round_id
         LEFT JOIN sbk.results r ON r.fixture_id=f.id
         WHERE p.member_id=ANY($1::uuid[]) AND f.deadline<=clock_timestamp()
       ) visible_predictions
       WHERE item_number<=10
       ORDER BY member_id,kickoff DESC`,
      [memberIds],
    )
  ).rows;
}
export async function memberGuard(db: DB, id: string, admin = false) {
  const p = (await db.query("SELECT * FROM sbk.profiles WHERE id=$1", [id]))
    .rows[0];
  if (!p || p.membership !== "approved" || (admin && p.role !== "admin"))
    throw new Error("forbidden");
  return p;
}
export async function loadData(
  id: string,
  section: string,
  params: Record<string, string> = {},
) {
  return transaction(id, async (db) => {
    const p = await memberGuard(db, id, section === "admin");
    const page = Math.floor(
        Math.max(1, Math.min(Number(params.page) || 1, 100000)),
      ),
      limit = 30,
      offset = (page - 1) * limit;
    const self = (
      await db.query("SELECT * FROM sbk.standings(NULL) WHERE member_id=$1", [
        id,
      ])
    ).rows[0];
    const data: Row = {
      profile: p,
      self,
      page,
      now: new Date().toISOString(),
      rounds: (
        await db.query("SELECT * FROM sbk.rounds ORDER BY sort_order,name_en")
      ).rows,
    };
    if (section === "admin") {
        if (params.tab === "news") {
          data.newsList = (
            await db.query("SELECT * FROM sbk.news ORDER BY created_at DESC")
          ).rows;
          data.newsSections = (
            await db.query("SELECT * FROM sbk.news_sections ORDER BY sort_order ASC, name_en ASC")
          ).rows;
        }
      }
      if (section === "home") {
      data.fixtures = (
        await db.query(
          fixtureSelect +
            " WHERE f.status='scheduled' AND f.deadline>clock_timestamp() ORDER BY f.kickoff LIMIT 4",
        )
      ).rows;
      data.latest = (
        await db.query(
          fixtureSelect +
            " WHERE f.status='finalized' ORDER BY r.updated_at DESC LIMIT 1",
        )
      ).rows[0];
      data.announcements = (
        await db.query(
          "SELECT * FROM sbk.announcements WHERE published AND (starts_at IS NULL OR starts_at<=clock_timestamp()) AND (ends_at IS NULL OR ends_at>clock_timestamp()) ORDER BY updated_at DESC LIMIT 5",
        )
      ).rows;
      data.leaders = (
        await db.query(
          "SELECT * FROM sbk.standings(NULL) ORDER BY rank,display_name,member_id LIMIT 5",
        )
      ).rows;
    }
    if (section === "matches" || section === "predictions") {
      const conditions: Record<string, string> = {
        upcoming: "f.status='scheduled' AND f.deadline>clock_timestamp()",
        locked:
          "(f.status IN('in_progress','awaiting_result') OR (f.status='scheduled' AND f.deadline<=clock_timestamp()))",
        completed: "f.status='finalized'",
        scored: "f.status='finalized'",
        awaiting:
          "p.id IS NOT NULL AND f.status IN('scheduled','in_progress','awaiting_result') AND f.deadline<=clock_timestamp()",
        postponed: "f.status='postponed'",
        cancelled: "f.status='cancelled'",
        all: "true",
      };
      const where =
        conditions[
          params.filter ?? (section === "matches" ? "upcoming" : "all")
        ] ?? "true";
      data.fixtures = (
        await db.query(
          fixtureSelect +
            ` WHERE (${where}) AND (h.name_en ILIKE $1 OR a.name_en ILIKE $1 OR h.name_ml ILIKE $1 OR a.name_ml ILIKE $1 OR o.name_en ILIKE $1 OR o.name_ml ILIKE $1) ORDER BY f.kickoff ${params.filter === "completed" ? "DESC" : "ASC"} LIMIT 31 OFFSET $2`,
          ["%" + (params.q ?? "").slice(0, 100) + "%", offset],
        )
      ).rows;
      data.hasNext = data.fixtures.length > 30;
      data.fixtures = data.fixtures.slice(0, 30);
    }
    if (section === "match") {
      const parsed = uuid.safeParse(params.id);
      if (!parsed.success) {
        data.fixture = null;
        data.others = [];
        return data;
      }
      const fixtureId = parsed.data;
      data.fixture = (
        await db.query(fixtureSelect + " WHERE f.id=$1", [fixtureId])
      ).rows[0];
      data.others = (
        await db.query(
          "SELECT p.home_goals,p.away_goals,p.predicted_winner,p.first_goal,p.updated_at FROM sbk.predictions p JOIN sbk.fixtures f ON f.id=p.fixture_id WHERE p.fixture_id=$1 AND f.deadline<=clock_timestamp() ORDER BY p.updated_at LIMIT 30",
          [fixtureId],
        )
      ).rows;
    }
    if (section === "leaderboard") {
      const parsedRound = params.round ? uuid.safeParse(params.round) : null;
      const round = parsedRound?.success ? parsedRound.data : null;
      data.self = (
        await db.query("SELECT * FROM sbk.standings($1) WHERE member_id=$2", [
          round,
          id,
        ])
      ).rows[0];
      if (params.mine === "1" && data.self) {
        const pos = (
          await db.query(
            "SELECT position FROM (SELECT member_id,row_number() OVER(ORDER BY rank,display_name,member_id) position FROM sbk.standings($1)) t WHERE member_id=$2",
            [round, id],
          )
        ).rows[0];
        data.page = Math.ceil(Number(pos.position) / 30);
      }
      data.leaders = (
        await db.query(
          "SELECT * FROM sbk.standings($1) ORDER BY rank,display_name,member_id LIMIT 31 OFFSET $2",
          [round, (data.page - 1) * 30],
        )
      ).rows;
      data.hasNext = data.leaders.length > 30;
      data.leaders = data.leaders.slice(0, 30);
      const memberIds = data.leaders.map((leader: Row) => leader.member_id);
      data.roundPoints = memberIds.length
        ? (
            await db.query(
              `SELECT p.member_id,f.round_id,
                 coalesce(sum(sbk.prediction_points(
                   p.home_goals,p.away_goals,p.predicted_winner,p.first_goal,
                   r.home_goals,r.away_goals,r.winner,r.first_goal
                 )),0)::bigint points
               FROM sbk.predictions p
               JOIN sbk.fixtures f ON f.id=p.fixture_id AND f.status='finalized'
               JOIN sbk.results r ON r.fixture_id=f.id
               WHERE p.member_id=ANY($1::uuid[])
               GROUP BY p.member_id,f.round_id`,
              [memberIds],
            )
          ).rows
        : [];
      data.selectedRound = round;
      data.memberPredictions = await lockedMemberPredictions(db, memberIds);
    }
    if (section === "rules")
      data.rules = (
        await db.query(
          "SELECT * FROM sbk.rules_revisions ORDER BY created_at DESC LIMIT 1",
        )
      ).rows[0];
    if (section === "profile")
      data.predictionCount = (
        await db.query(
          "SELECT count(*) FROM sbk.predictions WHERE member_id=$1",
          [id],
        )
      ).rows[0].count;
    if (section === "admin") {
      const tab = params.tab ?? "overview";
      if (tab === "overview") {
        data.counts = (
          await db.query(
            "SELECT (SELECT count(*) FROM sbk.profiles WHERE membership='pending') pending,(SELECT count(*) FROM sbk.profiles WHERE membership='approved') approved,(SELECT count(*) FROM sbk.fixtures WHERE status='scheduled' AND kickoff>clock_timestamp()) upcoming,(SELECT count(*) FROM sbk.fixtures WHERE status IN('awaiting_result','in_progress') OR (status='scheduled' AND kickoff<=clock_timestamp())) awaiting",
          )
        ).rows[0];
        data.audit = (
          await db.query(
            "SELECT e.*,p.display_name actor_name FROM sbk.admin_audit_events e LEFT JOIN sbk.profiles p ON p.id=e.actor ORDER BY e.created_at DESC LIMIT 10",
          )
        ).rows;
      }
      if (tab === "members") {
        data.members = (
          await db.query(
            "SELECT p.*, (SELECT note FROM sbk.membership_reviews r WHERE r.member_id=p.id ORDER BY created_at DESC LIMIT 1) review_note FROM sbk.profiles p WHERE ($1='all' OR membership=$1) AND (display_name ILIKE $2 OR email ILIKE $2) ORDER BY created_at DESC LIMIT 31 OFFSET $3",
            [
              params.filter ?? "pending",
              "%" + (params.q ?? "").slice(0, 100) + "%",
              offset,
            ],
          )
        ).rows;
        data.hasNext = data.members.length > 30;
        data.members = data.members.slice(0, 30);
        data.memberPredictions = await lockedMemberPredictions(
          db,
          data.members.map((member: Row) => member.id),
        );
      }
      if (tab === "predictions") {
        data.members = (
          await db.query("SELECT id,display_name,email FROM sbk.profiles WHERE membership='approved' AND role='member' ORDER BY display_name LIMIT 500")
        ).rows;
        data.fixtures = (
          await db.query(fixtureSelect + " WHERE (f.deadline<=clock_timestamp() OR f.status<>'scheduled') AND f.status<>'cancelled' ORDER BY f.kickoff DESC LIMIT 250")
        ).rows;
        data.existingPredictions = (
          await db.query(
            `SELECT p.member_id,p.fixture_id,p.home_goals,p.away_goals,p.predicted_winner,p.first_goal
             FROM sbk.predictions p JOIN sbk.fixtures f ON f.id=p.fixture_id
             WHERE (f.deadline<=clock_timestamp() OR f.status<>'scheduled') AND f.status<>'cancelled'
             ORDER BY p.updated_at DESC LIMIT 5000`,
          )
        ).rows;
      }
      if (["teams", "players", "fixtures", "results"].includes(tab))
        data.teams = (
          await db.query("SELECT * FROM sbk.teams ORDER BY name_en LIMIT 250")
        ).rows;
      if (tab === "players")
        data.players = (
          await db.query("SELECT p.*,t.name_en team_en,t.name_ml team_ml FROM sbk.players p JOIN sbk.teams t ON t.id=p.team_id ORDER BY p.name_en LIMIT 250")
        ).rows;
      if (tab === "fixtures" || tab === "results") {
        data.fixtures = (
          await db.query(
            fixtureSelect + " ORDER BY f.kickoff DESC LIMIT 31 OFFSET $1",
            [offset],
          )
        ).rows;
        data.hasNext = data.fixtures.length > 30;
        data.fixtures = data.fixtures.slice(0, 30);
        if (tab === "fixtures")
          data.fixturePredictors = data.fixtures.length
            ? (
                await db.query(
                  "SELECT * FROM sbk.admin_fixture_predictors($1::uuid[])",
                  [data.fixtures.map((f: Row) => f.id)],
                )
              ).rows
            : [];
        if (tab === "results") {
          data.players = (
            await db.query("SELECT p.*,t.name_en team_en,t.name_ml team_ml FROM sbk.players p JOIN sbk.teams t ON t.id=p.team_id WHERE p.active ORDER BY p.name_en LIMIT 500")
          ).rows;
          data.goalEvents = (
            await db.query("SELECT * FROM sbk.match_events WHERE fixture_id=ANY($1::uuid[]) ORDER BY fixture_id,sort_order,minute", [data.fixtures.map((f: Row) => f.id)])
          ).rows;
          data.shootoutKicks = (
            await db.query("SELECT * FROM sbk.shootout_kicks WHERE fixture_id=ANY($1::uuid[]) ORDER BY fixture_id,sort_order", [data.fixtures.map((f: Row) => f.id)])
          ).rows;
        }
      }
      if (tab === "content") {
        data.announcements = (
          await db.query(
            "SELECT * FROM sbk.announcements ORDER BY updated_at DESC LIMIT 30",
          )
        ).rows;
        data.rulesHistory = (
          await db.query(
            "SELECT * FROM sbk.rules_revisions ORDER BY created_at DESC LIMIT 20",
          )
        ).rows;
      }
      if (tab === "audit") {
        data.audit = (
          await db.query(
            "SELECT e.*,p.display_name actor_name FROM sbk.admin_audit_events e LEFT JOIN sbk.profiles p ON p.id=e.actor ORDER BY e.created_at DESC,e.id DESC LIMIT 31 OFFSET $1",
            [offset],
          )
        ).rows;
        data.hasNext = data.audit.length > 30;
        data.audit = data.audit.slice(0, 30);
      }
    }
    return data;
  });
}
function assertScoreOutcomeConsistency(
  homeGoals: number,
  awayGoals: number,
  winner: string,
  firstGoal: string,
) {
  if (winner === "draw" && homeGoals !== awayGoals) {
    throw new Error("drawScoreMismatch");
  }
  const expectedWinner =
    homeGoals > awayGoals ? "home" : awayGoals > homeGoals ? "away" : "draw";
  if (winner !== expectedWinner) {
    throw new Error("winner_score_mismatch");
  }
  if (
    (homeGoals === 0 && awayGoals === 0 && firstGoal !== "nobody") ||
    ((homeGoals > 0 || awayGoals > 0) && firstGoal === "nobody") ||
    (firstGoal === "home" && homeGoals === 0) ||
    (firstGoal === "away" && awayGoals === 0)
  ) {
    throw new Error("first_goal_mismatch");
  }
}

export async function mutate(
  id: string,
  kind: keyof typeof schemas,
  input: unknown,
) {
  const value = schemas[kind].parse(input) as Row;
  return transaction(id, async (db) => {
    await memberGuard(db, id, !["prediction", "profile"].includes(kind));
    if (kind === "prediction") {
      assertScoreOutcomeConsistency(
        value.home_goals,
        value.away_goals,
        value.predicted_winner,
        value.first_goal,
      );
      return (
        await db.query(
          "INSERT INTO sbk.predictions(fixture_id,member_id,home_goals,away_goals,predicted_winner,first_goal) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(fixture_id,member_id) DO UPDATE SET home_goals=EXCLUDED.home_goals,away_goals=EXCLUDED.away_goals,predicted_winner=EXCLUDED.predicted_winner,first_goal=EXCLUDED.first_goal RETURNING *",
          [value.fixture_id, id, value.home_goals, value.away_goals, value.predicted_winner, value.first_goal],
        )
      ).rows[0];
    }
    if (kind === "profile")
      return (
        await db.query(
          "UPDATE sbk.profiles SET display_name=$1,language=$2 WHERE id=$3 RETURNING display_name,language",
          [value.display_name, value.language, id],
        )
      ).rows[0];
    if (kind === "review") {
      const target = (
        await db.query("SELECT * FROM sbk.profiles WHERE id=$1 FOR UPDATE", [
          value.member_id,
        ])
      ).rows[0];
      if (!target || target.role === "admin")
        throw new Error("admin_protected");
      await db.query("UPDATE sbk.profiles SET membership=$1 WHERE id=$2", [
        value.membership,
        value.member_id,
      ]);
      await db.query(
        "INSERT INTO sbk.membership_reviews(member_id,admin_id,action,note) VALUES($1,$2,$3,$4)",
        [value.member_id, id, value.membership, value.note],
      );
      return {};
    }
    if (kind === "promote") {
      await db.query("SELECT sbk.promote_member($1)", [value.member_id]);
      return {};
    }
    if (kind === "deleteFixture") {
      await db.query("SELECT sbk.admin_delete_fixture($1)", [value.fixture_id]);
      return {};
    }
    if (kind === "adminPrediction") {
      assertScoreOutcomeConsistency(
        value.home_goals,
        value.away_goals,
        value.predicted_winner,
        value.first_goal,
      );
      return (
        await db.query("SELECT sbk.admin_upsert_prediction($1,$2,$3,$4,$5,$6) id", [
          value.member_id, value.fixture_id, value.home_goals, value.away_goals,
          value.predicted_winner, value.first_goal,
        ])
      ).rows[0];
    }
    if (kind === "results") {
      assertScoreOutcomeConsistency(
        value.home_goals,
        value.away_goals,
        value.winner,
        value.first_goal,
      );
      const dataFixture = (
        await db.query(
          "SELECT f.id,f.home_id,f.away_id,f.knockout,f.match_number,f.kickoff,f.schedule_note_en,o.name_en round_en,o.stage_en FROM sbk.fixtures f JOIN sbk.rounds o ON o.id=f.round_id WHERE f.id=$1 FOR UPDATE OF f",
          [value.fixture_id],
        )
      ).rows[0];
      if (!dataFixture) throw new Error("invalid");
      const current = (
        await db.query(
          "SELECT updated_at FROM sbk.results WHERE fixture_id=$1",
          [value.fixture_id],
        )
      ).rows[0];
      const stamp = current ? new Date(current.updated_at).toISOString() : null;
      if (stamp !== value.expected_updated_at) throw new Error("stale_result");

      const relatedFixtures = dataFixture.knockout
        ? (
            await db.query(
              "SELECT f.id,f.knockout,f.status,f.kickoff,f.home_id,f.away_id,r.home_goals,r.away_goals FROM sbk.fixtures f LEFT JOIN sbk.results r ON r.fixture_id=f.id WHERE f.knockout=true AND f.status<>'cancelled' AND ((f.home_id=$1 AND f.away_id=$2) OR (f.home_id=$2 AND f.away_id=$1))",
              [dataFixture.home_id, dataFixture.away_id],
            )
          ).rows
        : [];
      const ctx = resolveMatchStage(dataFixture, relatedFixtures);
      if (ctx.stage === "sf_leg2" && !ctx.leg1Finalized) {
        throw new Error("leg1_not_finalized");
      }
      const hasEtHome = value.extra_time_home_goals !== null && value.extra_time_home_goals !== undefined;
      const hasEtAway = value.extra_time_away_goals !== null && value.extra_time_away_goals !== undefined;
      if (hasEtHome !== hasEtAway) throw new Error("extra_time_mismatch");
      const req = evaluateTiebreakerRequirements(
        ctx,
        value.home_goals,
        value.away_goals,
        value.extra_time_home_goals,
        value.extra_time_away_goals,
      );
      if (!req.needsExtraTime && hasEtHome) throw new Error("extra_time_not_allowed");
      if (req.needsExtraTime && !hasEtHome) throw new Error("extra_time_required");

      const etHome = req.needsExtraTime ? value.extra_time_home_goals! : null;
      const etAway = req.needsExtraTime ? value.extra_time_away_goals! : null;

      const homeEvents = value.goal_events.filter((event: Row) => event.team_id === dataFixture.home_id).length;
      const awayEvents = value.goal_events.filter((event: Row) => event.team_id === dataFixture.away_id).length;
      if (homeEvents !== value.home_goals + (etHome ?? 0) || awayEvents !== value.away_goals + (etAway ?? 0))
        throw new Error("goal_event_count_mismatch");

      if (!req.needsShootout && (value.shootout_winner !== null || value.shootout_kicks.length))
        throw new Error("shootout_kick_mismatch");
      if (req.needsShootout) {
        if (!value.shootout_winner) throw new Error("shootout_winner_mismatch");
        const homeShootoutGoals = value.shootout_kicks.filter((kick: Row) => kick.team_id === dataFixture.home_id && kick.scored).length;
        const awayShootoutGoals = value.shootout_kicks.filter((kick: Row) => kick.team_id === dataFixture.away_id && kick.scored).length;
        if (!value.shootout_kicks.length) throw new Error("shootout_kicks_required");
        if ((value.shootout_winner === "home" && homeShootoutGoals <= awayShootoutGoals) ||
            (value.shootout_winner === "away" && awayShootoutGoals <= homeShootoutGoals))
          throw new Error("shootout_kick_mismatch");
      }
      const result = (
        await db.query(
          "INSERT INTO sbk.results(fixture_id,home_goals,away_goals,extra_time_home_goals,extra_time_away_goals,winner,first_goal,shootout_winner,reason,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(fixture_id) DO UPDATE SET home_goals=EXCLUDED.home_goals,away_goals=EXCLUDED.away_goals,extra_time_home_goals=EXCLUDED.extra_time_home_goals,extra_time_away_goals=EXCLUDED.extra_time_away_goals,winner=EXCLUDED.winner,first_goal=EXCLUDED.first_goal,shootout_winner=EXCLUDED.shootout_winner,reason=EXCLUDED.reason,updated_by=EXCLUDED.updated_by RETURNING *",
          [
            value.fixture_id,
            value.home_goals,
            value.away_goals,
            etHome,
            etAway,
            value.winner,
            value.first_goal,
            req.needsShootout ? value.shootout_winner : null,
            value.reason,
            id,
          ],
        )
      ).rows[0];
      await db.query("DELETE FROM sbk.match_events WHERE fixture_id=$1", [value.fixture_id]);
      for (const [index, event] of value.goal_events.entries())
        await db.query(
          "INSERT INTO sbk.match_events(fixture_id,team_id,scorer_id,assist_id,minute,added_time,event_type,sort_order,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",
          [value.fixture_id,event.team_id,event.scorer_id,event.assist_id,event.minute,event.added_time,event.event_type,index,id],
        );
      await db.query("DELETE FROM sbk.shootout_kicks WHERE fixture_id=$1", [value.fixture_id]);
      for (const [index, kick] of value.shootout_kicks.entries())
        await db.query(
          "INSERT INTO sbk.shootout_kicks(fixture_id,team_id,player_id,scored,sort_order,updated_by) VALUES($1,$2,$3,$4,$5,$6)",
          [value.fixture_id,kick.team_id,kick.player_id,kick.scored,index,id],
        );
      try {
        await db.query("SELECT sbk.sync_knockout_fixtures()");
      } catch (syncErr) {
        console.error("Auto sync knockout fixtures error:", syncErr);
      }
      return result;
    }
    if (kind === "syncKnockouts") {
      const res = await db.query("SELECT sbk.sync_knockout_fixtures() as result");
      return res.rows[0]?.result;
    }
    if (kind === "deleteNewsSection") {
      await db.query("DELETE FROM sbk.news_sections WHERE id=$1", [value.id]);
      return { deleted: true };
    }
    const table = kind === "rules" ? "rules_revisions" : kind === "newsSection" ? "news_sections" : kind,
      recordId = value.id;
    delete value.id;
    const columns = Object.keys(value),
      args = Object.values(value);
    if (recordId) {
      args.push(recordId);
      return (
        await db.query(
          `UPDATE sbk.${table} SET ${columns.map((c, i) => `${c}=$${i + 1}`).join(",")} WHERE id=$${args.length} RETURNING *`,
          args,
        )
      ).rows[0];
    }
    return (
      await db.query(
        `INSERT INTO sbk.${table}(${columns.join(",")}) VALUES(${args.map((_, i) => "$" + (i + 1)).join(",")}) RETURNING *`,
        args,
      )
    ).rows[0];
  });
}
export async function previewResult(id: string, input: unknown) {
  const v = schemas.results.parse(input);
  assertScoreOutcomeConsistency(v.home_goals, v.away_goals, v.winner, v.first_goal);
  return transaction(id, async (db) => {
    await memberGuard(db, id, true);
    return (
      await db.query(
        `SELECT p.member_id,u.display_name,sbk.prediction_points(p.home_goals,p.away_goals,p.predicted_winner,p.first_goal,r.home_goals,r.away_goals,r.winner,r.first_goal) before,sbk.prediction_points(p.home_goals,p.away_goals,p.predicted_winner,p.first_goal,$2,$3,$4,$5) after FROM sbk.predictions p JOIN sbk.profiles u ON u.id=p.member_id JOIN sbk.fixtures f ON f.id=p.fixture_id LEFT JOIN sbk.results r ON r.fixture_id=f.id WHERE f.id=$1 AND f.deadline<=clock_timestamp() ORDER BY u.display_name LIMIT 500`,
        [v.fixture_id, v.home_goals, v.away_goals, v.winner, v.first_goal],
      )
    ).rows;
  });
}

export async function getNewsArticle(slug: string) {
  return transaction(null, async (db) => {
    const row = (
      await db.query(
        "SELECT n.id, n.slug, n.title_en, n.title_ml, n.excerpt_en, n.excerpt_ml, n.content_en, n.content_ml, n.image_url, n.image_caption_en, n.image_caption_ml, n.published_at, p.display_name as author_name, n.author_credit, n.category, n.tags, n.is_breaking, n.is_featured, n.views_count FROM sbk.news n LEFT JOIN sbk.profiles p ON p.id = n.author_id WHERE n.slug = $1 AND n.published = true",
        [slug]
      )
    ).rows[0];
    if (row) {
      await db.query("SELECT sbk.increment_news_view($1)", [row.id]);
    }
    return row;
  });
}
