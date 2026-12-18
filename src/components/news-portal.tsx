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

  const serifFont =
    lang === "ml"
      ? 'var(--font-noto-serif-ml), "Noto Serif Malayalam", Georgia, serif'
      : 'Georgia, "Times New Roman", serif';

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

  return (
    <div style={{ background: "#ffffff", color: "#111827", minHeight: "75vh" }}>
      {/* Clean Text Section Navigation (No emojis, no pill buttons) */}
      <nav
        aria-label="Sports news sections"
        style={{
          borderBottom: "2px solid #111827",
          background: "#ffffff",
          position: "sticky",
          top: 0,
          zIndex: 20,
        }}
      >
        <div
          style={{
            maxWidth: "1240px",
            margin: "0 auto",
            padding: "0 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "16px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "24px",
              overflowX: "auto",
            }}
          >
            <button
              type="button"
              onClick={() => setActiveSlug("all")}
              style={{
                background: "none",
                border: "none",
                borderBottom:
                  activeSlug === "all"
                    ? "3px solid #0f3d99"
                    : "3px solid transparent",
                padding: "13px 2px 11px",
                fontSize: "14px",
                fontWeight: 700,
                color: activeSlug === "all" ? "#111827" : "#6b7280",
                cursor: "pointer",
                whiteSpace: "nowrap",
                marginBottom: "-2px",
              }}
            >
              {lang === "ml" ? "എല്ലാ കായിക ഇനങ്ങളും" : "All Sports"}
            </button>
            {sections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSlug(sec.slug)}
                style={{
                  background: "none",
                  border: "none",
                  borderBottom:
                    activeSlug === sec.slug
                      ? `3px solid ${sec.accent_color || "#0f3d99"}`
                      : "3px solid transparent",
                  padding: "13px 2px 11px",
                  fontSize: "14px",
                  fontWeight: 700,
                  color: activeSlug === sec.slug ? "#111827" : "#6b7280",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  marginBottom: "-2px",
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
            style={{
              border: "1px solid #d1d5db",
              borderRadius: "4px",
              padding: "6px 10px",
              fontSize: "13px",
              width: "190px",
              flexShrink: 0,
            }}
          />
        </div>
      </nav>

      {/* Breaking News Strip */}
      {breaking && (
        <div style={{ maxWidth: "1240px", margin: "14px auto 0", padding: "0 20px" }}>
          <Link
            href={`/news/${breaking.slug}`}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              padding: "9px 14px",
              background: "#fef2f2",
              borderLeft: "3px solid #c81e1e",
              textDecoration: "none",
              color: "#111827",
              fontSize: "13px",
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
      <main style={{ maxWidth: "1240px", margin: "22px auto 60px", padding: "0 20px" }}>
        {!filtered.length ? (
          <p style={{ padding: "48px 0", textAlign: "center", color: "#6b7280" }}>
            {lang === "ml"
              ? "ഈ വിഭാഗത്തിൽ വാർത്തകൾ ഒന്നും ലഭ്യമല്ല."
              : "No articles found in this section."}
          </p>
        ) : (
          <>
            <section
              className="newsroom-lead-grid"
              style={{
                display: "grid",
                gridTemplateColumns:
                  secondary.length > 0 || wire.length > 0
                    ? "minmax(0, 1.8fr) minmax(0, 1fr) minmax(0, 0.85fr)"
                    : "1fr",
                gap: "24px",
                paddingBottom: "28px",
                borderBottom: "1px solid #e5e7eb",
              }}
            >
              {/* Main Lead Story */}
              {lead && (
                <article>
                  <Link
                    href={`/news/${lead.slug}`}
                    style={{ textDecoration: "none", color: "inherit", display: "block" }}
                  >
                    {lead.image_url && (
                      <div
                        style={{
                          width: "100%",
                          aspectRatio: "16 / 9",
                          borderRadius: "4px",
                          overflow: "hidden",
                          background: "#f3f4f6",
                          marginBottom: "14px",
                        }}
                      >
                        <img
                          src={lead.image_url}
                          alt={titleOf(lead)}
                          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                        />
                      </div>
                    )}
                    <div
                      style={{
                        fontSize: "11px",
                        fontWeight: 800,
                        textTransform: "uppercase",
                        letterSpacing: "0.08em",
                        color: sectionMap[lead.category]?.accent_color || "#0f3d99",
                        marginBottom: "6px",
                      }}
                    >
                      {getSectionLabel(lead.category)}
                    </div>
                    <h1
                      style={{
                        fontFamily: serifFont,
                        fontSize: "clamp(24px, 2.8vw, 32px)",
                        fontWeight: 700,
                        lineHeight: 1.24,
                        color: "#111827",
                        marginBottom: "10px",
                      }}
                    >
                      {titleOf(lead)}
                    </h1>
                    {excerptOf(lead) && (
                      <p
                        style={{
                          fontSize: "15px",
                          color: "#374151",
                          lineHeight: 1.6,
                          marginBottom: "12px",
                        }}
                      >
                        {excerptOf(lead)}
                      </p>
                    )}
                    <div style={{ fontSize: "12px", color: "#6b7280", fontWeight: 500 }}>
                      {lead.author_credit || lead.author_name || "SBK Sports Desk"} ·{" "}
                      {formatDate(lead.published_at)}
                    </div>
                  </Link>
                </article>
              )}

              {/* Secondary Stacked Stories */}
              {secondary.length > 0 && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "20px",
                    borderLeft: "1px solid #e5e7eb",
                    borderRight: wire.length > 0 ? "1px solid #e5e7eb" : "none",
                    padding: "0 20px",
                  }}
                >
                  {secondary.map((item, idx) => (
                    <article
                      key={item.id}
                      style={{
                        paddingBottom: idx < secondary.length - 1 ? "18px" : 0,
                        borderBottom:
                          idx < secondary.length - 1 ? "1px solid #e5e7eb" : "none",
                      }}
                    >
                      <Link
                        href={`/news/${item.slug}`}
                        style={{ textDecoration: "none", color: "inherit", display: "block" }}
                      >
                        {item.image_url && (
                          <div
                            style={{
                              width: "100%",
                              aspectRatio: "16 / 10",
                              borderRadius: "4px",
                              overflow: "hidden",
                              background: "#f3f4f6",
                              marginBottom: "10px",
                            }}
                          >
                            <img
                              src={item.image_url}
                              alt={titleOf(item)}
                              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                            />
                          </div>
                        )}
                        <div
                          style={{
                            fontSize: "11px",
                            fontWeight: 800,
                            textTransform: "uppercase",
                            letterSpacing: "0.08em",
                            color: sectionMap[item.category]?.accent_color || "#0f3d99",
                            marginBottom: "4px",
                          }}
                        >
                          {getSectionLabel(item.category)}
                        </div>
                        <h2
                          style={{
                            fontFamily: serifFont,
                            fontSize: "18px",
                            fontWeight: 700,
                            lineHeight: 1.3,
                            color: "#111827",
                            marginBottom: "6px",
                          }}
                        >
                          {titleOf(item)}
                        </h2>
                        <div style={{ fontSize: "12px", color: "#6b7280" }}>
                          {formatDate(item.published_at)}
                        </div>
                      </Link>
                    </article>
                  ))}
                </div>
              )}

              {/* Latest Wire */}
              {wire.length > 0 && (
                <aside>
                  <h3
                    style={{
                      fontSize: "13px",
                      fontWeight: 800,
                      textTransform: "uppercase",
                      letterSpacing: "0.08em",
                      borderBottom: "2px solid #111827",
                      paddingBottom: "8px",
                      marginBottom: "12px",
                    }}
                  >
                    {lang === "ml" ? "ഏറ്റവും പുതിയവ" : "Latest Updates"}
                  </h3>
                  {wire.map((item, idx) => (
                    <div
                      key={item.id}
                      style={{
                        padding: "10px 0",
                        borderBottom: idx < wire.length - 1 ? "1px solid #e5e7eb" : "none",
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
                            marginBottom: "3px",
                          }}
                        >
                          {getSectionLabel(item.category)} · {formatDate(item.published_at)}
                        </div>
                        <div
                          style={{
                            fontFamily: serifFont,
                            fontSize: "14px",
                            fontWeight: 600,
                            color: "#111827",
                            lineHeight: 1.38,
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

            {/* Remaining Stories 4-Column Grid */}
            {rest.length > 0 && (
              <section style={{ marginTop: "28px" }}>
                <div
                  style={{
                    fontSize: "15px",
                    fontWeight: 800,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    borderBottom: "1px solid #111827",
                    paddingBottom: "8px",
                    marginBottom: "18px",
                  }}
                >
                  {lang === "ml" ? "കൂടുതൽ വാർത്തകൾ" : "More Stories"}
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
                    gap: "20px",
                  }}
                >
                  {rest.map((item) => (
                    <article key={item.id}>
                      <Link
                        href={`/news/${item.slug}`}
                        style={{ textDecoration: "none", color: "inherit", display: "block" }}
                      >
                        {item.image_url && (
                          <div
                            style={{
                              width: "100%",
                              aspectRatio: "16 / 10",
                              borderRadius: "4px",
                              overflow: "hidden",
                              background: "#f3f4f6",
                              marginBottom: "10px",
                            }}
                          >
                            <img
                              src={item.image_url}
                              alt={titleOf(item)}
                              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                            />
                          </div>
                        )}
                        <div
                          style={{
                            fontSize: "11px",
                            fontWeight: 800,
                            textTransform: "uppercase",
                            letterSpacing: "0.08em",
                            color: sectionMap[item.category]?.accent_color || "#0f3d99",
                            marginBottom: "4px",
                          }}
                        >
                          {getSectionLabel(item.category)}
                        </div>
                        <h4
                          style={{
                            fontFamily: serifFont,
                            fontSize: "16px",
                            fontWeight: 700,
                            lineHeight: 1.32,
                            color: "#111827",
                            marginBottom: "6px",
                          }}
                        >
                          {titleOf(item)}
                        </h4>
                        <div style={{ fontSize: "12px", color: "#6b7280" }}>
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
