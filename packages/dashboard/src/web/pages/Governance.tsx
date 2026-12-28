import { Scale } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { FileView } from '@/components/Artifact';
import { PageHeader } from '@/components/bits';
import { RuleList } from '@/components/RuleList';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/i18n';
import { useSnapshot } from '@/lib/store';

export function Governance() {
  const s = useSnapshot();
  const { t } = useI18n();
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
          <RuleList id="governance" rules={rules} />
        </TabsContent>
        <TabsContent value="dor"><Card id="governance-dor-card"><CardContent className="pt-4"><FileView id="governance-dor" path="scrum/governance/definition-of-ready.md" emptyTitle={t('governance.dorEmpty')} /></CardContent></Card></TabsContent>
        <TabsContent value="dod"><Card id="governance-dod-card"><CardContent className="pt-4"><FileView id="governance-dod" path="scrum/governance/definition-of-done.md" emptyTitle={t('governance.dodEmpty')} /></CardContent></Card></TabsContent>
      </Tabs>
    </div>
  );
}
