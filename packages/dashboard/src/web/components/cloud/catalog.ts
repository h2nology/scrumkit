import type { ComponentType, SVGProps } from 'react';
import { Box, Building2, Globe, Monitor, Server, Smartphone, User, Users, type LucideIcon } from 'lucide-react';

/**
 * The node and group types a ```cloud diagram can use, per cloud provider.
 *
 * Icons are loaded only when a diagram uses them. AWS uses the official AWS Architecture Icons (package aws-icons);
 * Google Cloud and Azure use the official icon sets as packaged by @likec4/icons. Generic things (users, browsers,
 * the internet) use the provider's own general icons where it has them, and lucide icons otherwise.
 *
 * The type keys are documented for the plugin in plugin/skills/architecture/cloud-diagram.md; a test keeps the two in step.
 */

export type Provider = 'aws' | 'gcp' | 'azure';
export const PROVIDERS: readonly Provider[] = ['aws', 'gcp', 'azure'];

type SvgComponent = ComponentType<SVGProps<SVGSVGElement>>;
export type IconRef =
  /** Raw SVG markup. `mono` icons are drawn in one dark colour, which is replaced by the text colour so they show in dark mode. */
  | { kind: 'svg'; load: () => Promise<string>; mono?: boolean }
  | { kind: 'component'; load: () => Promise<SvgComponent> }
  | { kind: 'lucide'; icon: LucideIcon };

export interface NodeKind {
  /** The default label, used when the node has none. */
  label: string;
  icon: IconRef;
}

export interface GroupKind {
  label: string;
  /** Border and title colour. `fg` means the text colour (for the dark greys the providers use). */
  color: string;
  dashed?: boolean;
  /** Tint the inside of the group with its colour. */
  tint?: boolean;
  icon?: IconRef;
}

const svg = (load: () => Promise<{ default: string }>, mono = false): IconRef => ({ kind: 'svg', mono, load: () => load().then((m) => m.default) });
const comp = (load: () => Promise<{ default: SvgComponent }>): IconRef => ({ kind: 'component', load: () => load().then((m) => m.default) });
const lucide = (icon: LucideIcon): IconRef => ({ kind: 'lucide', icon });

// ---------------------------------------------------------------- generic

const GENERIC_NODES: Record<string, NodeKind> = {
  user: { label: 'User', icon: lucide(User) },
  users: { label: 'Users', icon: lucide(Users) },
  client: { label: 'Browser', icon: lucide(Monitor) },
  mobile: { label: 'Mobile app', icon: lucide(Smartphone) },
  internet: { label: 'Internet', icon: lucide(Globe) },
  server: { label: 'Server', icon: lucide(Server) },
  external: { label: 'External system', icon: lucide(Box) },
};

const GENERIC_GROUPS: Record<string, GroupKind> = {
  'on-premises': { label: 'On-premises', color: 'fg', icon: lucide(Building2) },
  generic: { label: '', color: 'fg', dashed: true },
};

// ---------------------------------------------------------------- AWS

const AWS_NODES: Record<string, NodeKind> = {
  // general
  user: { label: 'User', icon: svg(() => import('aws-icons/icons/resource/User.svg?raw'), true) },
  users: { label: 'Users', icon: svg(() => import('aws-icons/icons/resource/Users.svg?raw'), true) },
  client: { label: 'Browser', icon: svg(() => import('aws-icons/icons/resource/Client.svg?raw'), true) },
  mobile: { label: 'Mobile app', icon: svg(() => import('aws-icons/icons/resource/Mobileclient.svg?raw'), true) },
  internet: { label: 'Internet', icon: svg(() => import('aws-icons/icons/resource/Internet.svg?raw'), true) },
  server: { label: 'Server', icon: svg(() => import('aws-icons/icons/resource/Server.svg?raw'), true) },
  external: { label: 'External system', icon: svg(() => import('aws-icons/icons/resource/GenericApplication.svg?raw'), true) },
  // compute & containers
  ec2: { label: 'Amazon EC2', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonEC2.svg?raw')) },
  'auto-scaling': { label: 'EC2 Auto Scaling', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonEC2AutoScaling.svg?raw')) },
  lambda: { label: 'AWS Lambda', icon: svg(() => import('aws-icons/icons/architecture-service/AWSLambda.svg?raw')) },
  ecs: { label: 'Amazon ECS', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonElasticContainerService.svg?raw')) },
  fargate: { label: 'AWS Fargate', icon: svg(() => import('aws-icons/icons/architecture-service/AWSFargate.svg?raw')) },
  eks: { label: 'Amazon EKS', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonElasticKubernetesService.svg?raw')) },
  ecr: { label: 'Amazon ECR', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonElasticContainerRegistry.svg?raw')) },
  'app-runner': { label: 'AWS App Runner', icon: svg(() => import('aws-icons/icons/architecture-service/AWSAppRunner.svg?raw')) },
  'elastic-beanstalk': { label: 'Elastic Beanstalk', icon: svg(() => import('aws-icons/icons/architecture-service/AWSElasticBeanstalk.svg?raw')) },
  batch: { label: 'AWS Batch', icon: svg(() => import('aws-icons/icons/architecture-service/AWSBatch.svg?raw')) },
  lightsail: { label: 'Amazon Lightsail', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonLightsail.svg?raw')) },
  amplify: { label: 'AWS Amplify', icon: svg(() => import('aws-icons/icons/architecture-service/AWSAmplify.svg?raw')) },
  // storage
  s3: { label: 'Amazon S3', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonSimpleStorageService.svg?raw')) },
  's3-bucket': { label: 'S3 bucket', icon: svg(() => import('aws-icons/icons/resource/AmazonSimpleStorageServiceBucket.svg?raw')) },
  glacier: { label: 'S3 Glacier', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonSimpleStorageServiceGlacier.svg?raw')) },
  efs: { label: 'Amazon EFS', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonEFS.svg?raw')) },
  ebs: { label: 'Amazon EBS', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonElasticBlockStore.svg?raw')) },
  fsx: { label: 'Amazon FSx', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonFSx.svg?raw')) },
  backup: { label: 'AWS Backup', icon: svg(() => import('aws-icons/icons/architecture-service/AWSBackup.svg?raw')) },
  // database
  rds: { label: 'Amazon RDS', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonRDS.svg?raw')) },
  aurora: { label: 'Amazon Aurora', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonAurora.svg?raw')) },
  'aurora-instance': { label: 'Aurora instance', icon: svg(() => import('aws-icons/icons/resource/AmazonAuroraInstance.svg?raw')) },
  'rds-instance': { label: 'RDS instance', icon: svg(() => import('aws-icons/icons/resource/AmazonAuroraAmazonRDSInstance.svg?raw')) },
  'rds-proxy': { label: 'RDS Proxy', icon: svg(() => import('aws-icons/icons/resource/AmazonRDSProxyInstance.svg?raw')) },
  dynamodb: { label: 'Amazon DynamoDB', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonDynamoDB.svg?raw')) },
  elasticache: { label: 'Amazon ElastiCache', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonElastiCache.svg?raw')) },
  memorydb: { label: 'Amazon MemoryDB', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonMemoryDB.svg?raw')) },
  documentdb: { label: 'Amazon DocumentDB', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonDocumentDB.svg?raw')) },
  neptune: { label: 'Amazon Neptune', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonNeptune.svg?raw')) },
  redshift: { label: 'Amazon Redshift', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonRedshift.svg?raw')) },
  opensearch: { label: 'Amazon OpenSearch Service', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonOpenSearchService.svg?raw')) },
  // networking & content delivery
  cloudfront: { label: 'Amazon CloudFront', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonCloudFront.svg?raw')) },
  route53: { label: 'Amazon Route 53', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonRoute53.svg?raw')) },
  'api-gateway': { label: 'Amazon API Gateway', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonAPIGateway.svg?raw')) },
  alb: { label: 'Application Load Balancer', icon: svg(() => import('aws-icons/icons/resource/ElasticLoadBalancingApplicationLoadBalancer.svg?raw')) },
  nlb: { label: 'Network Load Balancer', icon: svg(() => import('aws-icons/icons/resource/ElasticLoadBalancingNetworkLoadBalancer.svg?raw')) },
  elb: { label: 'Elastic Load Balancing', icon: svg(() => import('aws-icons/icons/architecture-service/ElasticLoadBalancing.svg?raw')) },
  'internet-gateway': { label: 'Internet gateway', icon: svg(() => import('aws-icons/icons/resource/AmazonVPCInternetGateway.svg?raw')) },
  'nat-gateway': { label: 'NAT gateway', icon: svg(() => import('aws-icons/icons/resource/AmazonVPCNATGateway.svg?raw')) },
  'vpc-endpoint': { label: 'VPC endpoint', icon: svg(() => import('aws-icons/icons/resource/AmazonVPCEndpoints.svg?raw')) },
  privatelink: { label: 'AWS PrivateLink', icon: svg(() => import('aws-icons/icons/architecture-service/AWSPrivateLink.svg?raw')) },
  'vpc-peering': { label: 'VPC peering', icon: svg(() => import('aws-icons/icons/resource/AmazonVPCPeeringConnection.svg?raw')) },
  'transit-gateway': { label: 'AWS Transit Gateway', icon: svg(() => import('aws-icons/icons/architecture-service/AWSTransitGateway.svg?raw')) },
  'vpn-gateway': { label: 'VPN gateway', icon: svg(() => import('aws-icons/icons/resource/AmazonVPCVPNGateway.svg?raw')) },
  'site-to-site-vpn': { label: 'Site-to-Site VPN', icon: svg(() => import('aws-icons/icons/architecture-service/AWSSitetoSiteVPN.svg?raw')) },
  'client-vpn': { label: 'AWS Client VPN', icon: svg(() => import('aws-icons/icons/architecture-service/AWSClientVPN.svg?raw')) },
  'direct-connect': { label: 'AWS Direct Connect', icon: svg(() => import('aws-icons/icons/architecture-service/AWSDirectConnect.svg?raw')) },
  'global-accelerator': { label: 'AWS Global Accelerator', icon: svg(() => import('aws-icons/icons/architecture-service/AWSGlobalAccelerator.svg?raw')) },
  'vpc-lattice': { label: 'Amazon VPC Lattice', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonVPCLattice.svg?raw')) },
  'network-firewall': { label: 'AWS Network Firewall', icon: svg(() => import('aws-icons/icons/architecture-service/AWSNetworkFirewall.svg?raw')) },
  // security, identity & compliance
  waf: { label: 'AWS WAF', icon: svg(() => import('aws-icons/icons/architecture-service/AWSWAF.svg?raw')) },
  shield: { label: 'AWS Shield', icon: svg(() => import('aws-icons/icons/architecture-service/AWSShield.svg?raw')) },
  cognito: { label: 'Amazon Cognito', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonCognito.svg?raw')) },
  iam: { label: 'AWS IAM', icon: svg(() => import('aws-icons/icons/architecture-service/AWSIdentityandAccessManagement.svg?raw')) },
  'iam-identity-center': { label: 'IAM Identity Center', icon: svg(() => import('aws-icons/icons/architecture-service/AWSIAMIdentityCenter.svg?raw')) },
  kms: { label: 'AWS KMS', icon: svg(() => import('aws-icons/icons/architecture-service/AWSKeyManagementService.svg?raw')) },
  'secrets-manager': { label: 'AWS Secrets Manager', icon: svg(() => import('aws-icons/icons/architecture-service/AWSSecretsManager.svg?raw')) },
  acm: { label: 'AWS Certificate Manager', icon: svg(() => import('aws-icons/icons/architecture-service/AWSCertificateManager.svg?raw')) },
  guardduty: { label: 'Amazon GuardDuty', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonGuardDuty.svg?raw')) },
  'security-hub': { label: 'AWS Security Hub', icon: svg(() => import('aws-icons/icons/architecture-service/AWSSecurityHub.svg?raw')) },
  inspector: { label: 'Amazon Inspector', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonInspector.svg?raw')) },
  macie: { label: 'Amazon Macie', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonMacie.svg?raw')) },
  // application integration
  sqs: { label: 'Amazon SQS', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonSimpleQueueService.svg?raw')) },
  sns: { label: 'Amazon SNS', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonSimpleNotificationService.svg?raw')) },
  eventbridge: { label: 'Amazon EventBridge', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonEventBridge.svg?raw')) },
  'step-functions': { label: 'AWS Step Functions', icon: svg(() => import('aws-icons/icons/architecture-service/AWSStepFunctions.svg?raw')) },
  appsync: { label: 'AWS AppSync', icon: svg(() => import('aws-icons/icons/architecture-service/AWSAppSync.svg?raw')) },
  mq: { label: 'Amazon MQ', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonMQ.svg?raw')) },
  ses: { label: 'Amazon SES', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonSimpleEmailService.svg?raw')) },
  // analytics & streaming
  kinesis: { label: 'Amazon Kinesis Data Streams', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonKinesisDataStreams.svg?raw')) },
  firehose: { label: 'Amazon Data Firehose', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonDataFirehose.svg?raw')) },
  msk: { label: 'Amazon MSK', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonManagedStreamingforApacheKafka.svg?raw')) },
  athena: { label: 'Amazon Athena', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonAthena.svg?raw')) },
  glue: { label: 'AWS Glue', icon: svg(() => import('aws-icons/icons/architecture-service/AWSGlue.svg?raw')) },
  emr: { label: 'Amazon EMR', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonEMR.svg?raw')) },
  // AI
  bedrock: { label: 'Amazon Bedrock', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonBedrock.svg?raw')) },
  sagemaker: { label: 'Amazon SageMaker AI', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonSageMakerAI.svg?raw')) },
  // management, monitoring & developer tools
  cloudwatch: { label: 'Amazon CloudWatch', icon: svg(() => import('aws-icons/icons/architecture-service/AmazonCloudWatch.svg?raw')) },
  'cloudwatch-logs': { label: 'CloudWatch Logs', icon: svg(() => import('aws-icons/icons/resource/AmazonCloudWatchLogs.svg?raw')) },
  'cloudwatch-alarm': { label: 'CloudWatch alarm', icon: svg(() => import('aws-icons/icons/resource/AmazonCloudWatchAlarm.svg?raw')) },
  cloudtrail: { label: 'AWS CloudTrail', icon: svg(() => import('aws-icons/icons/architecture-service/AWSCloudTrail.svg?raw')) },
  'x-ray': { label: 'AWS X-Ray', icon: svg(() => import('aws-icons/icons/architecture-service/AWSXRay.svg?raw')) },
  config: { label: 'AWS Config', icon: svg(() => import('aws-icons/icons/architecture-service/AWSConfig.svg?raw')) },
  'systems-manager': { label: 'AWS Systems Manager', icon: svg(() => import('aws-icons/icons/architecture-service/AWSSystemsManager.svg?raw')) },
  'parameter-store': { label: 'Parameter Store', icon: svg(() => import('aws-icons/icons/resource/AWSSystemsManagerParameterStore.svg?raw')) },
  cloudformation: { label: 'AWS CloudFormation', icon: svg(() => import('aws-icons/icons/architecture-service/AWSCloudFormation.svg?raw')) },
  organizations: { label: 'AWS Organizations', icon: svg(() => import('aws-icons/icons/architecture-service/AWSOrganizations.svg?raw')) },
  codepipeline: { label: 'AWS CodePipeline', icon: svg(() => import('aws-icons/icons/architecture-service/AWSCodePipeline.svg?raw')) },
  codebuild: { label: 'AWS CodeBuild', icon: svg(() => import('aws-icons/icons/architecture-service/AWSCodeBuild.svg?raw')) },
  codedeploy: { label: 'AWS CodeDeploy', icon: svg(() => import('aws-icons/icons/architecture-service/AWSCodeDeploy.svg?raw')) },
};

// Colours follow the AWS Architecture Icons deck.
const AWS_GROUPS: Record<string, GroupKind> = {
  cloud: { label: 'AWS Cloud', color: 'fg', icon: svg(() => import('aws-icons/icons/architecture-group/AWSCloudlogo.svg?raw')) },
  account: { label: 'AWS account', color: '#E7157B', icon: svg(() => import('aws-icons/icons/architecture-group/AWSAccount.svg?raw')) },
  region: { label: 'Region', color: '#00A4A6', dashed: true, icon: svg(() => import('aws-icons/icons/architecture-group/Region.svg?raw')) },
  vpc: { label: 'VPC', color: '#8C4FFF', icon: svg(() => import('aws-icons/icons/architecture-group/VirtualprivatecloudVPC.svg?raw')) },
  az: { label: 'Availability Zone', color: '#00A4A6', dashed: true },
  'public-subnet': { label: 'Public subnet', color: '#7AA116', tint: true, icon: svg(() => import('aws-icons/icons/architecture-group/Publicsubnet.svg?raw')) },
  'private-subnet': { label: 'Private subnet', color: '#00A4A6', tint: true, icon: svg(() => import('aws-icons/icons/architecture-group/Privatesubnet.svg?raw')) },
  'security-group': { label: 'Security group', color: '#DD344C' },
  'auto-scaling-group': { label: 'Auto Scaling group', color: '#ED7100', dashed: true, icon: svg(() => import('aws-icons/icons/architecture-group/AutoScalinggroup.svg?raw')) },
  'on-premises': { label: 'Corporate data center', color: 'fg', icon: svg(() => import('aws-icons/icons/architecture-group/Corporatedatacenter.svg?raw')) },
  generic: GENERIC_GROUPS.generic,
};

// ---------------------------------------------------------------- Google Cloud

const GCP_NODES: Record<string, NodeKind> = {
  ...GENERIC_NODES,
  // compute
  'compute-engine': { label: 'Compute Engine', icon: comp(() => import('@likec4/icons/gcp/compute-engine')) },
  gke: { label: 'Google Kubernetes Engine', icon: comp(() => import('@likec4/icons/gcp/google-kubernetes-engine')) },
  'cloud-run': { label: 'Cloud Run', icon: comp(() => import('@likec4/icons/gcp/cloud-run')) },
  'cloud-functions': { label: 'Cloud Run functions', icon: comp(() => import('@likec4/icons/gcp/cloud-functions')) },
  'app-engine': { label: 'App Engine', icon: comp(() => import('@likec4/icons/gcp/app-engine')) },
  batch: { label: 'Batch', icon: comp(() => import('@likec4/icons/gcp/batch')) },
  'artifact-registry': { label: 'Artifact Registry', icon: comp(() => import('@likec4/icons/gcp/artifact-registry')) },
  // storage & databases
  'cloud-storage': { label: 'Cloud Storage', icon: comp(() => import('@likec4/icons/gcp/cloud-storage')) },
  filestore: { label: 'Filestore', icon: comp(() => import('@likec4/icons/gcp/filestore')) },
  'persistent-disk': { label: 'Persistent Disk', icon: comp(() => import('@likec4/icons/gcp/persistent-disk')) },
  'cloud-sql': { label: 'Cloud SQL', icon: comp(() => import('@likec4/icons/gcp/cloud-sql')) },
  spanner: { label: 'Spanner', icon: comp(() => import('@likec4/icons/gcp/cloud-spanner')) },
  firestore: { label: 'Firestore', icon: comp(() => import('@likec4/icons/gcp/firestore')) },
  bigtable: { label: 'Bigtable', icon: comp(() => import('@likec4/icons/gcp/bigtable')) },
  memorystore: { label: 'Memorystore', icon: comp(() => import('@likec4/icons/gcp/memorystore')) },
  bigquery: { label: 'BigQuery', icon: comp(() => import('@likec4/icons/gcp/big-query')) },
  // networking
  vpc: { label: 'VPC network', icon: comp(() => import('@likec4/icons/gcp/virtual-private-cloud')) },
  'load-balancing': { label: 'Cloud Load Balancing', icon: comp(() => import('@likec4/icons/gcp/cloud-load-balancing')) },
  'cloud-cdn': { label: 'Cloud CDN', icon: comp(() => import('@likec4/icons/gcp/cloud-cdn')) },
  'cloud-dns': { label: 'Cloud DNS', icon: comp(() => import('@likec4/icons/gcp/cloud-dns')) },
  'cloud-nat': { label: 'Cloud NAT', icon: comp(() => import('@likec4/icons/gcp/cloud-nat')) },
  'cloud-router': { label: 'Cloud Router', icon: comp(() => import('@likec4/icons/gcp/cloud-router')) },
  'cloud-vpn': { label: 'Cloud VPN', icon: comp(() => import('@likec4/icons/gcp/cloud-vpn')) },
  'cloud-interconnect': { label: 'Cloud Interconnect', icon: comp(() => import('@likec4/icons/gcp/cloud-interconnect')) },
  'private-service-connect': { label: 'Private Service Connect', icon: comp(() => import('@likec4/icons/gcp/private-service-connect')) },
  'firewall-rules': { label: 'Firewall rules', icon: comp(() => import('@likec4/icons/gcp/cloud-firewall-rules')) },
  'cloud-armor': { label: 'Cloud Armor', icon: comp(() => import('@likec4/icons/gcp/cloud-armor')) },
  'api-gateway': { label: 'API Gateway', icon: comp(() => import('@likec4/icons/gcp/cloud-api-gateway')) },
  apigee: { label: 'Apigee', icon: comp(() => import('@likec4/icons/gcp/apigee-api-platform')) },
  // integration & analytics
  pubsub: { label: 'Pub/Sub', icon: comp(() => import('@likec4/icons/gcp/pub-sub')) },
  'cloud-tasks': { label: 'Cloud Tasks', icon: comp(() => import('@likec4/icons/gcp/cloud-tasks')) },
  'cloud-scheduler': { label: 'Cloud Scheduler', icon: comp(() => import('@likec4/icons/gcp/cloud-scheduler')) },
  eventarc: { label: 'Eventarc', icon: comp(() => import('@likec4/icons/gcp/eventarc')) },
  workflows: { label: 'Workflows', icon: comp(() => import('@likec4/icons/gcp/workflows')) },
  dataflow: { label: 'Dataflow', icon: comp(() => import('@likec4/icons/gcp/dataflow')) },
  dataproc: { label: 'Dataproc', icon: comp(() => import('@likec4/icons/gcp/dataproc')) },
  'vertex-ai': { label: 'Vertex AI', icon: comp(() => import('@likec4/icons/gcp/vertex-ai')) },
  // security & operations
  iam: { label: 'IAM', icon: comp(() => import('@likec4/icons/gcp/identity-and-access-management')) },
  'identity-platform': { label: 'Identity Platform', icon: comp(() => import('@likec4/icons/gcp/identity-platform')) },
  iap: { label: 'Identity-Aware Proxy', icon: comp(() => import('@likec4/icons/gcp/identity-aware-proxy')) },
  'secret-manager': { label: 'Secret Manager', icon: comp(() => import('@likec4/icons/gcp/secret-manager')) },
  kms: { label: 'Cloud KMS', icon: comp(() => import('@likec4/icons/gcp/key-management-service')) },
  'cloud-logging': { label: 'Cloud Logging', icon: comp(() => import('@likec4/icons/gcp/cloud-logging')) },
  'cloud-monitoring': { label: 'Cloud Monitoring', icon: comp(() => import('@likec4/icons/gcp/cloud-monitoring')) },
  'cloud-trace': { label: 'Cloud Trace', icon: comp(() => import('@likec4/icons/gcp/trace')) },
  'cloud-build': { label: 'Cloud Build', icon: comp(() => import('@likec4/icons/gcp/cloud-build')) },
  'cloud-deploy': { label: 'Cloud Deploy', icon: comp(() => import('@likec4/icons/gcp/cloud-deploy')) },
};

// Colours follow the Google Cloud architecture diagram conventions (Google brand colours for the zones).
const GCP_GROUPS: Record<string, GroupKind> = {
  cloud: { label: 'Google Cloud', color: '#4285F4', icon: comp(() => import('@likec4/icons/gcp/cloud-generic')) },
  project: { label: 'Project', color: 'fg', dashed: true, icon: comp(() => import('@likec4/icons/gcp/project')) },
  region: { label: 'Region', color: '#4285F4', dashed: true },
  vpc: { label: 'VPC network', color: '#34A853', icon: comp(() => import('@likec4/icons/gcp/virtual-private-cloud')) },
  zone: { label: 'Zone', color: '#F9AB00', dashed: true },
  subnet: { label: 'Subnet', color: '#4285F4', tint: true },
  'on-premises': GENERIC_GROUPS['on-premises'],
  generic: GENERIC_GROUPS.generic,
};

// ---------------------------------------------------------------- Azure

const AZURE_NODES: Record<string, NodeKind> = {
  ...GENERIC_NODES,
  // compute & containers
  vm: { label: 'Virtual machine', icon: comp(() => import('@likec4/icons/azure/virtual-machine')) },
  vmss: { label: 'VM scale set', icon: comp(() => import('@likec4/icons/azure/vm-scale-sets')) },
  'app-service': { label: 'App Service', icon: comp(() => import('@likec4/icons/azure/app-services')) },
  'app-service-plan': { label: 'App Service plan', icon: comp(() => import('@likec4/icons/azure/app-service-plans')) },
  functions: { label: 'Azure Functions', icon: comp(() => import('@likec4/icons/azure/function-apps')) },
  'container-apps': { label: 'Container Apps', icon: comp(() => import('@likec4/icons/azure/worker-container-app')) },
  'container-apps-environment': { label: 'Container Apps environment', icon: comp(() => import('@likec4/icons/azure/container-apps-environments')) },
  aks: { label: 'Azure Kubernetes Service', icon: comp(() => import('@likec4/icons/azure/kubernetes-services')) },
  acr: { label: 'Container Registry', icon: comp(() => import('@likec4/icons/azure/container-registries')) },
  'container-instances': { label: 'Container Instances', icon: comp(() => import('@likec4/icons/azure/container-instances')) },
  'static-web-apps': { label: 'Static Web Apps', icon: comp(() => import('@likec4/icons/azure/static-apps')) },
  // storage & databases
  'storage-account': { label: 'Storage account', icon: comp(() => import('@likec4/icons/azure/storage-accounts')) },
  'blob-storage': { label: 'Blob storage', icon: comp(() => import('@likec4/icons/azure/storage-container')) },
  files: { label: 'Azure Files', icon: comp(() => import('@likec4/icons/azure/storage-azure-files')) },
  'storage-queue': { label: 'Queue storage', icon: comp(() => import('@likec4/icons/azure/storage-queue')) },
  'sql-database': { label: 'Azure SQL Database', icon: comp(() => import('@likec4/icons/azure/sql-database')) },
  'sql-managed-instance': { label: 'SQL Managed Instance', icon: comp(() => import('@likec4/icons/azure/sql-managed-instance')) },
  postgresql: { label: 'Azure Database for PostgreSQL', icon: comp(() => import('@likec4/icons/azure/azure-database-postgre-sql-server')) },
  mysql: { label: 'Azure Database for MySQL', icon: comp(() => import('@likec4/icons/azure/azure-database-my-sql-server')) },
  'cosmos-db': { label: 'Azure Cosmos DB', icon: comp(() => import('@likec4/icons/azure/azure-cosmos-db')) },
  redis: { label: 'Azure Cache for Redis', icon: comp(() => import('@likec4/icons/azure/cache-redis')) },
  // networking
  'front-door': { label: 'Front Door', icon: comp(() => import('@likec4/icons/azure/front-door-and-cdn-profiles')) },
  cdn: { label: 'Azure CDN', icon: comp(() => import('@likec4/icons/azure/cdn-profiles')) },
  'application-gateway': { label: 'Application Gateway', icon: comp(() => import('@likec4/icons/azure/application-gateways')) },
  'load-balancer': { label: 'Load Balancer', icon: comp(() => import('@likec4/icons/azure/load-balancers')) },
  'traffic-manager': { label: 'Traffic Manager', icon: comp(() => import('@likec4/icons/azure/traffic-manager-profiles')) },
  vnet: { label: 'Virtual network', icon: comp(() => import('@likec4/icons/azure/virtual-networks')) },
  'private-endpoint': { label: 'Private endpoint', icon: comp(() => import('@likec4/icons/azure/private-endpoints')) },
  'private-link': { label: 'Private Link', icon: comp(() => import('@likec4/icons/azure/private-link')) },
  'nat-gateway': { label: 'NAT gateway', icon: comp(() => import('@likec4/icons/azure/nat')) },
  'public-ip': { label: 'Public IP address', icon: comp(() => import('@likec4/icons/azure/public-ip-addresses')) },
  firewall: { label: 'Azure Firewall', icon: comp(() => import('@likec4/icons/azure/firewalls')) },
  waf: { label: 'WAF policy', icon: comp(() => import('@likec4/icons/azure/web-application-firewall-policies-waf')) },
  nsg: { label: 'Network security group', icon: comp(() => import('@likec4/icons/azure/network-security-groups')) },
  dns: { label: 'Azure DNS', icon: comp(() => import('@likec4/icons/azure/dns-zones')) },
  'vpn-gateway': { label: 'VPN gateway', icon: comp(() => import('@likec4/icons/azure/virtual-network-gateways')) },
  expressroute: { label: 'ExpressRoute', icon: comp(() => import('@likec4/icons/azure/express-route-circuits')) },
  bastion: { label: 'Azure Bastion', icon: comp(() => import('@likec4/icons/azure/bastions')) },
  // integration
  'api-management': { label: 'API Management', icon: comp(() => import('@likec4/icons/azure/api-management-services')) },
  'service-bus': { label: 'Service Bus', icon: comp(() => import('@likec4/icons/azure/azure-service-bus')) },
  'event-grid': { label: 'Event Grid', icon: comp(() => import('@likec4/icons/azure/event-grid-topics')) },
  'event-hubs': { label: 'Event Hubs', icon: comp(() => import('@likec4/icons/azure/event-hubs')) },
  'logic-apps': { label: 'Logic Apps', icon: comp(() => import('@likec4/icons/azure/logic-apps')) },
  openai: { label: 'Azure OpenAI', icon: comp(() => import('@likec4/icons/azure/azure-open-ai')) },
  // identity, security & operations
  'key-vault': { label: 'Key Vault', icon: comp(() => import('@likec4/icons/azure/key-vaults')) },
  'managed-identity': { label: 'Managed identity', icon: comp(() => import('@likec4/icons/azure/managed-identities')) },
  'entra-external-id': { label: 'Microsoft Entra External ID', icon: comp(() => import('@likec4/icons/azure/external-id')) },
  monitor: { label: 'Azure Monitor', icon: comp(() => import('@likec4/icons/azure/monitor')) },
  'application-insights': { label: 'Application Insights', icon: comp(() => import('@likec4/icons/azure/application-insights')) },
  'log-analytics': { label: 'Log Analytics workspace', icon: comp(() => import('@likec4/icons/azure/log-analytics-workspaces')) },
  devops: { label: 'Azure DevOps', icon: comp(() => import('@likec4/icons/azure/azure-dev-ops')) },
};

// Colours follow the Azure architecture icon set.
const AZURE_GROUPS: Record<string, GroupKind> = {
  cloud: { label: 'Microsoft Azure', color: '#0078D4' },
  subscription: { label: 'Subscription', color: '#E8A900', icon: comp(() => import('@likec4/icons/azure/subscriptions')) },
  'resource-group': { label: 'Resource group', color: 'fg', dashed: true, icon: comp(() => import('@likec4/icons/azure/resource-groups')) },
  region: { label: 'Region', color: '#0078D4', dashed: true },
  vnet: { label: 'Virtual network', color: '#0078D4', icon: comp(() => import('@likec4/icons/azure/virtual-networks')) },
  az: { label: 'Availability zone', color: '#5EA0EF', dashed: true },
  subnet: { label: 'Subnet', color: '#50A0C8', tint: true, icon: comp(() => import('@likec4/icons/azure/subnet')) },
  nsg: { label: 'Network security group', color: '#DD344C', icon: comp(() => import('@likec4/icons/azure/network-security-groups')) },
  'on-premises': GENERIC_GROUPS['on-premises'],
  generic: GENERIC_GROUPS.generic,
};

export const NODE_KINDS: Record<Provider, Record<string, NodeKind>> = { aws: AWS_NODES, gcp: GCP_NODES, azure: AZURE_NODES };
export const GROUP_KINDS: Record<Provider, Record<string, GroupKind>> = { aws: AWS_GROUPS, gcp: GCP_GROUPS, azure: AZURE_GROUPS };

/** Used for a node whose type is not in the catalog. */
export const FALLBACK_NODE: NodeKind = { label: '', icon: lucide(Box) };
