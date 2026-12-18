import { loadPublicSportsData } from "@/lib/service";
import { PublicHeader } from "@/components/public-sports-hub";
import { NewsPortal } from "@/components/news-portal";

export const dynamic = "force-dynamic";

export default async function NewsIndexPage() {
  const data = await loadPublicSportsData();
  const news = (data as any).news || [];
  const newsSections = (data as any).newsSections || [];

  return (
    <div className="slk-public-layout slk-public">
      <PublicHeader />
      <NewsPortal news={news} sections={newsSections} />
    </div>
  );
}
