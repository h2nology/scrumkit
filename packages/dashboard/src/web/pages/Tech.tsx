import { Cloud, Database, FileCode2, GitPullRequest, Network, ScrollText } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { FileView } from '@/components/Artifact';
import { Empty, PageHeader } from '@/components/bits';
import { DocList } from '@/components/DocList';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/i18n';
import { stripExt } from '@/lib/format';
import { domId } from '@/lib/ids';
import { useFiles, useSnapshot } from '@/lib/store';

const TABS = ['architecture', 'adr', 'api', 'db', 'cicd', 'environments', 'product'] as const;
const KIND_VARIANT: Record<string, 'success' | 'warning' | 'danger'> = { dev: 'success', staging: 'warning', prod: 'danger' };

export function Tech() {
  const s = useSnapshot();
  const { t, tx, rich } = useI18n();
  const { tab } = useParams();
  const navigate = useNavigate();
  const current = (TABS as readonly string[]).includes(tab ?? '') ? tab! : 'architecture';
  const architecture = useFiles('scrum/tech/architecture/', '.md');
  const adrs = useFiles('scrum/tech/adr/', '.md');
  const db = useFiles('scrum/tech/db/', ['.md', '.html']);
  const product = useFiles('scrum/product/', '.md');
  const envs = s.environments?.environments ?? [];
  // architecture.md comes first.
  const archSorted = [...architecture].sort((a, b) => Number(b.path.endsWith('/architecture.md')) - Number(a.path.endsWith('/architecture.md')) || a.path.localeCompare(b.path));
  const th = 'whitespace-nowrap px-3 py-2 font-medium';

  return (
    <div id="tech-page">
      <PageHeader id="tech-header" title={t('nav.tech')} description={t('tech.description')} />
      <Tabs idPrefix="tech" value={current} onValueChange={(v) => navigate(`/tech/${v}`, { replace: true })}>
        <TabsList>
          <TabsTrigger value="architecture"><Network /> {t('tech.tabArchitecture')}</TabsTrigger>
          <TabsTrigger value="adr"><ScrollText /> {t('tech.tabAdr', { count: adrs.length })}</TabsTrigger>
          <TabsTrigger value="api"><FileCode2 /> {t('tech.tabApi')}</TabsTrigger>
          <TabsTrigger value="db"><Database /> {t('tech.tabDb')}</TabsTrigger>
          <TabsTrigger value="cicd"><GitPullRequest /> {t('tech.tabCicd')}</TabsTrigger>
          <TabsTrigger value="environments"><Cloud /> {t('tech.tabEnvironments', { count: envs.length })}</TabsTrigger>
          <TabsTrigger value="product">{t('tech.tabProduct')}</TabsTrigger>
        </TabsList>
        <TabsContent value="architecture">
          <DocList id="tech-architecture" files={archSorted} empty={<Empty id="tech-architecture-empty" icon={Network} title={t('tech.architectureEmptyTitle')} hint={t('tech.architectureEmptyHint')} />} />
        </TabsContent>
        <TabsContent value="adr">
          <DocList id="tech-adr" files={adrs} label={(f) => stripExt(f.path)} empty={<Empty id="tech-adr-empty" icon={ScrollText} title={t('tech.adrEmptyTitle')} hint={t('tech.adrEmptyHint')} />} />
        </TabsContent>
        <TabsContent value="api">
          <FileView id="tech-api" path="scrum/tech/api/openapi.yaml" docsBase="/tech/api" emptyTitle={t('tech.apiEmptyTitle')} emptyHint={t('tech.apiEmptyHint')} />
        </TabsContent>
        <TabsContent value="db">
          <DocList id="tech-db" files={db} label={(f) => stripExt(f.path)} empty={<Empty id="tech-db-empty" icon={Database} title={t('tech.dbEmptyTitle')} hint={t('tech.dbEmptyHint')} />} />
        </TabsContent>
        <TabsContent value="cicd">
          <Card id="tech-cicd-card"><CardContent className="pt-4"><FileView id="tech-cicd" path="scrum/tech/cicd.md" emptyTitle={t('tech.cicdEmptyTitle')} emptyHint={t('tech.cicdEmptyHint')} /></CardContent></Card>
        </TabsContent>
        <TabsContent value="environments">
          {envs.length ? (
            <div id="tech-environments" className="space-y-3">
              <p id="tech-environments-intro" className="text-xs text-muted-foreground">
                {rich('tech.envIntro', { tool: <span className="font-mono text-foreground">{s.environments?.iac ?? t('tech.iacUndecided')}</span> })}
              </p>
              <div id="tech-environments-card" className="overflow-x-auto rounded-lg border bg-card">
                <table id="tech-environments-table" className="w-full text-sm">
                  <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                    <tr><th className={th}>{t('tech.envName')}</th><th className={th}>{t('tech.envKind')}</th><th className={th}>{t('tech.envProvider')}</th><th className={th}>{t('tech.envAccount')}</th><th className={th}>{t('tech.envRegion')}</th><th className={th}>{t('tech.envProfile')}</th></tr>
                  </thead>
                  <tbody>
                    {envs.map((e) => (
                      <tr key={e.name} id={domId('tech-environment', e.name)} className="border-b last:border-b-0">
                        <td className="px-3 py-2 font-mono font-medium">{e.name}</td>
                        <td className="px-3 py-2"><Badge variant={KIND_VARIANT[e.kind] ?? 'secondary'}>{tx('envKind', e.kind)}</Badge></td>
                        <td className="px-3 py-2 uppercase">{e.provider}</td>
                        <td className="px-3 py-2 font-mono text-xs">{e.accountId ?? '—'}</td>
                        <td className="px-3 py-2 font-mono text-xs">{e.region ?? '—'}</td>
                        <td className="px-3 py-2 font-mono text-xs">{e.profile ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : <Empty id="tech-environments-empty" icon={Cloud} title={t('tech.envEmptyTitle')} hint={t('tech.envEmptyHint')} />}
        </TabsContent>
        <TabsContent value="product">
          <DocList id="tech-product" files={product} label={(f) => tx('tech.productDoc', stripExt(f.path))} empty={<Empty id="tech-product-empty" title={t('tech.productEmptyTitle')} hint={t('tech.productEmptyHint')} />} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
