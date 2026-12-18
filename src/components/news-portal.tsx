"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useLanguage } from "./provider";
import type { Row } from "@/lib/db";

export function NewsPortal({
  news,
  sections,
}: {
  news: Row[];
  sections: Row[];
}) {
  const { lang } = useLanguage();
  const [activeSlug, setActiveSlug] = useState<string>("all");
  const [query, setQuery] = useState("");

  const sectionMap = useMemo(() => {
    const map: Record<string, Row> = {};
    for (const s of sections) map[s.slug] = s;
    return map;
  }, [sections]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return news.filter((item) => {
      if (activeSlug !== "all" && item.category !== activeSlug) return false;
      if (!q) return true;
      const hay = [
        item.title_en,
        item.title_ml,
        item.excerpt_en,
        item.excerpt_ml,
        ...(item.tags || []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [news, activeSlug, query]);

  const breaking = useMemo(
    () => news.find((n) => n.is_breaking) || null,
    [news],
  );

  const lead = filtered[0] || null;
  const secondary = filtered.slice(1, 3);
  const wire = filtered.slice(3, 8);
  const rest = filtered.slice(8);

  const serifFont = '"Noto Serif Malayalam", Georgia, "Times New Roman", serif';

  const getSectionLabel = (slug: string) => {
    const sec = sectionMap[slug];
    if (sec) return lang === "ml" ? sec.name_ml : sec.name_en;
    return slug;
  };

  const titleOf = (item: Row) =>
    (lang === "ml" ? item.title_ml || item.title_en : item.title_en) || "";

  const excerptOf = (item: Row) =>
    (lang === "ml" ? item.excerpt_ml || item.excerpt_en : item.excerpt_en) || "";

  const formatDate = (d: string) =>
    d
      ? new Date(d).toLocaleDateString(lang === "ml" ? "ml-IN" : "en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "";

  const todayStr = new Date().toLocaleDateString(
    lang === "ml" ? "ml-IN" : "en-IN",
    { weekday: "long", day: "numeric", month: "long", year: "numeric" },
  );

  return (
    <div className="newsroom-root">
      {/* Editorial Masthead */}
      <div className="newsroom-masthead">
        <div className="newsroom-masthead-inner">
          <div className="newsroom-brand">
            <h1 style={{ fontFamily: serifFont }}>
              {lang === "ml" ? "SBK കായിക വാർത്തകൾ" : "SBK SPORTS"}
            </h1>
            <span>
              {lang === "ml" ? "വാർത്തകളും വിശകലനങ്ങളും" : "News & Analysis"}
            </span>
          </div>
          <div className="newsroom-date">{todayStr}</div>
        </div>
      </div>

      {/* Clean Text Section Navigation (No emojis, no scrollbar) */}
      <nav aria-label="Sports news sections" className="newsroom-nav">
        <div className="newsroom-nav-inner">
          <div className="newsroom-tabs">
            <button
              type="button"
              onClick={() => setActiveSlug("all")}
              className={`newsroom-tab ${activeSlug === "all" ? "active" : ""}`}
              style={{
                borderBottomColor:
                  activeSlug === "all" ? "#0f3d99" : "transparent",
                fontFamily: lang === "ml" ? serifFont : undefined,
              }}
            >
              {lang === "ml" ? "എല്ലാം" : "All Sports"}
            </button>
            {sections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSlug(sec.slug)}
                className={`newsroom-tab ${activeSlug === sec.slug ? "active" : ""}`}
                style={{
                  borderBottomColor:
                    activeSlug === sec.slug
                      ? sec.accent_color || "#0f3d99"
                      : "transparent",
                  fontFamily: lang === "ml" ? serifFont : undefined,
                }}
              >
                {lang === "ml" ? sec.name_ml : sec.name_en}
              </button>
            ))}
          </div>

          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={lang === "ml" ? "വാർത്തകൾ തിരയുക..." : "Search news..."}
            className="newsroom-search"
          />
        </div>
      </nav>

      {/* Breaking News Strip */}
      {breaking && (
        <div style={{ maxWidth: "1240px", margin: "16px auto 0", padding: "0 24px" }}>
          <Link
            href={`/news/${breaking.slug}`}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              padding: "10px 14px",
              background: "#fef2f2",
              borderLeft: "3px solid #c81e1e",
              textDecoration: "none",
              color: "#111827",
              fontSize: "13px",
              borderRadius: "4px",
            }}
          >
            <span
              style={{
                color: "#c81e1e",
                fontWeight: 800,
                fontSize: "11px",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                flexShrink: 0,
              }}
            >
              {lang === "ml" ? "ബ്രേക്കിംഗ്" : "Breaking"}
            </span>
            <span style={{ fontWeight: 700, fontFamily: serifFont }}>
              {titleOf(breaking)}
            </span>
          </Link>
        </div>
      )}

      {/* Main Editorial Grid */}
      <main className="newsroom-main">
        {!filtered.length ? (
          <p style={{ padding: "56px 0", textAlign: "center", color: "#64748b" }}>
            {lang === "ml"
              ? "ഈ വിഭാഗത്തിൽ വാർത്തകൾ ഒന്നും ലഭ്യമല്ല."
              : "No articles found in this section."}
          </p>
        ) : (
          <>
            <section
              className="newsroom-lead-grid"
              style={
                secondary.length === 0 && wire.length === 0
                  ? { gridTemplateColumns: "1fr" }
                  : undefined
              }
            >
              {/* Main Lead Story */}
              {lead && (
                <article>
                  <Link
                    href={`/news/${lead.slug}`}
                    className="newsroom-card-link"
                    style={{ textDecoration: "none", color: "inherit", display: "block" }}
                  >
                    {lead.image_url && (
                      <div
                        className="newsroom-photo"
                        style={{ aspectRatio: "16 / 9", marginBottom: "16px" }}
                      >
                        <img src={lead.image_url} alt={titleOf(lead)} />
                      </div>
                    )}
                    <div
                      className="newsroom-kicker"
                      style={{ color: sectionMap[lead.category]?.accent_color || "#0f3d99" }}
                    >
                      <span>{getSectionLabel(lead.category)}</span>
                    </div>
                    <h2
                      className="newsroom-serif"
                      style={{
                        fontFamily: serifFont,
                        fontSize: "clamp(24px, 2.6vw, 32px)",
                        fontWeight: 700,
                        lineHeight: 1.28,
                        color: "#0f172a",
                        margin: "0 0 10px",
                      }}
                    >
                      {titleOf(lead)}
                    </h2>
                    {excerptOf(lead) && (
                      <p
                        style={{
                          fontFamily: lang === "ml" ? serifFont : undefined,
                          fontSize: "15px",
                          color: "#334155",
                          lineHeight: 1.65,
                          margin: "0 0 12px",
                        }}
                      >
                        {excerptOf(lead)}
                      </p>
                    )}
                    <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>
                      {lead.author_credit || lead.author_name || "SBK Sports Desk"} ·{" "}
                      {formatDate(lead.published_at)}
                    </div>
                  </Link>
                </article>
              )}

              {/* Secondary Stacked Stories */}
              {secondary.length > 0 && (
                <div className="newsroom-mid-col">
                  {secondary.map((item, idx) => (
                    <article
                      key={item.id}
                      style={{
                        paddingBottom: idx < secondary.length - 1 ? "20px" : 0,
                        borderBottom:
                          idx < secondary.length - 1 ? "1px solid #e2e8f0" : "none",
                      }}
                    >
                      <Link
                        href={`/news/${item.slug}`}
                        className="newsroom-card-link"
                        style={{ textDecoration: "none", color: "inherit", display: "block" }}
                      >
                        {item.image_url && (
                          <div
                            className="newsroom-photo"
                            style={{ aspectRatio: "16 / 9", marginBottom: "10px" }}
                          >
                            <img src={item.image_url} alt={titleOf(item)} />
                          </div>
                        )}
                        <div
                          className="newsroom-kicker"
                          style={{ color: sectionMap[item.category]?.accent_color || "#0f3d99" }}
                        >
                          {getSectionLabel(item.category)}
                        </div>
                        <h3
                          className="newsroom-serif"
                          style={{
                            fontFamily: serifFont,
                            fontSize: "18px",
                            fontWeight: 700,
                            lineHeight: 1.35,
                            color: "#0f172a",
                            margin: "0 0 6px",
                          }}
                        >
                          {titleOf(item)}
                        </h3>
                        <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 500 }}>
                          {formatDate(item.published_at)}
                        </div>
                      </Link>
                    </article>
                  ))}
                </div>
              )}

              {/* Latest Wire */}
              {wire.length > 0 && (
                <aside className="newsroom-wire">
                  <h3 style={{ fontFamily: lang === "ml" ? serifFont : undefined }}>
                    {lang === "ml" ? "ഏറ്റവും പുതിയവ" : "Latest Updates"}
                  </h3>
                  {wire.map((item, idx) => (
                    <div
                      key={item.id}
                      style={{
                        padding: "11px 0",
                        borderBottom: idx < wire.length - 1 ? "1px solid #e2e8f0" : "none",
                      }}
                    >
                      <Link
                        href={`/news/${item.slug}`}
                        style={{ textDecoration: "none", color: "inherit", display: "block" }}
                      >
                        <div
                          style={{
                            fontSize: "11px",
                            fontWeight: 700,
                            color: sectionMap[item.category]?.accent_color || "#0f3d99",
                            marginBottom: "4px",
                          }}
                        >
                          {getSectionLabel(item.category)} · {formatDate(item.published_at)}
                        </div>
                        <div
                          className="newsroom-serif"
                          style={{
                            fontFamily: serifFont,
                            fontSize: "14.5px",
                            fontWeight: 600,
                            color: "#0f172a",
                            lineHeight: 1.45,
                          }}
                        >
                          {titleOf(item)}
                        </div>
                      </Link>
                    </div>
                  ))}
                </aside>
              )}
            </section>

            {/* Remaining Stories Grid */}
            {rest.length > 0 && (
              <section style={{ marginTop: "32px" }}>
                <div
                  style={{
                    fontSize: "14px",
                    fontWeight: 800,
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                    borderBottom: "2px solid #0a1839",
                    paddingBottom: "8px",
                    marginBottom: "20px",
                    color: "#0a1839",
                    fontFamily: lang === "ml" ? serifFont : undefined,
                  }}
                >
                  {lang === "ml" ? "കൂടുതൽ വാർത്തകൾ" : "More Stories"}
                </div>
                <div className="newsroom-more-grid">
                  {rest.map((item) => (
                    <article key={item.id} className="newsroom-more-card">
                      <Link
                        href={`/news/${item.slug}`}
                        className="newsroom-card-link"
                        style={{ textDecoration: "none", color: "inherit", display: "block" }}
                      >
                        {item.image_url && (
                          <div
                            className="newsroom-photo"
                            style={{ aspectRatio: "16 / 9", marginBottom: "12px" }}
                          >
                            <img src={item.image_url} alt={titleOf(item)} />
                          </div>
                        )}
                        <div
                          className="newsroom-kicker"
                          style={{ color: sectionMap[item.category]?.accent_color || "#0f3d99" }}
                        >
                          {getSectionLabel(item.category)}
                        </div>
                        <h4
                          className="newsroom-serif"
                          style={{
                            fontFamily: serifFont,
                            fontSize: "17px",
                            fontWeight: 700,
                            lineHeight: 1.38,
                            color: "#0f172a",
                            margin: "0 0 8px",
                          }}
                        >
                          {titleOf(item)}
                        </h4>
                        <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 500 }}>
                          {formatDate(item.published_at)}
                        </div>
                      </Link>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
