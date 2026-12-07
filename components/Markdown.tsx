import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function Markdown({ children }: { children: string }) {
  return (
    <div className="prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          table: ({ node: _n, ...props }) => (
            <div className="table-wrap">
              <table {...props} />
            </div>
          ),
          a: ({ node: _n, href, ...props }) => {
            const external = href?.startsWith("http");
            const download = href?.startsWith("/api/docs/download");
            return <a href={href} {...(external ? { target: "_blank", rel: "noreferrer" } : {})} {...(download ? { download: "", className: "md-download" } : {})} {...props} />;
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
