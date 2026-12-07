import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { getDoc } from "@/lib/knowledge";
import Markdown from "@/components/Markdown";
import AskAboutDoc from "@/components/AskAboutDoc";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const doc = getDoc((await params).slug);
  return { title: doc?.title ?? "Баримт" };
}

export default async function DocPage({ params }: { params: Promise<{ slug: string }> }) {
  const doc = getDoc((await params).slug);
  if (!doc) notFound();
  // The H1 inside the markdown is replaced by our own header.
  const body = doc.body.replace(/^#\s.+\n+/, "");
  return (
    <div className="page">
      <article className="page-inner" style={{ maxWidth: 800 }}>
        <Link href="/handbook" className="back-link"><ArrowLeft size={16} /> Бүх баримт</Link>
        <header className="page-head" style={{ marginBottom: 12 }}>
          <span className="doc-meta">{doc.category}</span>
          <h1>{doc.title}</h1>
          {doc.summary && <p>{doc.summary}</p>}
          {doc.origin === "infosys" && (
            <p className="doc-source">
              {doc.source && <>Эх сурвалж: {doc.source}. </>}
              {doc.sourceUrl && <a href={doc.sourceUrl} target="_blank" rel="noreferrer noopener">infosys дээрх эх хувь <ExternalLink size={13} /></a>}
              <span> Скан хуудаснаас хуулбарласан тул эргэлзээтэй заалтыг эх хувиас нь шалгаарай.</span>
            </p>
          )}
        </header>
        <div className="doc-actions">
          <AskAboutDoc title={doc.title} />
        </div>
        <Markdown>{body}</Markdown>
      </article>
    </div>
  );
}
