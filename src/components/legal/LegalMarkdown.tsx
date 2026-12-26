import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '../../lib/cn';

/** An operator's document as formatted text. Raw HTML in it is not rendered. */
export function LegalMarkdown({
  markdown,
  language,
  className,
}: {
  markdown: string;
  language: string;
  className?: string;
}) {
  return (
    <article
      lang={language}
      className={cn(
        'prose prose-slate dark:prose-invert prose-sm sm:prose-base max-w-none break-words',
        'prose-h1:text-2xl prose-h2:text-xl prose-table:text-sm prose-th:px-3 prose-th:py-2 prose-td:px-3 prose-td:py-2',
        className,
      )}
    >
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          table: ({ children }) => (
            <div className="overflow-x-auto">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {markdown}
      </Markdown>
    </article>
  );
}
