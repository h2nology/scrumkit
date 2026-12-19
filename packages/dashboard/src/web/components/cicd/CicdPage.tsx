import { GitPullRequest } from 'lucide-react';
import { useI18n } from '@/i18n';
import { useFileText, useStore } from '@/lib/store';
import { FileView } from '../Artifact';
import { Empty, ErrorNote, Loading } from '../bits';
import { Card, CardContent } from '../ui/card';
import { CicdView } from './CicdView';

const DESIGN = 'scrum/tech/cicd.yaml';
const NOTES = 'scrum/tech/cicd.md';

/**
 * The CI/CD tab: scrum/tech/cicd.yaml drawn by CicdView, with scrum/tech/cicd.md as its notes.
 * A project designed before the structured format only has cicd.md, which is shown as it is.
 */
export function CicdPage() {
  const { t, errorText } = useI18n();
  const { fileMap } = useStore();
  const hasDesign = fileMap.has(DESIGN);
  const file = useFileText(hasDesign ? DESIGN : null);
  const notes = fileMap.has(NOTES) ? <FileView id="tech-cicd-notes" path={NOTES} /> : undefined;

  if (!hasDesign) {
    if (!notes) return <Empty id="tech-cicd-empty" icon={GitPullRequest} title={t('tech.cicdEmptyTitle')} hint={t('tech.cicdEmptyHint')} />;
    return <Card id="tech-cicd-card"><CardContent className="pt-4">{notes}</CardContent></Card>;
  }
  if (file.error != null) return <ErrorNote id="tech-cicd-error" message={errorText(file.error)} />;
  if (file.text === null) return <Loading id="tech-cicd-loading" />;
  return <CicdView id="tech-cicd" source={file.text} notes={notes} />;
}
