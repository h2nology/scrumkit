import { lazy, type ComponentType, type LazyExoticComponent, type SVGProps } from 'react';

/**
 * The CI/CD services the dashboard knows by id: their product name and icon. Any other service is written by its name
 * (`service: Woodpecker CI`) and shown with a generic icon. Keep the ids in step with plugin/skills/cicd/pipeline-format.md.
 */

type Svg = ComponentType<SVGProps<SVGSVGElement>>;
type Icon = LazyExoticComponent<Svg>;
const icon = (load: () => Promise<{ default: Svg }>): Icon => lazy(load);

export const SERVICES = {
  'github-actions': { name: 'GitHub Actions', icon: icon(() => import('@likec4/icons/tech/github-actions')) },
  'gitlab-ci': { name: 'GitLab CI/CD', icon: icon(() => import('@likec4/icons/tech/gitlab')) },
  circleci: { name: 'CircleCI', icon: icon(() => import('@likec4/icons/tech/circle-ci')) },
  'azure-pipelines': { name: 'Azure Pipelines', icon: icon(() => import('@likec4/icons/tech/azure-devops')) },
  'bitbucket-pipelines': { name: 'Bitbucket Pipelines', icon: icon(() => import('@likec4/icons/tech/bitbucket')) },
  jenkins: { name: 'Jenkins', icon: icon(() => import('@likec4/icons/tech/jenkins')) },
  'aws-codepipeline': { name: 'AWS CodePipeline', icon: icon(() => import('@likec4/icons/aws/code-pipeline')) },
  'aws-codebuild': { name: 'AWS CodeBuild', icon: icon(() => import('@likec4/icons/aws/code-build')) },
  'aws-codedeploy': { name: 'AWS CodeDeploy', icon: icon(() => import('@likec4/icons/aws/code-deploy')) },
  'aws-codecatalyst': { name: 'Amazon CodeCatalyst', icon: icon(() => import('@likec4/icons/aws/code-catalyst')) },
  'google-cloud-build': { name: 'Google Cloud Build', icon: icon(() => import('@likec4/icons/gcp/cloud-build')) },
  'google-cloud-deploy': { name: 'Google Cloud Deploy', icon: icon(() => import('@likec4/icons/gcp/cloud-deploy')) },
  'argo-cd': { name: 'Argo CD', icon: icon(() => import('@likec4/icons/tech/argocd')) },
  flux: { name: 'Flux', icon: icon(() => import('@likec4/icons/tech/flux')) },
  spinnaker: { name: 'Spinnaker', icon: icon(() => import('@likec4/icons/tech/spinnaker')) },
  harness: { name: 'Harness', icon: icon(() => import('@likec4/icons/tech/harness')) },
  'octopus-deploy': { name: 'Octopus Deploy', icon: icon(() => import('@likec4/icons/tech/octopus-deploy')) },
  buildkite: { name: 'Buildkite', icon: icon(() => import('@likec4/icons/tech/buildkite')) },
  teamcity: { name: 'TeamCity', icon: icon(() => import('@likec4/icons/tech/teamcity')) },
  bamboo: { name: 'Bamboo', icon: icon(() => import('@likec4/icons/tech/bamboo')) },
  'travis-ci': { name: 'Travis CI', icon: icon(() => import('@likec4/icons/tech/travis-ci')) },
  drone: { name: 'Drone', icon: icon(() => import('@likec4/icons/tech/drone')) },
  concourse: { name: 'Concourse', icon: icon(() => import('@likec4/icons/tech/concourse')) },
  semaphore: { name: 'Semaphore', icon: icon(() => import('@likec4/icons/tech/semaphoreci')) },
} satisfies Record<string, { name: string; icon: Icon }>;

export type ServiceId = keyof typeof SERVICES;
export const SERVICE_IDS = Object.keys(SERVICES) as ServiceId[];

/** A service as written in the design: a known id, or the product's name. */
export function serviceInfo(service: string): { name: string; icon?: Icon } {
  return service in SERVICES ? SERVICES[service as ServiceId] : { name: service };
}
