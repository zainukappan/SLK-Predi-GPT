"use client";
import { Fragment, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  Download,
  ShieldCheck,
  Users,
  CalendarDays,
  Clock3,
  X,
  Check,
  AlertTriangle,
  UserPlus,
  Copy,
  KeyRound,
  Pencil,
  Trash2,
  Eye,
  Bell,
  Sparkles,
} from "lucide-react";
import { useLanguage, action, ErrorMessage } from "./provider";
import { PageTitle, Pagination, localized } from "./dashboard";
import { ist, resolveMatchStage, evaluateTiebreakerRequirements } from "@/lib/domain";
import { useDialog } from "./use-dialog";
import type { Key } from "@/lib/i18n";
import type { Row } from "@/lib/db";
import { countryCodes, splitPhone } from "@/lib/countries";
import { PasswordInput } from "./password-input";
import { MemberPredictions } from "./member-predictions";
import { AdminNews } from "./admin-news";
import { AdminPlayers } from "./admin-players";
type Field = {
  name: string;
  label?: Key;
  type?:
    "text" | "number" | "datetime-local" | "checkbox" | "textarea" | "select";
  required?: boolean;
  options?: { value: string; label: string }[];
};
const localTime = (s: string) =>
  s
    ? new Date(new Date(s).getTime() + 330 * 60000).toISOString().slice(0, 16)
    : "";
const field = (
  name: string,
  type: Field["type"] = "text",
  required = true,
  label?: Key,
): Field => ({ name, type, required, label });
function Editor({
  kind,
  record,
  fields,
  title,
  onClose,
  help,
}: {
  kind: string;
  record: Row;
  fields: Field[];
  title: string;
  onClose: () => void;
  help?: string;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [confirm, setConfirm] = useState<Row | null>(null);
  useDialog(true, () => {
    if (!busy) onClose();
  });
  return (
    <div className="modal-backdrop">
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="modal"
      >
        <div className="section-heading">
          <h2>{title}</h2>
          <button
            autoFocus
            className="icon-button"
            aria-label={t("close")}
            onClick={onClose}
          >
            <X />
          </button>
        </div>
        {help && <p className="fine">{help}</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const value: Row = {};
            if (record.id) value.id = record.id;
            for (const f of fields) {
              const raw = form.get(f.name);
              value[f.name] =
                f.type === "checkbox"
                  ? raw === "on"
                  : f.type === "number"
                    ? raw === "" ? null : Number(raw)
                    : f.type === "datetime-local"
                      ? raw
                        ? new Date(raw + ":00+05:30").toISOString()
                        : null
                      : raw;
            }
            setConfirm(value);
          }}
        >
          <div className="form-grid">
            {fields.map((f) => (
              <label
                key={f.name}
                className={
                  f.type === "textarea"
                    ? "span-two"
                    : f.type === "checkbox"
                      ? "checkbox-label"
                      : ""
                }
              >
                {f.type === "checkbox" ? (
                  <>
                    <input
                      aria-label={t((f.label ?? f.name) as Key)}
                      name={f.name}
                      type="checkbox"
                      defaultChecked={record[f.name] ?? true}
                    />
                    {t((f.label ?? f.name) as Key)}
                  </>
                ) : (
                  <>
                    {t((f.label ?? f.name) as Key)}
                    {f.type === "select" ? (
                      <select
                        aria-label={t((f.label ?? f.name) as Key)}
                        name={f.name}
                        defaultValue={record[f.name] ?? ""}
                        required={f.required}
                      >
                        <option value="">—</option>
                        {f.options?.map((o) => (
                          <option value={o.value} key={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    ) : f.type === "textarea" ? (
                      <textarea
                        aria-label={t((f.label ?? f.name) as Key)}
                        name={f.name}
                        required={f.required}
                        defaultValue={record[f.name] ?? ""}
                        rows={5}
                        maxLength={10000}
                      />
                    ) : (
                      <input
                        aria-label={t((f.label ?? f.name) as Key)}
                        name={f.name}
                        type={f.type ?? "text"}
                        required={f.required}
                        defaultValue={
                          f.type === "datetime-local"
                            ? localTime(record[f.name])
                            : (record[f.name] ?? "")
                        }
                        maxLength={f.name === "short_name" ? 8 : 500}
                        min={f.type === "number" ? 0 : undefined}
                      />
                    )}
                  </>
                )}
              </label>
            ))}
          </div>
          <ErrorMessage message={error} />
          {confirm ? (
            <div className="confirm-box" role="alert">
              <h3>{t("confirmTitle")}</h3>
              <p>{t("confirmText")}</p>
              <dl>
                {fields
                  .filter((f) => f.type !== "textarea")
                  .map((f) => (
                    <div key={f.name}>
                      <dt>{t((f.label ?? f.name) as Key)}</dt>
                      <dd>
                        {f.type === "select"
                          ? f.options?.find((o) => o.value === confirm[f.name])
                              ?.label
                          : f.type === "checkbox"
                            ? confirm[f.name]
                              ? "✓"
                              : "—"
                            : String(confirm[f.name] ?? "—")}
                      </dd>
                    </div>
                  ))}
              </dl>
              <div className="button-row">
                <button
                  type="button"
                  className="button primary"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError("");
                    try {
                      await action(kind, confirm);
                      router.refresh();
                      onClose();
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {busy ? t("saving") : t("confirm")}
                </button>
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() => setConfirm(null)}
                >
                  {t("edit")}
                </button>
              </div>
            </div>
          ) : (
            <button className="button primary">{t("save")}</button>
          )}
        </form>
      </section>
    </div>
  );
}
function Audit({ rows }: { rows: Row[] }) {
  const { t, lang } = useLanguage();
  return (
    <div className="audit-list">
      {rows?.length ? (
        rows.map((a) => (
          <details key={a.id}>
            <summary>
              <span className="audit-dot" />
              <div>
                <strong>{a.actor_name ?? "—"}</strong>
                <p>
                  {a.target} · {a.action}
                </p>
              </div>
              <time>{ist(a.created_at, lang)}</time>
            </summary>
            <div className="audit-values">
              <div>
                <h4>{t("before")}</h4>
                <pre>{JSON.stringify(a.before_value, null, 2)}</pre>
              </div>
              <div>
                <h4>{t("after")}</h4>
                <pre>{JSON.stringify(a.after_value, null, 2)}</pre>
              </div>
            </div>
          </details>
        ))
      ) : (
        <p className="empty">{t("noRows")}</p>
      )}
    </div>
  );
}
function Results({ data }: { data: Row }) {
  const { t, lang } = useLanguage();
  const router = useRouter();
  const [selected, setSelected] = useState(""),
    [home, setHome] = useState(0),
    [away, setAway] = useState(0),
    [etHome, setEtHome] = useState(0),
    [etAway, setEtAway] = useState(0),
    [winner, setWinner] = useState(""),
    [firstGoal, setFirstGoal] = useState(""),
    [shootoutWinner, setShootoutWinner] = useState(""),
    [goalEvents, setGoalEvents] = useState<Row[]>([]),
    [shootoutKicks, setShootoutKicks] = useState<Row[]>([]),
    [reason, setReason] = useState(""),
    [preview, setPreview] = useState<Row[] | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false);
  const fixture = data.fixtures.find((f: Row) => f.id === selected);
  const matchCtx = fixture ? resolveMatchStage(fixture, data.fixtures) : null;
  const tieReq = matchCtx ? evaluateTiebreakerRequirements(matchCtx, home, away, etHome, etAway) : null;
  const fitEvents = (nextHome:number,nextAway:number,f:Row,existing:Row[]) => {
    const fit = (teamId:string,count:number) => {
      const current=existing.filter((event)=>event.team_id===teamId).slice(0,count);
      while(current.length<count) current.push({team_id:teamId,scorer_id:"",assist_id:null,minute:1,added_time:0,event_type:"goal"});
      return current;
    };
    setGoalEvents([...fit(f.home_id,nextHome),...fit(f.away_id,nextAway)]);
  };
  const syncTotals = (nextHome: number, nextAway: number, nextEtHome: number, nextEtAway: number) => {
    if (!fixture || !matchCtx) return;
    const nextReq = evaluateTiebreakerRequirements(matchCtx, nextHome, nextAway, nextEtHome, nextEtAway);
    if (!nextReq.needsShootout) {
      setShootoutWinner("");
      setShootoutKicks([]);
    }
    fitEvents(
      nextHome + (nextReq.needsExtraTime ? nextEtHome : 0),
      nextAway + (nextReq.needsExtraTime ? nextEtAway : 0),
      fixture,
      goalEvents,
    );
  };
  return (
    <section className="panel">
      <h2>{t("results")}</h2>
      <p>{t("resultHelp")}</p>
      <p className="message info">{t("knockout")}</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          setDone(false);
          try {
            const result = await action("preview", {
              fixture_id: selected,
              expected_updated_at: fixture?.result_at ?? null,
              home_goals: home,
              away_goals: away,
              extra_time_home_goals: tieReq?.needsExtraTime ? etHome : null,
              extra_time_away_goals: tieReq?.needsExtraTime ? etAway : null,
              winner,
              first_goal: firstGoal,
              shootout_winner: tieReq?.needsShootout ? shootoutWinner || null : null,
              reason,
            });
            setPreview(result.rows);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          {t("selectFixture")}
          <select
            required
            value={selected}
            onChange={(e) => {
              setSelected(e.target.value);
              setPreview(null);
              setDone(false);
              const f = data.fixtures.find((f: Row) => f.id === e.target.value);
              const nextHome = f?.result_home ?? 0;
              const nextAway = f?.result_away ?? 0;
              const nextEtHome = f?.result_et_home ?? 0;
              const nextEtAway = f?.result_et_away ?? 0;
              setHome(nextHome);
              setAway(nextAway);
              setEtHome(nextEtHome);
              setEtAway(nextEtAway);
              setWinner(f?.result_winner ?? "");
              setFirstGoal(f?.result_first_goal ?? "");
              setShootoutWinner(f?.result_shootout_winner ?? "");
              const existing=(data.goalEvents ?? []).filter((event:Row)=>event.fixture_id===f?.id);
              setShootoutKicks((data.shootoutKicks ?? []).filter((kick:Row)=>kick.fixture_id===f?.id));
              if (f) {
                const ctx = resolveMatchStage(f, data.fixtures);
                const req = evaluateTiebreakerRequirements(ctx, nextHome, nextAway, nextEtHome, nextEtAway);
                fitEvents(
                  nextHome + (req.needsExtraTime ? nextEtHome : 0),
                  nextAway + (req.needsExtraTime ? nextEtAway : 0),
                  f,
                  existing,
                );
              }
              else setGoalEvents([]);
              setReason("");
            }}
          >
            <option value="">—</option>
            {data.fixtures.map((f: Row) => (
              <option value={f.id} key={f.id}>
                {!f.demo && f.match_number ? `${t("matchNumber")} ${f.match_number} · ` : ""}
                {localized(f, "home", lang)} – {localized(f, "away", lang)} ·{" "}
                {t(f.status as Key)} · {ist(f.kickoff, lang)}
              </option>
            ))}
          </select>
        </label>
        {fixture && (
          <>
            {matchCtx?.stage === "sf_leg1" && (
              <p className="message info">{t("sfLeg1DrawNote")}</p>
            )}
            {matchCtx?.stage === "sf_leg2" && !matchCtx.leg1Finalized && (
              <p className="message error">{t("leg1_not_finalized")}</p>
            )}
            {matchCtx?.stage === "sf_leg2" && matchCtx.leg1Finalized && tieReq && (
              <p className="message info">
                <b>{t("sfLeg2AggNote")}</b>: {localized(fixture, "home", lang)}{" "}
                <b>{tieReq.aggHomeTotal} – {tieReq.aggAwayTotal}</b>{" "}
                {localized(fixture, "away", lang)} (Leg 1: {matchCtx.leg1HomeGoals}–{matchCtx.leg1AwayGoals})
              </p>
            )}
            <div className="form-grid">
              <label>
                {t("winnerQuestion")}
                <select required value={winner} onChange={(e) => { setWinner(e.target.value); setPreview(null); }}>
                  <option value="">—</option>
                  <option value="home" disabled={(home > 0 || away > 0) && home <= away}>{localized(fixture, "home", lang)}</option>
                  <option value="draw" disabled={(home > 0 || away > 0) && home !== away}>{t("draw")}</option>
                  <option value="away" disabled={(home > 0 || away > 0) && away <= home}>{localized(fixture, "away", lang)}</option>
                </select>
              </label>
              <label>
                {t("firstGoalQuestion")}
                <select required value={firstGoal} onChange={(e) => { setFirstGoal(e.target.value); setPreview(null); }}>
                  <option value="">—</option>
                  <option value="home" disabled={home === 0}>{localized(fixture, "home", lang)}</option>
                  <option value="away" disabled={away === 0}>{localized(fixture, "away", lang)}</option>
                  <option value="nobody" disabled={home !== 0 || away !== 0}>{t("nobody")}</option>
                </select>
              </label>
              <label>
                {t("homeGoals")} · {localized(fixture, "home", lang)}
                <input
                  type="number"
                  min="0"
                  max="20"
                  step="1"
                  required
                  value={home}
                  onChange={(e) => {
                    const value=Number(e.target.value);setHome(value);
                    setWinner(value > away ? "home" : away > value ? "away" : "draw");
                    if (value === 0 && away === 0) setFirstGoal("nobody");
                    else if (value > 0 && away === 0) setFirstGoal("home");
                    else if (away > 0 && value === 0) setFirstGoal("away");
                    else if (firstGoal === "nobody") setFirstGoal("");
                    syncTotals(value, away, etHome, etAway);
                    setPreview(null);
                  }}
                />
              </label>
              <label>
                {t("awayGoals")} · {localized(fixture, "away", lang)}
                <input
                  type="number"
                  min="0"
                  max="20"
                  step="1"
                  required
                  value={away}
                  onChange={(e) => {
                    const value=Number(e.target.value);setAway(value);
                    setWinner(home > value ? "home" : value > home ? "away" : "draw");
                    if (home === 0 && value === 0) setFirstGoal("nobody");
                    else if (home > 0 && value === 0) setFirstGoal("home");
                    else if (value > 0 && home === 0) setFirstGoal("away");
                    else if (firstGoal === "nobody") setFirstGoal("");
                    syncTotals(home, value, etHome, etAway);
                    setPreview(null);
                  }}
                />
              </label>
              {tieReq?.needsExtraTime && (
                <>
                  <label>
                    {t("extraTimeHome")} · {localized(fixture, "home", lang)}
                    <input
                      type="number"
                      min="0"
                      max="20"
                      step="1"
                      required
                      value={etHome}
                      onChange={(e) => {
                        const value = Number(e.target.value);
                        setEtHome(value);
                        syncTotals(home, away, value, etAway);
                        setPreview(null);
                      }}
                    />
                    <small>{t("extraTimeHelp")}</small>
                  </label>
                  <label>
                    {t("extraTimeAway")} · {localized(fixture, "away", lang)}
                    <input
                      type="number"
                      min="0"
                      max="20"
                      step="1"
                      required
                      value={etAway}
                      onChange={(e) => {
                        const value = Number(e.target.value);
                        setEtAway(value);
                        syncTotals(home, away, etHome, value);
                        setPreview(null);
                      }}
                    />
                  </label>
                </>
              )}
              {tieReq?.needsShootout && <label>
                {t("shootoutWinner")}
                <select required value={shootoutWinner} onChange={(e)=>{setShootoutWinner(e.target.value);setPreview(null);}}>
                  <option value="">—</option>
                  <option value="home">{localized(fixture,"home",lang)}</option>
                  <option value="away">{localized(fixture,"away",lang)}</option>
                </select>
                <small>{t("shootoutWinnerHelp")}</small>
              </label>}
            </div>
            <div className="goal-events-editor">
              <div className="section-heading"><h3>{t("goalEvents")}</h3><small>{home + away + (tieReq?.needsExtraTime ? etHome + etAway : 0)} {t("normalGoal")}</small></div>
              {goalEvents.map((event,index)=>{
                const scoringTeam=event.team_id;
                const scorerTeam=event.event_type==="own_goal"?(scoringTeam===fixture.home_id?fixture.away_id:fixture.home_id):scoringTeam;
                const scorers=data.players.filter((p:Row)=>p.team_id===scorerTeam);
                const assists=data.players.filter((p:Row)=>p.team_id===scoringTeam&&p.id!==event.scorer_id);
                const update=(change:Row)=>setGoalEvents(goalEvents.map((item,i)=>i===index?{...item,...change}:item));
                return <fieldset key={index} className="goal-event-row"><legend>{index+1}. {scoringTeam===fixture.home_id?localized(fixture,"home",lang):localized(fixture,"away",lang)}</legend>
                  <label>{t("eventType")}<select value={event.event_type} onChange={e=>update({event_type:e.target.value,scorer_id:"",assist_id:null})}><option value="goal">{t("normalGoal")}</option><option value="penalty">{t("penaltyGoal")}</option><option value="own_goal">{t("ownGoal")}</option></select></label>
                  <label>{t("scorer")}<select required value={event.scorer_id} onChange={e=>update({scorer_id:e.target.value,assist_id:null})}><option value="">—</option>{scorers.map((p:Row)=><option key={p.id} value={p.id}>{localized(p,"name",lang)}{p.shirt_number?` · #${p.shirt_number}`:""}</option>)}</select></label>
                  <label>{t("assist")}<select value={event.assist_id??""} disabled={event.event_type!=="goal"} onChange={e=>update({assist_id:e.target.value||null})}><option value="">—</option>{assists.map((p:Row)=><option key={p.id} value={p.id}>{localized(p,"name",lang)}</option>)}</select></label>
                  <label>{t("goalMinute")}<input type="number" min="1" max="130" required value={event.minute} onChange={e=>update({minute:Number(e.target.value)})}/></label>
                  <label>{t("addedTime")}<input type="number" min="0" max="30" required value={event.added_time} onChange={e=>update({added_time:Number(e.target.value)})}/></label>
                </fieldset>;
              })}
            </div>
            {tieReq?.needsShootout && <div className="shootout-editor">
              <div className="section-heading">
                <div><h3>{t("shootoutKicks")}</h3><small>{t("shootoutKicksHelp")}</small></div>
                <button type="button" className="button secondary small" onClick={() => {
                  setShootoutKicks([...shootoutKicks,{team_id:shootoutKicks.length%2===0?fixture.home_id:fixture.away_id,player_id:"",scored:true}]);
                  setPreview(null);
                }}><Plus size={16}/>{t("addKick")}</button>
              </div>
              {shootoutKicks.map((kick,index)=>{
                const players=data.players.filter((p:Row)=>p.team_id===kick.team_id);
                const update=(change:Row)=>{setShootoutKicks(shootoutKicks.map((item,i)=>i===index?{...item,...change}:item));setPreview(null);};
                return <fieldset className="shootout-kick-row" key={index}>
                  <legend>{t("spotKick")} {index+1}</legend>
                  <label>{t("team_id")}<select value={kick.team_id} onChange={e=>update({team_id:e.target.value,player_id:""})}><option value={fixture.home_id}>{localized(fixture,"home",lang)}</option><option value={fixture.away_id}>{localized(fixture,"away",lang)}</option></select></label>
                  <label>{t("scorer")}<select required value={kick.player_id} onChange={e=>update({player_id:e.target.value})}><option value="">—</option>{players.map((p:Row)=><option key={p.id} value={p.id}>{localized(p,"name",lang)}{p.shirt_number?` · #${p.shirt_number}`:""}</option>)}</select></label>
                  <label>{t("kickResult")}<select value={kick.scored?"scored":"missed"} onChange={e=>update({scored:e.target.value==="scored"})}><option value="scored">{t("kickScored")}</option><option value="missed">{t("kickMissed")}</option></select></label>
                  <button type="button" className="icon-button danger" aria-label={t("removeKick")} onClick={()=>{setShootoutKicks(shootoutKicks.filter((_,i)=>i!==index));setPreview(null);}}><Trash2 size={17}/></button>
                </fieldset>;
              })}
              {!shootoutKicks.length&&<p className="fine">{t("noShootoutKicks")}</p>}
            </div>}
            <label>
              {t("resultReason")}
              <textarea
                value={reason}
                required={fixture.status === "finalized"}
                minLength={fixture.status === "finalized" ? 5 : undefined}
                onChange={(e) => {
                  setReason(e.target.value);
                  setPreview(null);
                }}
                maxLength={1000}
              />
            </label>
            <button className="button secondary" disabled={busy}>
              {t("preview")}
            </button>
          </>
        )}
      </form>
      <ErrorMessage message={error} />
      {done && (
        <p className="message success" role="status">
          {t("saved")}
        </p>
      )}
      {preview && (
        <div className="confirm-box">
          <h3>
            {t("confirmTitle")}: {home} – {away}
          </h3>
          <p>
            <b>{t("winnerQuestion")}</b>: {winner === "home" ? localized(fixture, "home", lang) : winner === "away" ? localized(fixture, "away", lang) : t("draw")} ·{" "}
            <b>{t("firstGoalQuestion")}</b>: {firstGoal === "home" ? localized(fixture, "home", lang) : firstGoal === "away" ? localized(fixture, "away", lang) : t("nobody")}
            {tieReq?.needsExtraTime && <> · <b>{t("afterExtraTime")}</b>: {home + etHome} – {away + etAway}</>}
            {tieReq?.needsShootout && <> · <b>{t("shootoutWinner")}</b>: {shootoutWinner === "home" ? localized(fixture,"home",lang) : localized(fixture,"away",lang)}</>}
          </p>
          <p>{t("resultHelp")}</p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("member")}</th>
                  <th>{t("before")}</th>
                  <th>{t("after")}</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((p) => (
                  <tr key={p.member_id}>
                    <td>{p.display_name}</td>
                    <td>{p.before}</td>
                    <td>{p.after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview.length === 0 && <p>{t("noRows")}</p>}
          <button
            className="button primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await action("results", {
                  fixture_id: selected,
                  expected_updated_at: fixture?.result_at ?? null,
                  home_goals: home,
                  away_goals: away,
                  extra_time_home_goals: tieReq?.needsExtraTime ? etHome : null,
                  extra_time_away_goals: tieReq?.needsExtraTime ? etAway : null,
                  winner,
                  first_goal: firstGoal,
                  shootout_winner: tieReq?.needsShootout ? shootoutWinner || null : null,
                  reason,
                  goal_events: goalEvents,
                  shootout_kicks: tieReq?.needsShootout ? shootoutKicks : [],
                });
                setPreview(null);
                setDone(true);
                router.refresh();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy
              ? t("saving")
              : t(
                  fixture.status === "finalized" ? "correctResult" : "finalize",
                )}
          </button>
        </div>
      )}
    </section>
  );
}
function PredictionImport({ data }: { data: Row }) {
  const { t, lang } = useLanguage();
  const router = useRouter();
  const [home, setHome] = useState(0), [away, setAway] = useState(0),
    [memberId, setMemberId] = useState(""),
    [fixtureId, setFixtureId] = useState(""),
    [winner, setWinner] = useState(""), [firstGoal, setFirstGoal] = useState(""),
    [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState(false);
  const fixture = data.fixtures.find((f: Row) => f.id === fixtureId);
  const loadPrediction = (nextMemberId: string, nextFixtureId: string) => {
    const existing = (data.existingPredictions ?? []).find((p: Row) => p.member_id === nextMemberId && p.fixture_id === nextFixtureId);
    setHome(existing?.home_goals ?? 0);
    setAway(existing?.away_goals ?? 0);
    setWinner(existing?.predicted_winner ?? "");
    setFirstGoal(existing?.first_goal ?? "");
    setDone(false);
    setError("");
  };
  const updateScore = (nextHome: number, nextAway: number) => {
    setHome(nextHome);
    setAway(nextAway);
    setError("");
    setWinner(nextHome > nextAway ? "home" : nextAway > nextHome ? "away" : "draw");
    if (nextHome === 0 && nextAway === 0) setFirstGoal("nobody");
    else if (nextHome > 0 && nextAway === 0) setFirstGoal("home");
    else if (nextAway > 0 && nextHome === 0) setFirstGoal("away");
    else if (firstGoal === "nobody") setFirstGoal("");
  };
  return (
    <section className="panel">
      <h2>{t("importPrediction")}</h2>
      <p>{t("importPredictionHelp")}</p>
      <form onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setError(""); setDone(false);
        const form = new FormData(e.currentTarget);
        const selectedWinner = String(form.get("predicted_winner") || "");
        const selectedFirstGoal = String(form.get("first_goal") || "");
        if (selectedWinner === "draw" && home !== away) {
          setError("drawScoreMismatch");
          setBusy(false);
          return;
        }
        const expectedWinner = home > away ? "home" : away > home ? "away" : "draw";
        if (selectedWinner !== expectedWinner) {
          setError("winner_score_mismatch");
          setBusy(false);
          return;
        }
        if (
          (home === 0 && away === 0 && selectedFirstGoal !== "nobody") ||
          ((home > 0 || away > 0) && selectedFirstGoal === "nobody") ||
          (selectedFirstGoal === "home" && home === 0) ||
          (selectedFirstGoal === "away" && away === 0)
        ) {
          setError("first_goal_mismatch");
          setBusy(false);
          return;
        }
        try {
          await action("adminPrediction", {
            member_id: form.get("member_id"), fixture_id: form.get("fixture_id"),
            home_goals: home, away_goals: away,
            predicted_winner: selectedWinner, first_goal: selectedFirstGoal,
          });
          setDone(true); router.refresh();
        } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
      }}>
        <div className="form-grid">
          <label>{t("member")}<select name="member_id" required value={memberId} onChange={(e)=>{setMemberId(e.target.value);loadPrediction(e.target.value,fixtureId);}}><option value="">—</option>{data.members.map((m: Row) => <option value={m.id} key={m.id}>{m.display_name} · {m.email}</option>)}</select></label>
          <label>{t("selectFixture")}<select name="fixture_id" required value={fixtureId} onChange={(e)=>{setFixtureId(e.target.value);loadPrediction(memberId,e.target.value);}}><option value="">—</option>{data.fixtures.map((f: Row) => <option value={f.id} key={f.id}>{!f.demo && f.match_number ? `${t("matchNumber")} ${f.match_number} · ` : ""}{localized(f,"home",lang)} – {localized(f,"away",lang)} · {ist(f.kickoff,lang)}</option>)}</select></label>
          <label>{t("winnerQuestion")}<select name="predicted_winner" required disabled={!fixture} value={winner} onChange={(e)=>setWinner(e.target.value)}><option value="">—</option><option value="home" disabled={(home > 0 || away > 0) && home <= away}>{fixture ? localized(fixture,"home",lang) : t("homeWin")}</option><option value="draw" disabled={(home > 0 || away > 0) && home !== away}>{t("draw")}</option><option value="away" disabled={(home > 0 || away > 0) && away <= home}>{fixture ? localized(fixture,"away",lang) : t("awayWin")}</option></select></label>
          <label>{t("firstGoalQuestion")}<select name="first_goal" required disabled={!fixture} value={firstGoal} onChange={(e)=>setFirstGoal(e.target.value)}><option value="">—</option><option value="home" disabled={home === 0}>{fixture ? localized(fixture,"home",lang) : t("homeWin")}</option><option value="away" disabled={away === 0}>{fixture ? localized(fixture,"away",lang) : t("awayWin")}</option><option value="nobody" disabled={home !== 0 || away !== 0}>{t("nobody")}</option></select></label>
          <label>{t("homeGoals")}<input type="number" min="0" max="20" value={home} onChange={(e)=>updateScore(Number(e.target.value), away)} required /></label>
          <label>{t("awayGoals")}<input type="number" min="0" max="20" value={away} onChange={(e)=>updateScore(home, Number(e.target.value))} required /></label>
        </div>
        <ErrorMessage message={error} />
        {done && <p className="message success" role="status">{t("predictionImported")}</p>}
        <button className="button primary" disabled={busy}>{busy ? t("saving") : t("savePrediction")}</button>
      </form>
    </section>
  );
}
export function Admin({
  data,
  query,
}: {
  data: Row;
  query: Record<string, string>;
}) {
  const { t, lang } = useLanguage(),
    router = useRouter(),
    tab = query.tab ?? "overview";
  const [editor, setEditor] = useState<{
      kind: string;
      record: Row;
      fields: Field[];
      title: string;
      help?: string;
    } | null>(null),
    [review, setReview] = useState<Row | null>(null),
    [newMember, setNewMember] = useState(false),
    [editMember, setEditMember] = useState<Row | null>(null),
    [deleteMember, setDeleteMember] = useState<Row | null>(null),
    [deleteFixture, setDeleteFixture] = useState<Row | null>(null),
    [credentials, setCredentials] = useState<Row | null>(null),
    [newAccountType, setNewAccountType] = useState<"phone" | "email">("phone"),
    [promote, setPromote] = useState<Row | null>(null),
    [copied, setCopied] = useState(false),
    [selected, setSelected] = useState<string[]>([]),
    [predictionMember, setPredictionMember] = useState<string | null>(null),
    [predictorFixture, setPredictorFixture] = useState<string | null>(null),
    [busyReminder, setBusyReminder] = useState<string | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useDialog(Boolean(review || newMember || editMember || deleteMember || deleteFixture || promote), () => {
    if (!busy) {
      setReview(null);
      setNewMember(false);
      setEditMember(null);
      setDeleteMember(null);
      setDeleteFixture(null);
      setPromote(null);
    }
  });
  const tabs = [
    "overview",
    "members",
    "teams",
    "players",
    "rounds",
    "fixtures",
    "results",
    "predictions",
    "content",
    "news",
    "reports",
    "audit",
  ];
  const teamFields = [
    field("name_en"),
    field("name_ml", "text", false),
    field("short_name"),
    field("badge", "text", false),
    field("fair_play_rank", "number", false),
    field("active", "checkbox"),
  ];
  const playerFields: Field[] = [
    {...field("team_id","select"),options:(data.teams??[]).map((team:Row)=>({value:team.id,label:localized(team,"name",lang)}))},
    field("name_en"),field("name_ml","text",false),field("shirt_number","number",false),field("active","checkbox"),
  ];
  const roundFields = [
    field("name_en"),
    field("name_ml"),
    field("stage_en", "text", false),
    field("stage_ml", "text", false),
    field("sort_order", "number"),
    field("starts_at", "datetime-local", false, "roundStarts"),
    field("ends_at", "datetime-local", false, "roundEnds"),
    field("active", "checkbox"),
  ];
  const fixtureFields: Field[] = [
    field("match_number", "number", false, "matchNumberInput"),
    {
      ...field("round_id", "select"),
      options: data.rounds.map((r: Row) => ({
        value: r.id,
        label: localized(r, "name", lang),
      })),
    },
    ...["home_id", "away_id"].map((n) => ({
      ...field(n, "select"),
      options: (data.teams ?? []).map((r: Row) => ({
        value: r.id,
        label: localized(r, "name", lang),
      })),
    })),
    field("kickoff", "datetime-local", true, "kickoffInput"),
    field("venue_en", "text", false),
    field("venue_ml", "text", false),
    {
      ...field("status", "select"),
      options: [
        "scheduled",
        "postponed",
        "cancelled",
        "in_progress",
        "awaiting_result",
      ].map((s) => ({ value: s, label: t(s as Key) })),
    },
    field("knockout", "checkbox", false, "knockoutLabel"),
    field("demo", "checkbox", false, "demoLabel"),
    field("schedule_note_en", "textarea", false),
    field("schedule_note_ml", "textarea", false),
  ];
  const announcementFields = [
    field("title_en"),
    field("title_ml"),
    field("body_en", "textarea"),
    field("body_ml", "textarea"),
    field("published", "checkbox"),
    field("starts_at", "datetime-local", false),
    field("ends_at", "datetime-local", false),
  ];
  const open = (kind: string, record: Row, fields: Field[], help?: string) =>
    setEditor({
      kind,
      record,
      fields,
      title: t(record.id ? "edit" : "create") + " · " + t(kind as Key),
      help,
    });
  return (
    <>
      <PageTitle title={t("admin")} kicker={t("community")}>
        <ShieldCheck size={30} />
      </PageTitle>
      <nav className="admin-tabs">
        {tabs.map((key) => (
          <Link
            href={"/admin?tab=" + key}
            className={tab === key ? "active" : ""}
            key={key}
          >
            {t((key === "predictions" ? "importPrediction" : key) as Key)}
          </Link>
        ))}
      </nav>
      <ErrorMessage message={error} />
      {tab === "overview" && (
        <>
          <div className="admin-stats">
            {(
              [
                ["pendingCount", "pending", Users],
                ["approvedCount", "approved", ShieldCheck],
                ["upcoming", "upcoming", CalendarDays],
                ["awaitingCount", "awaiting", Clock3],
              ] as const
            ).map(([label, key, Icon]) => (
              <div className="stat-card" key={key}>
                <Icon />
                <div>
                  <span>{t(label)}</span>
                  <strong>{data.counts[key]}</strong>
                </div>
              </div>
            ))}
          </div>
          <section className="panel">
            <h2>{t("recentActions")}</h2>
            <Audit rows={data.audit} />
          </section>
        </>
      )}
      {tab === "members" && (
        <>
          <div className="section-heading">
            <h2>{t("members")}</h2>
            <button
              className="button primary"
              onClick={() => {
                setCredentials(null);
                setCopied(false);
                setNewMember(true);
              }}
            >
              <UserPlus size={18} />
              {t("addMember")}
            </button>
          </div>
          <form className="toolbar" action="/admin">
            <input type="hidden" name="tab" value="members" />
            <select
              name="filter"
              defaultValue={query.filter ?? "pending"}
              aria-label={t("membership")}
            >
              {["pending", "approved", "rejected", "suspended", "all"].map(
                (s) => (
                  <option key={s} value={s}>
                    {t((s === "pending" ? "pendingStatus" : s) as Key)}
                  </option>
                ),
              )}
            </select>
            <input
              placeholder={t("searchMembers")}
              aria-label={t("searchMembers")}
              name="q"
              defaultValue={query.q}
            />
            <button className="button secondary">{t("search")}</button>
          </form>
          {selected.length > 0 && (
            <button
              className="button primary"
              onClick={() => setReview({ ids: selected })}
            >
              {t("review")} ({selected.length})
            </button>
          )}
          <section className="panel table-panel">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        aria-label={t("all")}
                        checked={
                          data.members.length > 0 &&
                          selected.length ===
                            data.members.filter((m: Row) => m.role !== "admin")
                              .length
                        }
                        onChange={(e) =>
                          setSelected(
                            e.target.checked
                              ? data.members
                                  .filter((m: Row) => m.role !== "admin")
                                  .map((m: Row) => m.id)
                              : [],
                          )
                        }
                      />
                    </th>
                    <th>{t("member")}</th>
                    <th>{t("membership")}</th>
                    <th>{t("role")}</th>
                    <th>{t("requestDate")}</th>
                    <th>{t("review")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.members.map((m: Row) => (
                    <Fragment key={m.id}>
                    <tr>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={m.display_name}
                          disabled={m.role === "admin"}
                          checked={selected.includes(m.id)}
                          onChange={(e) =>
                            setSelected(
                              e.target.checked
                                ? [...selected, m.id]
                                : selected.filter((x) => x !== m.id),
                            )
                          }
                        />
                      </td>
                      <td>
                        <strong>{m.display_name}</strong>
                        <small className="block">{m.email}</small>
                        {m.review_note && (
                          <small className="block fine">{m.review_note}</small>
                        )}
                      </td>
                      <td>
                        <span className={"status " + m.membership}>
                          {t(
                            (m.membership === "pending"
                              ? "pendingStatus"
                              : m.membership) as Key,
                          )}
                        </span>
                      </td>
                      <td>
                        <span className={"status " + (m.role === "admin" ? "approved" : "scheduled")}>
                          {m.role === "admin" ? t("organizer") : t("member")}
                        </span>
                      </td>
                      <td>{ist(m.created_at, lang)}</td>
                      <td>
                        <div className="button-row">
                          <button
                            className="button secondary small"
                            onClick={() => setPredictionMember(predictionMember === m.id ? null : m.id)}
                            aria-expanded={predictionMember === m.id}
                            aria-controls={`admin-predictions-${m.id}`}
                          >
                            <Eye size={15} />
                            {predictionMember === m.id ? t("hidePredictions") : t("viewPredictions")}
                          </button>
                          {m.role !== "admin" && (
                            <>
                              <button className="button secondary small" onClick={() => setEditMember(m)}>
                                <Pencil size={15} /> {t("editCredentials")}
                              </button>
                              <button className="button secondary small" onClick={() => setReview({ ...m, ids: [m.id] })}>
                                {t("review")}
                              </button>
                              <button className="button danger small" onClick={() => setDeleteMember(m)}>
                                <Trash2 size={15} /> {t("deleteMember")}
                              </button>
                            </>
                          )}
                          {m.role === "member" && m.membership === "approved" && (
                            <button
                              className="button secondary small"
                              onClick={() => setPromote(m)}
                            >
                              <ShieldCheck size={15} />
                              {t("promoteAdmin")}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {predictionMember === m.id && (
                      <tr className="member-prediction-row" id={`admin-predictions-${m.id}`}>
                        <td colSpan={6}>
                          <div className="member-prediction-heading"><strong>{m.display_name} · {t("latestPredictions")}</strong></div>
                          <MemberPredictions rows={(data.memberPredictions ?? []).filter((item: Row) => item.member_id === m.id)} />
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
              {!data.members.length && <p className="empty">{t("noRows")}</p>}
            </div>
          </section>
        </>
      )}
      {(tab === "teams" || tab === "rounds") && (
        <>
          <div className="section-heading">
            <h2>{t(tab)}</h2>
            <button
              className="button primary"
              onClick={() =>
                open(
                  tab,
                  { sort_order: 0 },
                  tab === "teams" ? teamFields : roundFields,
                )
              }
            >
              <Plus size={17} />
              {t("create")}
            </button>
          </div>
          <div className="admin-records">
            {(tab === "teams" ? data.teams : data.rounds).map((r: Row) => (
              <article className="panel" key={r.id}>
                <span className="record-short">
                  {r.short_name ?? r.sort_order}
                </span>
                <h3>{localized(r, "name", lang)}</h3>
                <p className="fine">
                  {r.name_en}
                  <br />
                  {r.name_ml}
                </p>
                {!r.name_ml && (
                  <p className="message info">
                    <AlertTriangle size={16} />
                    {t("translationWarning")}
                  </p>
                )}
                <div className="section-heading">
                  <span className="status">
                    {r.active ? "✓" : "—"} {t("active")}
                  </span>
                  <button
                    className="button secondary small"
                    onClick={() =>
                      open(tab, r, tab === "teams" ? teamFields : roundFields)
                    }
                  >
                    {t("edit")}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
      {tab === "players" && (
        <AdminPlayers
          data={data}
          lang={lang}
          t={t}
          open={open}
          playerFields={playerFields}
        />
      )}
      {tab === "fixtures" && (
        <>
          <div className="section-heading">
            <p className="fine">{t("fixtureHelp")}</p>
            <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
              <button
                className="button secondary"
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await action("syncKnockouts", {});
                    router.refresh();
                  } catch (err: any) {
                    setError(err.message || "Failed to sync knockouts");
                  } finally {
                    setBusy(false);
                  }
                }}
                title={lang === "ml" ? "സെമി ഫൈനൽ, ഫൈനൽ ഫിക്സ്ചറുകൾ പോയിന്റ് പട്ടികയനുസരിച്ച് സ്വയം ക്രമീകരിക്കുക" : "Automatically sync semi-final and final fixtures based on points table standings"}
              >
                <Sparkles size={16} />
                {lang === "ml" ? "സെമി & ഫൈനൽ ഫിക്സ്ചർ സിങ്ക്" : "Sync Knockouts (SF & Final)"}
              </button>
              <button
                className="button primary"
                onClick={() =>
                  open(
                    "fixtures",
                    { status: "scheduled", knockout: false, demo: false, match_number: Math.max(0, ...(data.fixtures ?? []).filter((f: Row) => !f.demo).map((f: Row) => Number(f.match_number) || 0)) + 1 },
                    fixtureFields,
                    t("fixtureHelp") + " " + t("identityHelp"),
                  )
                }
              >
                <Plus size={18} />
                {t("create")}
              </button>
            </div>
          </div>
          <div className="admin-fixtures">
            {data.fixtures.map((f: Row) => (
              <article className="panel" key={f.id}>
                <div>
                  <span className={"status " + f.status}>
                    {t(f.status as Key)}
                  </span>
                  <h3>
                    {localized(f, "home", lang)} – {localized(f, "away", lang)}
                  </h3>
                  <p>
                    {!f.demo && f.match_number ? <><b className="match-number-label">{t("matchNumber")} {f.match_number}</b> · </> : null}{ist(f.kickoff, lang)} · {localized(f, "round", lang)}
                  </p>
                  <small>
                    {t("deadline")}: {ist(f.deadline, lang)}
                  </small>
                  {f.status === "scheduled" && (
                    <div style={{ marginTop: "4px", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
                      <Bell size={13} style={{ color: f.reminder_sent_at ? "#16a34a" : "#ca8a04" }} />
                      <span style={{ color: f.reminder_sent_at ? "#16a34a" : "#ca8a04", fontWeight: 500 }}>
                        {f.reminder_sent_at
                          ? `${t("reminderSentAt")} ${ist(f.reminder_sent_at, lang)}`
                          : t("reminderScheduled")}
                      </span>
                    </div>
                  )}
                </div>
                <div className="button-row">
                  <Link
                    className="button secondary small"
                    href={"/match?id=" + f.id}
                  >
                    {t("view")}
                  </Link>
                  {f.status === "scheduled" && (
                    <button
                      type="button"
                      className="button secondary small"
                      disabled={busyReminder === f.id}
                      onClick={async () => {
                        setBusyReminder(f.id);
                        setError("");
                        try {
                          const res = await action("sendReminder", { fixture_id: f.id });
                          alert(
                            `${t("reminderSent")}\nPending members: ${res.result.unpredictedTotal}\nSubscribed devices: ${res.result.subscriptionsTargeted}\nPush delivered: ${res.result.sentCount}`
                          );
                          router.refresh();
                        } catch (e: any) {
                          setError(e.message);
                        } finally {
                          setBusyReminder(null);
                        }
                      }}
                    >
                      <Bell size={14} />
                      {busyReminder === f.id ? t("saving") : t("send30MinReminder")}
                    </button>
                  )}
                  {f.status !== "finalized" && (
                    <button
                      className="button secondary small"
                      onClick={() =>
                        open(
                          "fixtures",
                          f,
                          fixtureFields,
                          t("fixtureHelp") + " " + t("identityHelp"),
                        )
                      }
                    >
                      {t("edit")}
                    </button>
                  )}
                  <button
                    className="button secondary small"
                    aria-expanded={predictorFixture === f.id}
                    aria-controls={`fixture-predictors-${f.id}`}
                    onClick={() => setPredictorFixture(predictorFixture === f.id ? null : f.id)}
                  >
                    <Users size={15} /> {t("viewPredictors")} ({f.prediction_count ?? 0})
                  </button>
                  <button
                    className="button danger small"
                    onClick={() => { setError(""); setDeleteFixture(f); }}
                  >
                    <Trash2 size={15} /> {t("deleteFixture")}
                  </button>
                </div>
                {predictorFixture === f.id && (
                  <div className="fixture-predictors" id={`fixture-predictors-${f.id}`}>
                    <div className="fixture-predictors-heading">
                      <strong>{t("matchPredictors")}</strong>
                      <span>{f.prediction_count ?? 0} {Number(f.prediction_count) === 1 ? t("memberPredicted") : t("membersPredicted")}</span>
                    </div>
                    {(data.fixturePredictors ?? []).filter((p: Row) => p.fixture_id === f.id).length ? (
                      <div className="fixture-predictor-grid">
                        {(data.fixturePredictors ?? []).filter((p: Row) => p.fixture_id === f.id).map((p: Row, index: number) => (
                          <div className="fixture-predictor" key={p.member_id}>
                            <span>{index + 1}</span>
                            <div><b>{p.display_name}</b><small>{t("submittedAt")} {ist(p.submitted_at, lang)}</small></div>
                          </div>
                        ))}
                      </div>
                    ) : <p className="fixture-predictors-empty">{t("noPredictors")}</p>}
                  </div>
                )}
              </article>
            ))}
          </div>
        </>
      )}
      {tab === "results" && <Results key={data.page} data={data} />}
      {tab === "predictions" && <PredictionImport data={data} />}
      {tab === "news" && <AdminNews data={data} lang={lang} t={t} />}
      {tab === "content" && (
        <>
          <div className="section-heading">
            <h2>{t("announcements")}</h2>
            <button
              className="button primary"
              onClick={() =>
                open("announcements", { published: false }, announcementFields)
              }
            >
              <Plus size={18} />
              {t("create")}
            </button>
          </div>
          <div className="admin-records">
            {data.announcements.map((a: Row) => (
              <article className="panel" key={a.id}>
                <h3>{localized(a, "title", lang)}</h3>
                <p>{localized(a, "body", lang)}</p>
                <div className="section-heading">
                  <span>
                    {a.published ? "✓" : "—"} {t("published")}
                  </span>
                  <button
                    className="button secondary small"
                    onClick={() => open("announcements", a, announcementFields)}
                  >
                    {t("edit")}
                  </button>
                </div>
              </article>
            ))}
          </div>
          <div className="section-heading lower">
            <h2>{t("rulesHistory")}</h2>
            <button
              className="button primary"
              onClick={() =>
                setEditor({
                  kind: "rules",
                  record: {
                    body_en: data.rulesHistory[0]?.body_en ?? "",
                    body_ml: data.rulesHistory[0]?.body_ml ?? "",
                    contact: data.rulesHistory[0]?.contact ?? "",
                  },
                  fields: [
                    field("body_en", "textarea"),
                    field("body_ml", "textarea"),
                    field("contact", "text", false, "contactInput"),
                  ],
                  title: t("saveRules"),
                })
              }
            >
              {t("saveRules")}
            </button>
          </div>
          <section className="panel">
            {data.rulesHistory.length ? (
              data.rulesHistory.map((r: Row) => (
                <details key={r.id}>
                  <summary>{ist(r.created_at, lang)}</summary>
                  <p className="pre-wrap">{localized(r, "body", lang)}</p>
                  <p>{r.contact}</p>
                </details>
              ))
            ) : (
              <p>{t("noRows")}</p>
            )}
          </section>
        </>
      )}
      {tab === "reports" && (
        <section className="panel">
          <h2>{t("reports")}</h2>
          <p>{t("reportText")}</p>
          <div className="report-grid">
            {["fixtures", "predictions", "standings", "membership"].map(
              (kind) => (
                <a
                  className="report-card"
                  key={kind}
                  href={"/api/export?type=" + kind}
                >
                  <Download />
                  <h3>
                    {t((kind === "standings" ? "leaderboard" : kind) as Key)}
                  </h3>
                  <span>{t("exportCSV")}</span>
                </a>
              ),
            )}
          </div>
        </section>
      )}
      {tab === "audit" && (
        <section className="panel">
          <Audit rows={data.audit} />
        </section>
      )}
      {["members", "fixtures", "results", "audit"].includes(tab) && (
        <Pagination data={data} path="/admin" query={query} />
      )}
      {editor && <Editor {...editor} onClose={() => setEditor(null)} />}
      {newMember && (
        <div className="modal-backdrop">
          <section className="modal" role="dialog" aria-modal="true" aria-label={t("addMember")}>
            <div className="section-heading">
              <h2>{credentials ? t("credentialsReady") : t("addMember")}</h2>
              <button className="icon-button" aria-label={t("close")} onClick={() => setNewMember(false)}>
                <X />
              </button>
            </div>
            {credentials ? (
              <div className="credentials-card" role="status">
                <KeyRound size={30} />
                <div><span>{t("accountLogin")}</span><strong>{credentials.identifier}</strong></div>
                <div><span>{t("generatedPassword")}</span><strong>{credentials.password}</strong></div>
                <p className="fine">{t("passwordHelp")}</p>
                <button
                  className="button primary"
                  onClick={async () => {
                    const value = `${t("accountLogin")}: ${credentials.identifier}\n${t("generatedPassword")}: ${credentials.password}`;
                    try {
                      if (!navigator.clipboard) throw new Error("clipboard");
                      await navigator.clipboard.writeText(value);
                      setCopied(true);
                    } catch {
                      setError("copy_failed");
                    }
                  }}
                >
                  <Copy size={17} />
                  {t(copied ? "credentialsCopied" : "copyCredentials")}
                </button>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  setError("");
                  const form = new FormData(e.currentTarget);
                  try {
                    const response = await action("createMember", {
                      display_name: form.get("display_name"),
                      identifier: newAccountType === "phone"
                        ? String(form.get("country_code")) + String(form.get("mobile")).replace(/\D/g, "")
                        : form.get("email"),
                      password: form.get("password"),
                      language: form.get("language"),
                    });
                    setCredentials(response.result);
                    router.refresh();
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <p className="fine">{t("addMemberHelp")}</p>
                <div className="form-grid">
                  <label>{t("display_name")}<input name="display_name" required minLength={2} maxLength={50} /></label>
                  <label>{t("accountType")}<select value={newAccountType} onChange={(e)=>setNewAccountType(e.target.value as "phone"|"email")}><option value="phone">{t("mobileNumber")}</option><option value="email">{t("email")}</option></select></label>
                  {newAccountType === "phone" ? <>
                    <label>{t("countryCode")}<select name="country_code" defaultValue="+91">{countryCodes.map(([country,code])=><option value={code} key={country+code}>{country} {code}</option>)}</select></label>
                    <label>{t("mobileNumber")}<input name="mobile" required inputMode="numeric" pattern="[0-9 ]{6,15}" autoComplete="tel-national" /></label>
                  </> : <label>{t("email")}<input name="email" type="email" required autoComplete="email" maxLength={254} /></label>}
                  <label>{t("password")}<PasswordInput name="password" required minLength={10} maxLength={128} autoComplete="new-password" /></label>
                  <label>{t("language")}<select name="language"><option value="en">English</option><option value="ml">മലയാളം</option></select></label>
                </div>
                <ErrorMessage message={error} />
                <button className="button primary" disabled={busy}>
                  <UserPlus size={18} /> {busy ? t("saving") : t("addMember")}
                </button>
              </form>
            )}
          </section>
        </div>
      )}
      {editMember && (() => {
        const phone = String(editMember.email).startsWith("+") ? splitPhone(editMember.email) : null;
        return <div className="modal-backdrop">
          <section className="modal" role="dialog" aria-modal="true" aria-label={t("editCredentials")}>
            <div className="section-heading"><h2>{t("editCredentials")} · {editMember.display_name}</h2><button className="icon-button" aria-label={t("close")} onClick={()=>setEditMember(null)}><X /></button></div>
            <p className="fine">{t("editCredentialsHelp")}</p>
            <form onSubmit={async(e)=>{
              e.preventDefault(); setBusy(true); setError(""); const form=new FormData(e.currentTarget);
              try {
                const identifier = phone ? String(form.get("country_code"))+String(form.get("mobile")).replace(/\D/g,"") : form.get("email");
                await action("updateMember", { member_id:editMember.id, display_name:form.get("display_name"), identifier, password:form.get("password") });
                setEditMember(null); router.refresh();
              } catch(e){ setError((e as Error).message); } finally { setBusy(false); }
            }}>
              <div className="form-grid">
                <label>{t("display_name")}<input name="display_name" defaultValue={editMember.display_name} required minLength={2} maxLength={50} /></label>
                {phone ? <><label>{t("countryCode")}<select name="country_code" defaultValue={phone.code}>{countryCodes.map(([country,code])=><option value={code} key={country+code}>{country} {code}</option>)}</select></label><label>{t("mobileNumber")}<input name="mobile" defaultValue={phone.number} required inputMode="numeric" pattern="[0-9 ]{6,15}" /></label></> : <label>{t("email")}<input name="email" type="email" defaultValue={editMember.email} required /></label>}
                <label>{t("newPasswordOptional")}<PasswordInput name="password" minLength={10} maxLength={128} autoComplete="new-password" /></label>
              </div>
              <ErrorMessage message={error} />
              <button className="button primary" disabled={busy}>{busy?t("saving"):t("save")}</button>
            </form>
          </section>
        </div>;
      })()}
      {promote && (
        <div className="modal-backdrop">
          <section className="modal" role="dialog" aria-modal="true" aria-label={t("promoteAdmin")}>
            <div className="section-heading">
              <h2>{t("promoteAdmin")} · {promote.display_name}</h2>
              <button className="icon-button" aria-label={t("close")} onClick={() => setPromote(null)}><X /></button>
            </div>
            <p>{t("promoteAdminHelp")}</p>
            <ErrorMessage message={error} />
            <button
              className="button primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  await action("promote", { member_id: promote.id });
                  setPromote(null);
                  router.refresh();
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <ShieldCheck size={18} /> {busy ? t("saving") : t("promoteAdmin")}
            </button>
          </section>
        </div>
      )}
      {deleteMember && (
        <div className="modal-backdrop">
          <section className="modal" role="dialog" aria-modal="true" aria-label={t("deleteMember")}>
            <div className="section-heading">
              <h2>{t("deleteMember")} · {deleteMember.display_name}</h2>
              <button className="icon-button" aria-label={t("close")} onClick={() => setDeleteMember(null)}><X /></button>
            </div>
            <p>{t("deleteMemberHelp")}</p>
            <ErrorMessage message={error} />
            <div className="button-row">
              <button className="button secondary" disabled={busy} onClick={() => setDeleteMember(null)}>{t("cancel")}</button>
              <button className="button danger" disabled={busy} onClick={async () => {
                setBusy(true); setError("");
                try {
                  await action("deleteMember", { member_id: deleteMember.id });
                  setDeleteMember(null); router.refresh();
                } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
              }}><Trash2 size={18} /> {busy ? t("saving") : t("deletePermanently")}</button>
            </div>
          </section>
        </div>
      )}
      {deleteFixture && (
        <div className="modal-backdrop">
          <section className="modal" role="dialog" aria-modal="true" aria-label={t("deleteFixture")}>
            <div className="section-heading">
              <h2>{t("deleteFixture")} · {localized(deleteFixture, "home", lang)} – {localized(deleteFixture, "away", lang)}</h2>
              <button className="icon-button" aria-label={t("close")} onClick={() => setDeleteFixture(null)}><X /></button>
            </div>
            <p>{t("deleteFixtureHelp")}</p>
            <ErrorMessage message={error} />
            <div className="button-row">
              <button className="button secondary" disabled={busy} onClick={() => setDeleteFixture(null)}>{t("cancel")}</button>
              <button className="button danger" disabled={busy} onClick={async () => {
                setBusy(true); setError("");
                try {
                  await action("deleteFixture", { fixture_id: deleteFixture.id });
                  setDeleteFixture(null); router.refresh();
                } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
              }}><Trash2 size={18} /> {busy ? t("saving") : t("deletePermanently")}</button>
            </div>
          </section>
        </div>
      )}
      {review && (
        <div className="modal-backdrop">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={t("review")}
          >
            <div className="section-heading">
              <h2>
                {t("review")} · {review.display_name ?? review.ids.length}
              </h2>
              <button
                autoFocus
                className="icon-button"
                aria-label={t("close")}
                onClick={() => setReview(null)}
              >
                <X />
              </button>
            </div>
            <p>{t("confirmEffect")}</p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setError("");
                const form = new FormData(e.currentTarget);
                try {
                  for (const id of review.ids)
                    await action("review", {
                      member_id: id,
                      membership: form.get("membership"),
                      note: form.get("note"),
                    });
                  setSelected([]);
                  setReview(null);
                  router.refresh();
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>
                {t("membership")}
                <select name="membership" required>
                  <option value="approved">
                    {t("approve")} / {t("restore")}
                  </option>
                  <option value="rejected">{t("reject")}</option>
                  <option value="suspended">{t("suspend")}</option>
                </select>
              </label>
              <label>
                {t("reviewNote")}
                <textarea name="note" maxLength={10000} />
              </label>
              <ErrorMessage message={error} />
              <button className="button primary" disabled={busy}>
                <Check size={18} />
                {busy ? t("saving") : t("confirm")}
              </button>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
