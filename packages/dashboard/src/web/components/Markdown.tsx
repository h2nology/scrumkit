import { isValidElement, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import { cn } from '@/lib/utils';
import { CloudDiagram } from './cloud/CloudDiagram';
import { Mermaid } from './Mermaid';

function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return '';
}

/** Renders Markdown. HTML in the source is not executed; ```mermaid code blocks are rendered as diagrams, ```cloud blocks as cloud architecture diagrams. */
export function Markdown({ id, source, className }: { id: string; source: string; className?: string }) {
  const { t } = useI18n();
  return (
    <div id={id} className={cn('md', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          pre({ children, node, ...props }) {
            const child = Array.isArray(children) ? children[0] : children;
            if (isValidElement<{ className?: string; children?: ReactNode }>(child) && /language-mermaid/.test(child.props.className ?? '')) {
              // A diagram is identified by the line of the source it starts on.
              return <Mermaid id={domId(id, 'mermaid', node?.position?.start.line)} code={textOf(child.props.children).trim()} />;
            }
            if (isValidElement<{ className?: string; children?: ReactNode }>(child) && /language-cloud(\s|$)/.test(child.props.className ?? '')) {
              return <CloudDiagram id={domId(id, 'cloud', node?.position?.start.line)} code={textOf(child.props.children).trim()} />;
            }
            return <pre {...props}>{children}</pre>;
          },
          a({ children, href, ...props }) {
            const external = /^https?:\/\//.test(href ?? '');
            return (
              <a href={external ? href : undefined} target="_blank" rel="noreferrer noopener" {...props}>
                {children}
              </a>
            );
          },
          img({ alt }) {
            return <span className="text-muted-foreground">{t('artifact.image', { alt: alt ?? '' })}</span>;
          },
        }}
      >
        {source}
      </ReactMarkdown>
    </div>
  );
}
