"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Edit2, Upload, Layers } from "lucide-react";
import type { Row } from "@/lib/db";
import { action } from "./provider";

async function compressImageToWebp(file: File): Promise<File> {
  const img = document.createElement("img");
  const url = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Failed to load image"));
      img.src = url;
    });
    const maxW = 1400;
    const scale = img.width > maxW ? maxW / img.width : 1;
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/webp", 0.84),
    );
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", {
      type: "image/webp",
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function AdminNews({ data }: { data: any; lang: "en" | "ml"; t: any }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [editing, setEditing] = useState<Row | null>(null);
  const [editingSection, setEditingSection] = useState<Row | null>(null);
  const [showSections, setShowSections] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const contentEnRef = useRef<HTMLTextAreaElement>(null);
  const contentMlRef = useRef<HTMLTextAreaElement>(null);

  const newsList: Row[] = data.newsList || [];
  const newsSections: Row[] = data.newsSections || [];

  function openEditor(article: Row) {
    setError("");
    setImageUrl(article.image_url || "");
    setEditing(article);
  }

  function insertMarkdown(ref: React.RefObject<HTMLTextAreaElement | null>, snippet: string) {
    const el = ref.current;
    if (!el) return;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const next = el.value.slice(0, start) + snippet + el.value.slice(end);
    el.value = next;
    el.focus();
    el.selectionStart = el.selectionEnd = start + snippet.length;
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setUploading(true);
    try {
      const compressed = await compressImageToWebp(file);
      const fd = new FormData();
      fd.append("file", compressed);
      const res = await fetch("/api/news/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok || !json.url) throw new Error(json.error || "Upload failed");
      setImageUrl(json.url);
    } catch (err: any) {
      setError(err.message || "Image upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setError("");
    const formData = new FormData(e.currentTarget);
    const value = Object.fromEntries(formData.entries()) as Record<string, any>;
    value.published = value.published === "on";
    value.is_breaking = value.is_breaking === "on";
    value.is_featured = value.is_featured === "on";
    value.image_url = imageUrl.trim() || null;
    if (!value.id) delete value.id;

    startTransition(async () => {
      try {
        const res = await action("news", value);
        if (res.error) throw new Error(res.error);
        setEditing(null);
        router.refresh();
      } catch (err: any) {
        setError(err.message);
      }
    });
  }

  async function handleSaveSection(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setError("");
    const formData = new FormData(e.currentTarget);
    const value = Object.fromEntries(formData.entries()) as Record<string, any>;
    value.active = value.active === "on";
    value.sort_order = Number(value.sort_order || 10);
    if (!value.id) delete value.id;

    startTransition(async () => {
      try {
        const res = await action("newsSection", value);
        if (res.error) throw new Error(res.error);
        setEditingSection(null);
        router.refresh();
      } catch (err: any) {
        setError(err.message);
      }
    });
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this news article?")) return;
    startTransition(async () => {
      await action("deleteNews", { id });
      router.refresh();
    });
  }

  async function handleDeleteSection(id: string) {
    if (!confirm("Delete this sport section?")) return;
    startTransition(async () => {
      await action("deleteNewsSection", { id });
      router.refresh();
    });
  }

  if (editing) {
    return (
      <div className="panel">
        <div className="section-heading">
          <h2>{editing.id ? "Edit News Article" : "New Sports Article"}</h2>
          <button type="button" className="button" onClick={() => setEditing(null)}>
            Back
          </button>
        </div>
        <form className="sbk-form" onSubmit={handleSave}>
          {error && <div className="error-message">{error}</div>}
          <input type="hidden" name="id" value={editing.id || ""} />

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "16px" }}>
            <div className="field">
              <label>Slug (URL, e.g. isl-kerala-blasters-win)</label>
              <input type="text" name="slug" defaultValue={editing.slug} required pattern="[a-z0-9-]+" />
            </div>
            <div className="field">
              <label>Sport / Section</label>
              <select name="category" defaultValue={editing.category || newsSections[0]?.slug || "football"}>
                {newsSections.map((sec) => (
                  <option key={sec.id} value={sec.slug}>
                    {sec.name_en} ({sec.name_ml})
                  </option>
                ))}
                {!newsSections.some((s) => s.slug === (editing.category || "football")) && editing.category && (
                  <option value={editing.category}>{editing.category}</option>
                )}
              </select>
            </div>
            <div className="field">
              <label>Tags (comma separated, e.g. ISL, Transfer)</label>
              <input type="text" name="tags" defaultValue={(editing.tags || []).join(", ")} />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
            <div className="field">
              <label>Title (English)</label>
              <input type="text" name="title_en" defaultValue={editing.title_en} required />
            </div>
            <div className="field">
              <label>Title (Malayalam · Noto Serif Malayalam)</label>
              <input type="text" name="title_ml" defaultValue={editing.title_ml} required />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
            <div className="field">
              <label>Excerpt (English)</label>
              <textarea name="excerpt_en" defaultValue={editing.excerpt_en} rows={2} />
            </div>
            <div className="field">
              <label>Excerpt (Malayalam)</label>
              <textarea name="excerpt_ml" defaultValue={editing.excerpt_ml} rows={2} />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
            <div className="field">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                <label style={{ margin: 0 }}>Content (English · Markdown)</label>
                <div style={{ display: "flex", gap: "4px" }}>
                  <button type="button" className="button secondary small" onClick={() => insertMarkdown(contentEnRef, "**bold**")}>B</button>
                  <button type="button" className="button secondary small" onClick={() => insertMarkdown(contentEnRef, "\n## Heading\n")}>H2</button>
                  <button type="button" className="button secondary small" onClick={() => insertMarkdown(contentEnRef, "\n> Quote\n")}>“”</button>
                  <button type="button" className="button secondary small" onClick={() => insertMarkdown(contentEnRef, "\n- Item\n")}>List</button>
                </div>
              </div>
              <textarea ref={contentEnRef} name="content_en" defaultValue={editing.content_en} rows={10} style={{ fontFamily: "monospace" }} />
            </div>
            <div className="field">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                <label style={{ margin: 0 }}>Content (Malayalam · Markdown)</label>
                <div style={{ display: "flex", gap: "4px" }}>
                  <button type="button" className="button secondary small" onClick={() => insertMarkdown(contentMlRef, "**bold**")}>B</button>
                  <button type="button" className="button secondary small" onClick={() => insertMarkdown(contentMlRef, "\n## തലക്കെട്ട്\n")}>H2</button>
                  <button type="button" className="button secondary small" onClick={() => insertMarkdown(contentMlRef, "\n> ഉദ്ധരണി\n")}>“”</button>
                  <button type="button" className="button secondary small" onClick={() => insertMarkdown(contentMlRef, "\n- പോയിന്റ്\n")}>List</button>
                </div>
              </div>
              <textarea ref={contentMlRef} name="content_ml" defaultValue={editing.content_ml} rows={10} style={{ fontFamily: "monospace" }} />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "16px", alignItems: "end" }}>
            <div className="field">
              <label>Cover Image URL (or upload directly →)</label>
              <input
                type="url"
                name="image_url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>
            <div className="field">
              <label className="button secondary" style={{ display: "inline-flex", alignItems: "center", gap: "8px", cursor: "pointer", justifyContent: "center" }}>
                <Upload size={16} />
                <span>{uploading ? "Uploading..." : "Upload Photo (Auto WebP)"}</span>
                <input type="file" accept="image/*" onChange={handleImageUpload} hidden disabled={uploading} />
              </label>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "16px" }}>
            <div className="field">
              <label>Image Caption (English, optional)</label>
              <input type="text" name="image_caption_en" defaultValue={editing.image_caption_en || ""} />
            </div>
            <div className="field">
              <label>Image Caption (Malayalam, optional)</label>
              <input type="text" name="image_caption_ml" defaultValue={editing.image_caption_ml || ""} />
            </div>
            <div className="field">
              <label>Author / Desk Credit (optional)</label>
              <input type="text" name="author_credit" defaultValue={editing.author_credit || ""} placeholder="e.g. SBK Sports Desk" />
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "28px", flexWrap: "wrap", margin: "18px 0" }}>
            <label className="checkbox-label">
              <input type="checkbox" name="published" defaultChecked={editing.published} />
              <b>Publish</b>
            </label>
            <label className="checkbox-label">
              <input type="checkbox" name="is_featured" defaultChecked={editing.is_featured} />
              <b>Featured Lead Story</b>
            </label>
            <label className="checkbox-label">
              <input type="checkbox" name="is_breaking" defaultChecked={editing.is_breaking} />
              <b>Breaking Ticker</b>
            </label>
            <div className="field" style={{ margin: 0, flex: 1, maxWidth: "240px" }}>
              <label style={{ display: "inline-block", marginRight: "8px", fontSize: "13px", fontWeight: "bold" }}>Date:</label>
              <input
                type="date"
                name="published_at"
                defaultValue={editing.published_at ? new Date(editing.published_at).toISOString().split("T")[0] : new Date().toISOString().split("T")[0]}
                style={{ padding: "6px 10px" }}
              />
            </div>
          </div>

          <button type="submit" className="button primary" disabled={isPending || uploading}>
            {isPending ? "Saving..." : "Save Article"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <>
      <div className="section-heading">
        <h2>Sports News Portal CMS</h2>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <button type="button" className="button secondary" onClick={() => setShowSections(!showSections)}>
            <Layers size={16} /> {showSections ? "Hide Sport Sections" : `Manage Sport Sections (${newsSections.length})`}
          </button>
          <button type="button" className="button primary" onClick={() => openEditor({})}>
            <Plus size={16} /> New Article
          </button>
        </div>
      </div>

      {showSections && (
        <div className="panel" style={{ marginBottom: "20px" }}>
          <div className="section-heading">
            <h3>Sport Sections &amp; Custom Categories</h3>
            <button type="button" className="button secondary small" onClick={() => setEditingSection({ active: true, sort_order: newsSections.length + 1, accent_color: "#0f3d99" })}>
              <Plus size={14} /> Add Custom Sport
            </button>
          </div>
          {editingSection && (
            <form className="sbk-form" onSubmit={handleSaveSection} style={{ marginBottom: "18px", padding: "14px", background: "#f8fafc", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
              {error && <div className="error-message">{error}</div>}
              <input type="hidden" name="id" value={editingSection.id || ""} />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 100px 90px", gap: "12px" }}>
                <div className="field">
                  <label>Slug (lowercase)</label>
                  <input type="text" name="slug" defaultValue={editingSection.slug} required pattern="[a-z0-9-]+" placeholder="e.g. chess" />
                </div>
                <div className="field">
                  <label>Name (English)</label>
                  <input type="text" name="name_en" defaultValue={editingSection.name_en} required placeholder="Chess" />
                </div>
                <div className="field">
                  <label>Name (Malayalam)</label>
                  <input type="text" name="name_ml" defaultValue={editingSection.name_ml} required placeholder="ചെസ്സ്" />
                </div>
                <div className="field">
                  <label>Color</label>
                  <input type="color" name="accent_color" defaultValue={editingSection.accent_color || "#0f3d99"} style={{ height: "38px", padding: "2px" }} />
                </div>
                <div className="field">
                  <label>Order</label>
                  <input type="number" name="sort_order" defaultValue={editingSection.sort_order ?? 10} min={0} max={999} />
                </div>
              </div>
              <div style={{ display: "flex", gap: "14px", alignItems: "center", marginTop: "8px" }}>
                <label className="checkbox-label">
                  <input type="checkbox" name="active" defaultChecked={editingSection.active ?? true} />
                  <span>Active</span>
                </label>
                <button type="submit" className="button primary small" disabled={isPending}>Save Section</button>
                <button type="button" className="button secondary small" onClick={() => setEditingSection(null)}>Cancel</button>
              </div>
            </form>
          )}
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>English</th>
                <th>Malayalam</th>
                <th>Slug</th>
                <th>Status</th>
                <th className="action-cell"></th>
              </tr>
            </thead>
            <tbody>
              {newsSections.map((sec) => (
                <tr key={sec.id}>
                  <td>{sec.sort_order}</td>
                  <td><span style={{ display: "inline-block", width: "10px", height: "10px", borderRadius: "2px", background: sec.accent_color, marginRight: "8px" }} /><b>{sec.name_en}</b></td>
                  <td>{sec.name_ml}</td>
                  <td><code>{sec.slug}</code></td>
                  <td>{sec.active ? "Active" : "Hidden"}</td>
                  <td className="action-cell">
                    <button type="button" className="icon-button" onClick={() => setEditingSection(sec)} title="Edit"><Edit2 size={15} /></button>
                    <button type="button" className="icon-button danger" onClick={() => handleDeleteSection(sec.id)} title="Delete"><Trash2 size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="panel table-panel">
        <table>
          <thead>
            <tr>
              <th>Status</th>
              <th>Sport</th>
              <th>Date</th>
              <th>Title</th>
              <th>Views</th>
              <th className="action-cell"></th>
            </tr>
          </thead>
          <tbody>
            {newsList.map((news: Row) => (
              <tr key={news.id}>
                <td>
                  {news.published ? (
                    <span className="badge" style={{ background: "#d4edda", color: "#155724" }}>Published</span>
                  ) : (
                    <span className="badge" style={{ background: "#e2e3e5", color: "#383d41" }}>Draft</span>
                  )}
                  {news.is_featured && <span className="badge" style={{ background: "#fef3c7", color: "#92400e", marginLeft: "4px" }}>Featured</span>}
                  {news.is_breaking && <span className="badge" style={{ background: "#fee2e2", color: "#991b1b", marginLeft: "4px" }}>Breaking</span>}
                </td>
                <td><code>{news.category}</code></td>
                <td>{news.published_at ? new Date(news.published_at).toLocaleDateString() : "—"}</td>
                <td>
                  <b>{news.title_en}</b><br />
                  <small style={{ color: "#666" }}>{news.title_ml}</small>
                </td>
                <td>{news.views_count ?? 0}</td>
                <td className="action-cell">
                  <button type="button" className="icon-button" onClick={() => openEditor(news)} title="Edit">
                    <Edit2 size={16} />
                  </button>
                  <button type="button" className="icon-button danger" onClick={() => handleDelete(news.id)} title="Delete">
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
            {!newsList.length && (
              <tr>
                <td colSpan={6} className="empty">No news articles found.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
