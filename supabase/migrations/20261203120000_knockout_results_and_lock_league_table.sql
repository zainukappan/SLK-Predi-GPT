-- 1. Support optional Extra Time (2x15 min) goals in sbk.results
ALTER TABLE sbk.results
  ADD COLUMN IF NOT EXISTS extra_time_home_goals integer CHECK (extra_time_home_goals >= 0 AND extra_time_home_goals <= 20),
  ADD COLUMN IF NOT EXISTS extra_time_away_goals integer CHECK (extra_time_away_goals >= 0 AND extra_time_away_goals <= 20);

GRANT UPDATE(extra_time_home_goals, extra_time_away_goals) ON sbk.results TO sbk_app;

-- 2. Lock the League Points Table strictly to non-knockout league fixtures
DROP FUNCTION IF EXISTS sbk.public_points_table();
CREATE OR REPLACE FUNCTION sbk.public_points_table()
 RETURNS TABLE(team_id uuid, name_en text, name_ml text, badge text, played bigint, regulation_wins bigint, shootout_wins bigint, shootout_losses bigint, regulation_losses bigint, goals_for bigint, goals_against bigint, goal_difference bigint, points bigint, head_to_head_points bigint, head_to_head_goal_difference bigint, fair_play_rank integer, table_position bigint, previous_position bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'sbk', 'pg_temp'
AS $function$
 WITH last_match_date AS (
    SELECT MAX(f.kickoff::date) as max_date FROM fixtures f WHERE f.status='finalized' AND NOT f.demo AND NOT f.knockout
 ),
 games AS(
  SELECT f.home_id team_id,f.away_id opponent_id,r.home_goals gf,r.away_goals ga,
   CASE WHEN r.home_goals>r.away_goals THEN 3 WHEN r.home_goals=r.away_goals AND r.shootout_winner='home' THEN 2 WHEN r.home_goals=r.away_goals THEN 1 ELSE 0 END pts,
   (r.home_goals>r.away_goals)::int rw,(r.home_goals=r.away_goals AND r.shootout_winner='home')::int sw,
   (r.home_goals=r.away_goals AND r.shootout_winner='away')::int sl,(r.home_goals<r.away_goals)::int rl,
   0::bigint away_gf,
   (f.kickoff::date < (SELECT max_date FROM last_match_date)) as is_previous
  FROM fixtures f JOIN results r ON r.fixture_id=f.id WHERE f.status='finalized' AND NOT f.demo AND NOT f.knockout
  UNION ALL
  SELECT f.away_id,f.home_id,r.away_goals,r.home_goals,
   CASE WHEN r.away_goals>r.home_goals THEN 3 WHEN r.home_goals=r.away_goals AND r.shootout_winner='away' THEN 2 WHEN r.home_goals=r.away_goals THEN 1 ELSE 0 END,
   (r.away_goals>r.home_goals)::int,(r.home_goals=r.away_goals AND r.shootout_winner='away')::int,
   (r.home_goals=r.away_goals AND r.shootout_winner='home')::int,(r.away_goals<r.home_goals)::int,
   r.away_goals::bigint away_gf,
   (f.kickoff::date < (SELECT max_date FROM last_match_date)) as is_previous
  FROM fixtures f JOIN results r ON r.fixture_id=f.id WHERE f.status='finalized' AND NOT f.demo AND NOT f.knockout
 ),
 totals AS(
  SELECT t.id,t.name_en,t.name_ml,t.badge,t.fair_play_rank,count(g.team_id) played,
   coalesce(sum(g.rw),0)::bigint rw,coalesce(sum(g.sw),0)::bigint sw,
   coalesce(sum(g.sl),0)::bigint sl,coalesce(sum(g.rl),0)::bigint rl,
   coalesce(sum(g.gf),0)::bigint gf,coalesce(sum(g.ga),0)::bigint ga,
   (coalesce(sum(g.gf),0)-coalesce(sum(g.ga),0))::bigint gd,coalesce(sum(g.pts),0)::bigint pts,
   coalesce(sum(g.away_gf),0)::bigint away_gf
  FROM teams t LEFT JOIN games g ON g.team_id=t.id WHERE t.active
  GROUP BY t.id,t.name_en,t.name_ml,t.badge,t.fair_play_rank
 ),
 prev_totals AS(
  SELECT t.id,t.name_en,
   coalesce(sum(g.gf) FILTER (WHERE g.is_previous),0)::bigint gf,
   coalesce(sum(g.ga) FILTER (WHERE g.is_previous),0)::bigint ga,
   (coalesce(sum(g.gf) FILTER (WHERE g.is_previous),0)-coalesce(sum(g.ga) FILTER (WHERE g.is_previous),0))::bigint gd,
   coalesce(sum(g.pts) FILTER (WHERE g.is_previous),0)::bigint pts,
   coalesce(sum(g.away_gf) FILTER (WHERE g.is_previous),0)::bigint away_gf
  FROM teams t LEFT JOIN games g ON g.team_id=t.id WHERE t.active
  GROUP BY t.id,t.name_en
 ), prev_ranked AS(
  SELECT x.id,
   row_number() OVER(ORDER BY x.pts DESC, x.gd DESC, x.gf DESC, x.away_gf DESC, x.name_en) prev_table_pos
  FROM prev_totals x
 ), ranked AS(
  SELECT x.*,
   row_number() OVER(ORDER BY x.pts DESC, x.gd DESC, x.gf DESC, x.away_gf DESC, x.name_en) table_pos
  FROM totals x
 )
 SELECT r.id,r.name_en,r.name_ml,r.badge,r.played,r.rw,r.sw,r.sl,r.rl,r.gf,r.ga,r.gd,r.pts,
   0::bigint as head_to_head_points, 0::bigint as head_to_head_goal_difference,
   r.fair_play_rank, r.table_pos, pr.prev_table_pos as previous_position
 FROM ranked r
 LEFT JOIN prev_ranked pr ON pr.id = r.id;
$function$;

REVOKE ALL ON FUNCTION sbk.public_points_table() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sbk.public_points_table() TO sbk_app;

-- 3. Expose knockout flag and extra time goals in public_fixtures()
DROP FUNCTION IF EXISTS sbk.public_fixtures();
CREATE FUNCTION sbk.public_fixtures()
RETURNS TABLE(id uuid,match_number integer,kickoff timestamptz,status text,venue_en text,venue_ml text,round_en text,round_ml text,
 home_id uuid,home_en text,home_ml text,home_badge text,away_id uuid,away_en text,away_ml text,away_badge text,
 home_goals integer,away_goals integer,shootout_winner text,knockout boolean,extra_time_home_goals integer,extra_time_away_goals integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=sbk,pg_temp AS $$
 SELECT f.id,f.match_number,f.kickoff,f.status,f.venue_en,f.venue_ml,o.name_en,o.name_ml,
 h.id,h.name_en,h.name_ml,h.badge,a.id,a.name_en,a.name_ml,a.badge,r.home_goals,r.away_goals,r.shootout_winner,
 f.knockout,r.extra_time_home_goals,r.extra_time_away_goals
 FROM fixtures f JOIN teams h ON h.id=f.home_id JOIN teams a ON a.id=f.away_id JOIN rounds o ON o.id=f.round_id
 LEFT JOIN results r ON r.fixture_id=f.id WHERE NOT f.demo
 ORDER BY f.kickoff DESC LIMIT 200
$$;

REVOKE ALL ON FUNCTION sbk.public_fixtures() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sbk.public_fixtures() TO sbk_app;

-- 4. Update sbk.result_guard() for League vs Knockout (SF Leg 1, SF Leg 2, Grand Final) tiebreaker rules
CREATE OR REPLACE FUNCTION sbk.result_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'sbk', 'pg_temp'
AS $function$
DECLARE
  f sbk.fixtures;
  r_stage text;
  r_name text;
  expected_winner text;
  is_final boolean := false;
  leg1_fixture sbk.fixtures;
  leg1_res sbk.results;
  leg1_home_for_cur integer;
  leg1_away_for_cur integer;
  agg_90_home integer;
  agg_90_away integer;
  agg_et_home integer;
  agg_et_away integer;
  tot_home integer;
  tot_away integer;
BEGIN
 SELECT * INTO f FROM fixtures WHERE id=NEW.fixture_id FOR UPDATE;
 IF NOT sbk.is_admin() THEN RAISE EXCEPTION 'forbidden';END IF;
 IF f.status='scheduled' AND clock_timestamp()<f.kickoff THEN RAISE EXCEPTION 'not_started';END IF;
 IF f.status IN('cancelled','postponed') THEN RAISE EXCEPTION 'result_state';END IF;

 IF (NEW.extra_time_home_goals IS NULL) <> (NEW.extra_time_away_goals IS NULL) THEN
   RAISE EXCEPTION 'extra_time_mismatch';
 END IF;

 expected_winner := CASE WHEN NEW.home_goals>NEW.away_goals THEN 'home' WHEN NEW.home_goals<NEW.away_goals THEN 'away' ELSE 'draw' END;
 IF NEW.winner<>expected_winner THEN RAISE EXCEPTION 'winner_score_mismatch';END IF;
 IF NEW.first_goal IS NULL THEN RAISE EXCEPTION 'first_goal_mismatch';END IF;
 IF NEW.home_goals=0 AND NEW.away_goals=0 AND NEW.first_goal<>'nobody' THEN RAISE EXCEPTION 'first_goal_mismatch';END IF;
 IF (NEW.home_goals>0 OR NEW.away_goals>0) AND NEW.first_goal='nobody' THEN RAISE EXCEPTION 'first_goal_mismatch';END IF;
 IF TG_OP='UPDATE' AND length(trim(NEW.reason))<5 THEN RAISE EXCEPTION 'correction_reason';END IF;

 IF NOT f.knockout THEN
   -- League round: extra time is not allowed; any 90-min draw requires a penalty shootout
   IF NEW.extra_time_home_goals IS NOT NULL OR NEW.extra_time_away_goals IS NOT NULL THEN
     RAISE EXCEPTION 'extra_time_not_allowed';
   END IF;
   IF expected_winner='draw' AND NEW.shootout_winner IS NULL THEN RAISE EXCEPTION 'shootout_winner_mismatch';END IF;
   IF expected_winner<>'draw' AND NEW.shootout_winner IS NOT NULL THEN RAISE EXCEPTION 'shootout_winner_mismatch';END IF;
 ELSE
   -- Knockout round:
   SELECT stage_en, name_en INTO r_stage, r_name FROM rounds WHERE id = f.round_id;
   is_final := (coalesce(r_stage,'') ILIKE '%final%' AND coalesce(r_stage,'') NOT ILIKE '%semi%')
            OR (coalesce(r_name,'') ILIKE '%final%' AND coalesce(r_name,'') NOT ILIKE '%semi%')
            OR coalesce(f.schedule_note_en,'') ILIKE '%Grand Final%'
            OR f.match_number = 35;

   IF is_final THEN
     -- Grand Final: Single match. ET + Shootout only if 90 mins is a draw.
     IF expected_winner <> 'draw' THEN
       IF NEW.extra_time_home_goals IS NOT NULL THEN RAISE EXCEPTION 'extra_time_not_allowed'; END IF;
       IF NEW.shootout_winner IS NOT NULL THEN RAISE EXCEPTION 'shootout_winner_mismatch'; END IF;
     ELSE
       IF NEW.extra_time_home_goals IS NULL THEN RAISE EXCEPTION 'extra_time_required'; END IF;
       tot_home := NEW.home_goals + NEW.extra_time_home_goals;
       tot_away := NEW.away_goals + NEW.extra_time_away_goals;
       IF tot_home <> tot_away THEN
         IF NEW.shootout_winner IS NOT NULL THEN RAISE EXCEPTION 'shootout_winner_mismatch'; END IF;
       ELSE
         IF NEW.shootout_winner IS NULL THEN RAISE EXCEPTION 'shootout_winner_mismatch'; END IF;
       END IF;
     END IF;
   ELSE
     -- Semi-Final: check if there is an earlier Leg 1 between these two teams
     SELECT * INTO leg1_fixture
     FROM fixtures
     WHERE id <> f.id
       AND knockout = true
       AND status <> 'cancelled'
       AND ((home_id = f.home_id AND away_id = f.away_id) OR (home_id = f.away_id AND away_id = f.home_id))
       AND kickoff < f.kickoff
     ORDER BY kickoff ASC
     LIMIT 1;

     IF leg1_fixture.id IS NULL THEN
       -- Semi-Final Leg 1: 90 mins only! No Extra Time, No Shootout (even on draw)
       IF NEW.extra_time_home_goals IS NOT NULL THEN RAISE EXCEPTION 'extra_time_not_allowed'; END IF;
       IF NEW.shootout_winner IS NOT NULL THEN RAISE EXCEPTION 'shootout_winner_mismatch'; END IF;
     ELSE
       -- Semi-Final Leg 2: Tiebreaker depends on 2-leg Aggregate (no away goals rule)
       IF leg1_fixture.status <> 'finalized' THEN
         RAISE EXCEPTION 'leg1_not_finalized';
       END IF;
       SELECT * INTO leg1_res FROM results WHERE fixture_id = leg1_fixture.id;
       IF leg1_fixture.home_id = f.home_id THEN
         leg1_home_for_cur := leg1_res.home_goals;
         leg1_away_for_cur := leg1_res.away_goals;
       ELSE
         leg1_home_for_cur := leg1_res.away_goals;
         leg1_away_for_cur := leg1_res.home_goals;
       END IF;

       agg_90_home := leg1_home_for_cur + NEW.home_goals;
       agg_90_away := leg1_away_for_cur + NEW.away_goals;

       IF agg_90_home <> agg_90_away THEN
         -- Aggregate already decided in 90 mins: No Extra Time, No Shootout
         IF NEW.extra_time_home_goals IS NOT NULL THEN RAISE EXCEPTION 'extra_time_not_allowed'; END IF;
         IF NEW.shootout_winner IS NOT NULL THEN RAISE EXCEPTION 'shootout_winner_mismatch'; END IF;
       ELSE
         -- Aggregate level after 90 mins -> Extra Time played!
         IF NEW.extra_time_home_goals IS NULL THEN RAISE EXCEPTION 'extra_time_required'; END IF;
         agg_et_home := agg_90_home + NEW.extra_time_home_goals;
         agg_et_away := agg_90_away + NEW.extra_time_away_goals;
         IF agg_et_home <> agg_et_away THEN
           IF NEW.shootout_winner IS NOT NULL THEN RAISE EXCEPTION 'shootout_winner_mismatch'; END IF;
         ELSE
           IF NEW.shootout_winner IS NULL THEN RAISE EXCEPTION 'shootout_winner_mismatch'; END IF;
         END IF;
       END IF;
     END IF;
   END IF;
 END IF;

 NEW.updated_at=clock_timestamp();
 RETURN NEW;
END $function$;

-- 5. Update sbk.sync_knockout_fixtures() to include extra-time goals when computing SF aggregate winners
CREATE OR REPLACE FUNCTION sbk.sync_knockout_fixtures()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = sbk, pg_temp
AS $$
DECLARE
  v_team1 uuid;
  v_team2 uuid;
  v_team3 uuid;
  v_team4 uuid;
  v_semis_round_id uuid;
  v_final_round_id uuid;
  v_sf1_w uuid;
  v_sf2_w uuid;
  v_m31_id uuid;
  v_m32_id uuid;
  v_m33_id uuid;
  v_m34_id uuid;
  v_m35_id uuid;
  v_m31_status text;
  v_m32_status text;
  v_m33_status text;
  v_m34_status text;
  v_m35_status text;
  v_m31_h integer; v_m31_a integer;
  v_m33_h integer; v_m33_a integer;
  v_m33_pw text;
  v_m32_h integer; v_m32_a integer;
  v_m34_h integer; v_m34_a integer;
  v_m34_pw text;
  v_sf1_t1_goals integer;
  v_sf1_t4_goals integer;
  v_sf2_t2_goals integer;
  v_sf2_t3_goals integer;
BEGIN
  -- 1. Identify top 4 seeds from locked league points table
  SELECT team_id INTO v_team1 FROM sbk.public_points_table() WHERE table_position = 1;
  SELECT team_id INTO v_team2 FROM sbk.public_points_table() WHERE table_position = 2;
  SELECT team_id INTO v_team3 FROM sbk.public_points_table() WHERE table_position = 3;
  SELECT team_id INTO v_team4 FROM sbk.public_points_table() WHERE table_position = 4;

  IF v_team1 IS NULL OR v_team2 IS NULL OR v_team3 IS NULL OR v_team4 IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'Insufficient teams to form semi-finals');
  END IF;

  -- 2. Ensure Semi-Finals round exists in sbk.rounds
  SELECT id INTO v_semis_round_id FROM sbk.rounds WHERE sort_order = 11 OR stage_en = 'Semi-Final' OR name_en = 'Semi-Finals' LIMIT 1;
  IF v_semis_round_id IS NULL THEN
    INSERT INTO sbk.rounds(id, name_en, name_ml, sort_order, active, stage_en, stage_ml)
    VALUES (gen_random_uuid(), 'Semi-Finals', 'സെമി ഫൈനലുകൾ', 11, true, 'Semi-Final', 'സെമി ഫൈനൽ')
    RETURNING id INTO v_semis_round_id;
  ELSE
    UPDATE sbk.rounds SET active = true, sort_order = 11, stage_en = 'Semi-Final', stage_ml = 'സെമി ഫൈനൽ' WHERE id = v_semis_round_id;
  END IF;

  -- Ensure Grand Final round exists in sbk.rounds (explicitly excluding semi-final)
  SELECT id INTO v_final_round_id FROM sbk.rounds WHERE sort_order = 12 OR (stage_en = 'Final' AND name_en <> 'Semi-Finals') OR (name_en ILIKE '%final%' AND name_en NOT ILIKE '%semi%') LIMIT 1;
  IF v_final_round_id IS NULL THEN
    INSERT INTO sbk.rounds(id, name_en, name_ml, sort_order, active, stage_en, stage_ml)
    VALUES (gen_random_uuid(), 'Grand Final', 'ഗ്രാൻഡ് ഫൈനൽ', 12, true, 'Final', 'ഫൈനൽ')
    RETURNING id INTO v_final_round_id;
  ELSE
    UPDATE sbk.rounds SET active = true, sort_order = 12, stage_en = 'Final', stage_ml = 'ഫൈനൽ' WHERE id = v_final_round_id;
  END IF;

  -- 3. Match 31: SF1 Leg 1 (Seed 4 Home vs Seed 1 Away)
  SELECT id, status INTO v_m31_id, v_m31_status FROM sbk.fixtures WHERE match_number = 31;
  IF v_m31_id IS NULL THEN
    INSERT INTO sbk.fixtures(
      match_number, round_id, home_id, away_id, kickoff, venue_en, venue_ml,
      knockout, status, schedule_note_en, schedule_note_ml
    ) VALUES (
      31, v_semis_round_id, v_team4, v_team1, '2026-12-01 14:00:00+00'::timestamptz, 'TBD', 'TBD',
      true, 'scheduled', 'Semi-Final 1 · Leg 1', 'സെമി ഫൈനൽ 1 · ലെഗ് 1'
    ) RETURNING id INTO v_m31_id;
  ELSIF v_m31_status = 'scheduled' THEN
    UPDATE sbk.fixtures SET round_id = v_semis_round_id, home_id = v_team4, away_id = v_team1 WHERE id = v_m31_id AND (round_id <> v_semis_round_id OR home_id <> v_team4 OR away_id <> v_team1);
  END IF;

  -- 4. Match 32: SF2 Leg 1 (Seed 3 Home vs Seed 2 Away)
  SELECT id, status INTO v_m32_id, v_m32_status FROM sbk.fixtures WHERE match_number = 32;
  IF v_m32_id IS NULL THEN
    INSERT INTO sbk.fixtures(
      match_number, round_id, home_id, away_id, kickoff, venue_en, venue_ml,
      knockout, status, schedule_note_en, schedule_note_ml
    ) VALUES (
      32, v_semis_round_id, v_team3, v_team2, '2026-12-02 14:00:00+00'::timestamptz, 'TBD', 'TBD',
      true, 'scheduled', 'Semi-Final 2 · Leg 1', 'സെമി ഫൈനൽ 2 · ലെഗ് 1'
    ) RETURNING id INTO v_m32_id;
  ELSIF v_m32_status = 'scheduled' THEN
    UPDATE sbk.fixtures SET round_id = v_semis_round_id, home_id = v_team3, away_id = v_team2 WHERE id = v_m32_id AND (round_id <> v_semis_round_id OR home_id <> v_team3 OR away_id <> v_team2);
  END IF;

  -- 5. Match 33: SF1 Leg 2 (Seed 1 Home vs Seed 4 Away)
  SELECT id, status INTO v_m33_id, v_m33_status FROM sbk.fixtures WHERE match_number = 33;
  IF v_m33_id IS NULL THEN
    INSERT INTO sbk.fixtures(
      match_number, round_id, home_id, away_id, kickoff, venue_en, venue_ml,
      knockout, status, schedule_note_en, schedule_note_ml
    ) VALUES (
      33, v_semis_round_id, v_team1, v_team4, '2026-12-05 14:00:00+00'::timestamptz, 'TBD', 'TBD',
      true, 'scheduled', 'Semi-Final 1 · Leg 2', 'സെമി ഫൈനൽ 1 · ലെഗ് 2'
    ) RETURNING id INTO v_m33_id;
  ELSIF v_m33_status = 'scheduled' THEN
    UPDATE sbk.fixtures SET round_id = v_semis_round_id, home_id = v_team1, away_id = v_team4 WHERE id = v_m33_id AND (round_id <> v_semis_round_id OR home_id <> v_team1 OR away_id <> v_team4);
  END IF;

  -- 6. Match 34: SF2 Leg 2 (Seed 2 Home vs Seed 3 Away)
  SELECT id, status INTO v_m34_id, v_m34_status FROM sbk.fixtures WHERE match_number = 34;
  IF v_m34_id IS NULL THEN
    INSERT INTO sbk.fixtures(
      match_number, round_id, home_id, away_id, kickoff, venue_en, venue_ml,
      knockout, status, schedule_note_en, schedule_note_ml
    ) VALUES (
      34, v_semis_round_id, v_team2, v_team3, '2026-12-06 14:00:00+00'::timestamptz, 'TBD', 'TBD',
      true, 'scheduled', 'Semi-Final 2 · Leg 2', 'സെമി ഫൈനൽ 2 · ലെഗ് 2'
    ) RETURNING id INTO v_m34_id;
  ELSIF v_m34_status = 'scheduled' THEN
    UPDATE sbk.fixtures SET round_id = v_semis_round_id, home_id = v_team2, away_id = v_team3 WHERE id = v_m34_id AND (round_id <> v_semis_round_id OR home_id <> v_team2 OR away_id <> v_team3);
  END IF;

  -- 7. Determine Finalists (SF1 Winner vs SF2 Winner)
  v_sf1_w := v_team1;
  v_sf2_w := v_team2;

  -- Check if SF1 (M31 and M33) is finalized (including Extra Time goals)
  SELECT f.status, r.home_goals + coalesce(r.extra_time_home_goals, 0), r.away_goals + coalesce(r.extra_time_away_goals, 0)
  INTO v_m31_status, v_m31_h, v_m31_a
  FROM sbk.fixtures f LEFT JOIN sbk.results r ON r.fixture_id = f.id WHERE f.match_number = 31;

  SELECT f.status, r.home_goals + coalesce(r.extra_time_home_goals, 0), r.away_goals + coalesce(r.extra_time_away_goals, 0), r.shootout_winner
  INTO v_m33_status, v_m33_h, v_m33_a, v_m33_pw
  FROM sbk.fixtures f LEFT JOIN sbk.results r ON r.fixture_id = f.id WHERE f.match_number = 33;

  IF v_m31_status = 'finalized' AND v_m33_status = 'finalized' THEN
    v_sf1_t1_goals := coalesce(v_m31_a, 0) + coalesce(v_m33_h, 0);
    v_sf1_t4_goals := coalesce(v_m31_h, 0) + coalesce(v_m33_a, 0);
    IF v_sf1_t1_goals > v_sf1_t4_goals THEN
      v_sf1_w := v_team1;
    ELSIF v_sf1_t4_goals > v_sf1_t1_goals THEN
      v_sf1_w := v_team4;
    ELSE
      IF v_m33_pw = 'home' THEN
        v_sf1_w := v_team1;
      ELSIF v_m33_pw = 'away' THEN
        v_sf1_w := v_team4;
      ELSE
        v_sf1_w := v_team1;
      END IF;
    END IF;
  END IF;

  -- Check if SF2 (M32 and M34) is finalized (including Extra Time goals)
  SELECT f.status, r.home_goals + coalesce(r.extra_time_home_goals, 0), r.away_goals + coalesce(r.extra_time_away_goals, 0)
  INTO v_m32_status, v_m32_h, v_m32_a
  FROM sbk.fixtures f LEFT JOIN sbk.results r ON r.fixture_id = f.id WHERE f.match_number = 32;

  SELECT f.status, r.home_goals + coalesce(r.extra_time_home_goals, 0), r.away_goals + coalesce(r.extra_time_away_goals, 0), r.shootout_winner
  INTO v_m34_status, v_m34_h, v_m34_a, v_m34_pw
  FROM sbk.fixtures f LEFT JOIN sbk.results r ON r.fixture_id = f.id WHERE f.match_number = 34;

  IF v_m32_status = 'finalized' AND v_m34_status = 'finalized' THEN
    v_sf2_t2_goals := coalesce(v_m32_a, 0) + coalesce(v_m34_h, 0);
    v_sf2_t3_goals := coalesce(v_m32_h, 0) + coalesce(v_m34_a, 0);
    IF v_sf2_t2_goals > v_sf2_t3_goals THEN
      v_sf2_w := v_team2;
    ELSIF v_sf2_t3_goals > v_sf2_t2_goals THEN
      v_sf2_w := v_team3;
    ELSE
      IF v_m34_pw = 'home' THEN
        v_sf2_w := v_team2;
      ELSIF v_m34_pw = 'away' THEN
        v_sf2_w := v_team3;
      ELSE
        v_sf2_w := v_team2;
      END IF;
    END IF;
  END IF;

  -- 8. Match 35: Grand Final (Winner SF1 vs Winner SF2)
  SELECT id, status INTO v_m35_id, v_m35_status FROM sbk.fixtures WHERE match_number = 35;
  IF v_m35_id IS NULL THEN
    INSERT INTO sbk.fixtures(
      match_number, round_id, home_id, away_id, kickoff, venue_en, venue_ml,
      knockout, status, schedule_note_en, schedule_note_ml
    ) VALUES (
      35, v_final_round_id, v_sf1_w, v_sf2_w, '2026-12-10 14:00:00+00'::timestamptz, 'TBD', 'TBD',
      true, 'scheduled', 'Grand Final · Single Match', 'ഗ്രാൻഡ് ഫൈനൽ · സിംഗിൾ മാച്ച്'
    ) RETURNING id INTO v_m35_id;
  ELSIF v_m35_status = 'scheduled' THEN
    UPDATE sbk.fixtures SET round_id = v_final_round_id, home_id = v_sf1_w, away_id = v_sf2_w WHERE id = v_m35_id AND (round_id <> v_final_round_id OR home_id <> v_sf1_w OR away_id <> v_sf2_w);
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'm31', v_m31_id,
    'm32', v_m32_id,
    'm33', v_m33_id,
    'm34', v_m34_id,
    'm35', v_m35_id,
    'sf1_winner', v_sf1_w,
    'sf2_winner', v_sf2_w
  );
END;
$$;

REVOKE ALL ON FUNCTION sbk.sync_knockout_fixtures() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sbk.sync_knockout_fixtures() TO sbk_app;

-- 6. One-time restoration for Match 34 if previously swapped by knockout result in public_points_table(),
-- preserving existing member predictions for the same clubs.
DO $$
DECLARE
  v_m34 uuid;
  v_kochi uuid;
  v_malappuram uuid;
BEGIN
  SELECT f.id, f.home_id, f.away_id INTO v_m34, v_kochi, v_malappuram
  FROM sbk.fixtures f
  JOIN sbk.teams h ON h.id = f.home_id
  JOIN sbk.teams a ON a.id = f.away_id
  WHERE f.match_number = 34
    AND f.status = 'scheduled'
    AND h.name_en = 'FORCA KOCHI FC'
    AND a.name_en = 'MALAPPURAM FC';

  IF v_m34 IS NOT NULL THEN
    ALTER TABLE sbk.predictions DISABLE TRIGGER prediction_guard;
    UPDATE sbk.predictions
    SET
      home_goals = away_goals,
      away_goals = home_goals,
      predicted_winner = CASE
        WHEN predicted_winner = 'home' THEN 'away'
        WHEN predicted_winner = 'away' THEN 'home'
        ELSE predicted_winner
      END,
      first_goal = CASE
        WHEN first_goal = 'home' THEN 'away'
        WHEN first_goal = 'away' THEN 'home'
        ELSE first_goal
      END
    WHERE fixture_id = v_m34;
    ALTER TABLE sbk.predictions ENABLE TRIGGER prediction_guard;

    ALTER TABLE sbk.fixtures DISABLE TRIGGER fixture_guard;
    UPDATE sbk.fixtures SET home_id = v_malappuram, away_id = v_kochi WHERE id = v_m34;
    ALTER TABLE sbk.fixtures ENABLE TRIGGER fixture_guard;
  END IF;
END $$;

-- Re-sync knockout fixtures with locked league standings
SELECT sbk.sync_knockout_fixtures();
