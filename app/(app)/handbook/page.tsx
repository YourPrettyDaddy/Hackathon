import { listDocs } from "@/lib/knowledge";
import DocBrowser from "@/components/DocBrowser";

export const metadata = { title: "Журам" };
export const dynamic = "force-dynamic";

export default function DocumentsPage() {
  const docs = listDocs().map(({ slug, title, category, summary, body }) => ({
    slug,
    title,
    category,
    summary,
    // plain text for client-side search
    text: body.replace(/[#*|>`_\-[\]()]/g, " ").toLowerCase(),
  }));
  return (
    <div className="page">
      <div className="page-inner">
        <header className="page-head">
          <h1>Журам, стандарт</h1>
          <p>AI туслахын хариултын эх сурвалж болох журам, стандартууд — infosys.ufe.edu.mn дээрх СЭЗИС-ийн журмууд оруулаад. Эндээс шууд уншиж, шалгаж болно.</p>
        </header>
        <DocBrowser docs={docs} />
      </div>
    </div>
  );
}
