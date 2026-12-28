import { Bot, FileTerminal, Scale } from 'lucide-react';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import type { Rule } from '@/lib/types';
import { Empty } from './bits';
import { Badge } from './ui/badge';

/** The rules of the Constitution, one card each. */
export function RuleList({ id, rules }: { id: string; rules: Rule[] }) {
  const { t, tx } = useI18n();
  if (!rules.length) return <Empty id={`${id}-rules-empty`} icon={Scale} title={t('governance.emptyTitle')} hint={t('governance.emptyHint')} />;
  return (
    <div id={`${id}-rules`} className="space-y-2">
      <p id={`${id}-rules-intro`} className="text-xs text-muted-foreground">{t('governance.intro')}</p>
      {rules.map((r) => {
        const ruleId = domId(id, 'rule', r.id);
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
  );
}
