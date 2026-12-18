import type { Metadata } from "next";
import { getNewsArticle } from "@/lib/service";
import Link from "next/link";
import { cookies } from "next/headers";
import ReactMarkdown from "react-markdown";
import { PublicHeader } from "@/components/public-sports-hub";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await getNewsArticle(slug);
  if (!article) return { title: "Article not found · SBK Sports" };
  const lang = (await cookies()).get("sbk_language")?.value === "ml" ? "ml" : "en";
  const title = lang === "ml" ? article.title_ml || article.title_en : article.title_en;
  const description =
    (lang === "ml" ? article.excerpt_ml || article.excerpt_en : article.excerpt_en) ||
    title;
  return {
    title: `${title} · SBK Sports`,
    description,
    openGraph: {
      title,
      description,
      type: "article",
      images: article.image_url ? [{ url: article.image_url }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: article.image_url ? [article.image_url] : undefined,
    },
  };
}

export default async function NewsArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await getNewsArticle(slug);
  const lang = (await cookies()).get("sbk_language")?.value === "ml" ? "ml" : "en";

  if (!article) {
    return (
      <div className="slk-public-layout slk-public" style={{ background: "#ffffff", minHeight: "100vh" }}>
        <PublicHeader />
        <main style={{ maxWidth: "780px", margin: "0 auto", textAlign: "center", padding: "100px 20px" }}>
          <h2>{lang === "ml" ? "വാർത്ത കണ്ടെത്താനായില്ല" : "Article not found"}</h2>
          <Link href="/news" className="button primary" style={{ marginTop: "20px", display: "inline-block" }}>
            {lang === "ml" ? "വാർത്തകളിലേക്ക് മടങ്ങുക" : "Back to News"}
          </Link>
        </main>
      </div>
    );
  }

  const title = lang === "ml" ? article.title_ml || article.title_en : article.title_en;
  const content = lang === "ml" ? article.content_ml || article.content_en : article.content_en;
  const caption = lang === "ml" ? article.image_caption_ml || article.image_caption_en : article.image_caption_en;
  const serifFont =
    lang === "ml"
      ? 'var(--font-noto-serif-ml), "Noto Serif Malayalam", Georgia, serif'
      : 'Georgia, "Times New Roman", serif';

  return (
    <div className="slk-public-layout slk-public" style={{ background: "#ffffff", color: "#111827", minHeight: "100vh" }}>
      <PublicHeader />
      <main style={{ maxWidth: "820px", margin: "0 auto", padding: "28px 20px 64px" }}>
        <div style={{ marginBottom: "20px" }}>
          <Link
            href="/news"
            style={{
              color: "#0f3d99",
              fontWeight: 700,
              fontSize: "13px",
              textDecoration: "none",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
            }}
          >
            ← {lang === "ml" ? "എല്ലാ വാർത്തകളും" : "All Sports News"}
          </Link>
        </div>

        <article>
          <div
            style={{
              fontSize: "12px",
              fontWeight: 800,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: "#0f3d99",
              marginBottom: "10px",
            }}
          >
            {article.category}
          </div>

          <h1
            style={{
              fontFamily: serifFont,
              fontSize: "clamp(26px, 4vw, 40px)",
              fontWeight: 700,
              color: "#111827",
              lineHeight: 1.25,
              marginBottom: "14px",
            }}
          >
            {title}
          </h1>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "16px",
              paddingBottom: "18px",
              marginBottom: "22px",
              borderBottom: "1px solid #e5e7eb",
              color: "#6b7280",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            <span>{article.author_credit || article.author_name || "SBK Sports Desk"}</span>
            <span>·</span>
            <span>
              {article.published_at
                ? new Date(article.published_at).toLocaleDateString(
                    lang === "ml" ? "ml-IN" : "en-IN",
                    { day: "numeric", month: "long", year: "numeric" },
                  )
                : ""}
            </span>
          </div>

          {article.image_url && (
            <figure style={{ margin: "0 0 26px" }}>
              <div style={{ width: "100%", aspectRatio: "16 / 9", borderRadius: "4px", overflow: "hidden", background: "#f3f4f6" }}>
                <img src={article.image_url} alt={title} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
              </div>
              {caption && (
                <figcaption style={{ fontSize: "12px", color: "#6b7280", marginTop: "8px" }}>
                  {caption}
                </figcaption>
              )}
            </figure>
          )}

          <div
            className="markdown-body"
            style={{
              fontFamily: lang === "ml" ? serifFont : "inherit",
              fontSize: lang === "ml" ? "17px" : "17px",
              lineHeight: lang === "ml" ? 1.9 : 1.75,
              color: "#1f2937",
            }}
          >
            <ReactMarkdown>{content || ""}</ReactMarkdown>
          </div>

          {Array.isArray(article.tags) && article.tags.length > 0 && (
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "32px", paddingTop: "20px", borderTop: "1px solid #e5e7eb" }}>
              {article.tags.map((tag: string) => (
                <span
                  key={tag}
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    padding: "4px 10px",
                    border: "1px solid #d1d5db",
                    borderRadius: "4px",
                    color: "#374151",
                  }}
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </article>
      </main>
    </div>
  );
}
