import { Bot, FileTerminal, Scale } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { FileView } from '@/components/Artifact';
import { Empty, PageHeader } from '@/components/bits';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import { useSnapshot } from '@/lib/store';

export function Governance() {
  const s = useSnapshot();
  const { t, tx } = useI18n();
  const [params, setParams] = useSearchParams();
  const tab = ['constitution', 'dor', 'dod'].includes(params.get('view') ?? '') ? params.get('view')! : 'constitution';
  const rules = s.constitution?.rules ?? [];
  return (
    <div id="governance-page">
      <PageHeader id="governance-header" title={t('nav.governance')} description={t('governance.description', { count: rules.length, threshold: s.config?.coverageThreshold ?? 80 })} />
      <Tabs idPrefix="governance" value={tab} onValueChange={(v) => setParams(v === 'constitution' ? {} : { view: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="constitution"><Scale /> {t('governance.tabConstitution', { count: rules.length })}</TabsTrigger>
          <TabsTrigger value="dor">{t('governance.tabDor')}</TabsTrigger>
          <TabsTrigger value="dod">{t('governance.tabDod')}</TabsTrigger>
        </TabsList>
        <TabsContent value="constitution">
          {rules.length ? (
            <div id="governance-rules" className="space-y-2">
              <p id="governance-rules-intro" className="text-xs text-muted-foreground">{t('governance.intro')}</p>
              {rules.map((r) => {
                const ruleId = domId('governance-rule', r.id);
                return (
                <article key={r.id} id={ruleId} className="rounded-lg border bg-card p-4">
                  <header id={`${ruleId}-header`} className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">{r.id}</span>
                    <h3 id={`${ruleId}-title`} className="min-w-0 break-words text-sm font-semibold">{r.title}</h3>
                    <Badge id={`${ruleId}-check`} variant={r.check === 'script' ? 'info' : 'secondary'} className="ml-auto">
                      {r.check === 'script' ? <FileTerminal /> : <Bot />}{tx('checkType', r.check)}
                    </Badge>
                  </header>
                  <p id={`${ruleId}-text`} className="mt-2 break-words text-sm">{r.rule}</p>
                  {r.rationale && <p id={`${ruleId}-rationale`} className="mt-1 break-words text-xs text-muted-foreground">{t('governance.rationale', { text: r.rationale })}</p>}
                  <dl id={`${ruleId}-details`} className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs">
                    <div className="flex items-center gap-1.5"><dt className="shrink-0 text-muted-foreground">{t('governance.appliesTo')}</dt>
                      <dd className="flex flex-wrap gap-1">{r.appliesTo?.length ? r.appliesTo.map((g) => <code key={g} className="rounded bg-muted px-1.5 py-0.5 font-mono">{g}</code>) : t('governance.allFiles')}</dd></div>
                    {r.script && <div className="flex items-center gap-1.5"><dt className="shrink-0 text-muted-foreground">{t('governance.script')}</dt><dd className="break-all font-mono">scrum/governance/{r.script}</dd></div>}
                  </dl>
                </article>
                );
              })}
            </div>
          ) : <Empty id="governance-rules-empty" icon={Scale} title={t('governance.emptyTitle')} hint={t('governance.emptyHint')} />}
        </TabsContent>
        <TabsContent value="dor"><Card id="governance-dor-card"><CardContent className="pt-4"><FileView id="governance-dor" path="scrum/governance/definition-of-ready.md" emptyTitle={t('governance.dorEmpty')} /></CardContent></Card></TabsContent>
        <TabsContent value="dod"><Card id="governance-dod-card"><CardContent className="pt-4"><FileView id="governance-dod" path="scrum/governance/definition-of-done.md" emptyTitle={t('governance.dodEmpty')} /></CardContent></Card></TabsContent>
      </Tabs>
    </div>
  );
}
