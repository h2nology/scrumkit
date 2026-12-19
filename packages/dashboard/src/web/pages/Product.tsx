import { FileText, Gauge, Target, Users, type LucideIcon } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { FileView } from '@/components/Artifact';
import { Empty, PageHeader } from '@/components/bits';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/i18n';
import { stripExt } from '@/lib/format';
import { domId } from '@/lib/ids';
import { useFiles } from '@/lib/store';

/** The documents of scrum/product/ in the order they are written in Sprint 0; any other document follows. */
const ORDER = ['goal', 'personas', 'nfr'];
const ICON: Record<string, LucideIcon> = { goal: Target, personas: Users, nfr: Gauge };

/** The Product Goal, the personas and the non-functional requirements (scrum/product/*.md), one tab each: /product/<doc>. */
export function Product() {
  const { t, tx } = useI18n();
  const { doc } = useParams();
  const navigate = useNavigate();
  const files = [...useFiles('scrum/product/', '.md')].sort((a, b) => {
    const rank = (p: string) => (ORDER.indexOf(stripExt(p)) + 1 || ORDER.length + 1);
    return rank(a.path) - rank(b.path) || a.path.localeCompare(b.path);
  });
  const docs = files.map((f) => ({ name: stripExt(f.path), path: f.path }));
  const current = docs.find((d) => d.name === doc) ?? docs[0];

  return (
    <div id="product-page">
      <PageHeader id="product-header" title={t('nav.product')} description={t('product.description')} />
      {current ? (
        <Tabs idPrefix="product" value={current.name} onValueChange={(v) => navigate(`/product/${v}`, { replace: true })}>
          <TabsList>
            {docs.map((d) => {
              const Icon = ICON[d.name] ?? FileText;
              return <TabsTrigger key={d.name} value={d.name}><Icon /> {tx('product.doc', d.name, d.name)}</TabsTrigger>;
            })}
          </TabsList>
          {docs.map((d) => (
            <TabsContent key={d.name} value={d.name}>
              <Card id={domId('product', d.name, 'card')}><CardContent className="pt-4"><FileView id={domId('product', d.name)} path={d.path} /></CardContent></Card>
            </TabsContent>
          ))}
        </Tabs>
      ) : (
        <Empty id="product-empty" icon={Target} title={t('product.emptyTitle')} hint={t('product.emptyHint')} />
      )}
    </div>
  );
}
