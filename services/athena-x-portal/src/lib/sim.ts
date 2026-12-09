/**
 * ATHENA-X simulation engine.
 *
 * The backend services (ingestion gateway, digital twin, graph sync) are not
 * wired to real infrastructure yet, so the portal runs on a deterministic,
 * time-driven scenario. Every value is a pure function of time, which means
 * the browser and the API routes (the LLM tools) always see the same world.
 */

export type Health = 'healthy' | 'degraded' | 'critical';
export type ServiceKind = 'gateway' | 'service' | 'database' | 'cache' | 'queue';

export interface ServiceDef {
  id: string;
  name: string;
  kind: ServiceKind;
  team: string;
  runtime: string;
  instance: string;
  dependsOn: string[];
  baseCpu: number;
  baseLatency: number;
  baseRps: number;
}

export const SERVICES: ServiceDef[] = [
  { id: 'api-gateway', name: 'API Gateway', kind: 'gateway', team: 'Platform Edge', runtime: 'Linkerd / Envoy', instance: 'c6i.large x6', dependsOn: ['checkout-service', 'payment-service', 'catalog-service'], baseCpu: 31, baseLatency: 22, baseRps: 4200 },
  { id: 'checkout-service', name: 'Checkout Service', kind: 'service', team: 'Core Transactions', runtime: 'K8s / Go', instance: 'c6i.large x12', dependsOn: ['database-master-01', 'redis-cache', 'payment-service'], baseCpu: 38, baseLatency: 84, baseRps: 1850 },
  { id: 'payment-service', name: 'Payment Service', kind: 'service', team: 'Billing & Subscriptions', runtime: 'K8s / Java', instance: 'c6i.xlarge x8', dependsOn: ['database-master-01', 'event-bus'], baseCpu: 42, baseLatency: 120, baseRps: 960 },
  { id: 'catalog-service', name: 'Catalog Service', kind: 'service', team: 'Discovery', runtime: 'K8s / Node', instance: 'c6i.large x6', dependsOn: ['redis-cache'], baseCpu: 22, baseLatency: 35, baseRps: 2100 },
  { id: 'database-master-01', name: 'Postgres Primary', kind: 'database', team: 'DB Infrastructure', runtime: 'AWS RDS Postgres 16', instance: 'db.m6i.xlarge · gp3 3000 IOPS', dependsOn: [], baseCpu: 54, baseLatency: 6, baseRps: 5400 },
  { id: 'redis-cache', name: 'Redis Cache', kind: 'cache', team: 'Platform Data', runtime: 'ElastiCache Redis 7', instance: 'cache.r6g.large x3', dependsOn: [], baseCpu: 18, baseLatency: 1, baseRps: 9800 },
  { id: 'event-bus', name: 'Event Bus', kind: 'queue', team: 'Platform Data', runtime: 'MSK Kafka', instance: 'kafka.m5.large x3', dependsOn: [], baseCpu: 26, baseLatency: 4, baseRps: 3100 },
];

export const INCIDENT = {
  id: 'INC-8821',
  severity: 'P1',
  title: 'Postgres primary IOPS saturation',
  rootCause: 'database-master-01',
  openedAt: '21:42:01 UTC',
  summary:
    'Checkout p99 latency climbed past 2s and HTTP 504s crossed 5.2% after a nightly batch reindex pushed database-master-01 to its gp3 limit of 3000 IOPS.',
  blastRadius: ['database-master-01', 'checkout-service', 'payment-service', 'api-gateway'],
  revenueLossPerMin: 184.2,
  affectedSessions: 4812,
  timeline: [
    { t: '21:38:40', label: 'Batch reindex job starts on database-master-01', tone: 'info' },
    { t: '21:41:12', label: 'Disk queue depth > 64, read IOPS pinned at 3000', tone: 'warn' },
    { t: '21:42:01', label: 'Alert: checkout-service 504 rate 5.2% (SLO 0.5%)', tone: 'crit' },
    { t: '21:42:15', label: 'ATHENA supervisor opens investigation session-8821', tone: 'info' },
    { t: '21:44:03', label: 'Root cause isolated: IOPS ceiling on database-master-01', tone: 'warn' },
    { t: '21:46:51', label: 'OPA policy check passed for ModifyVolume (+3000 IOPS)', tone: 'ok' },
    { t: '21:47:26', label: 'Remediation dispatched: gp3 IOPS 3000 → 6000', tone: 'ok' },
  ],
} as const;

export const RUNBOOKS = [
  { id: 'RB-112', title: 'RDS gp3 IOPS exhaustion', tags: ['postgres', 'iops', 'disk', 'latency', 'rds'], steps: ['Confirm DiskQueueDepth > 32 and ReadIOPS at provisioned ceiling', 'Identify heavy queries in pg_stat_activity (reindex, vacuum, batch)', 'ModifyVolume: raise gp3 IOPS (max 2x without change review)', 'Throttle non-critical batch jobs until queue depth < 8'], successRate: 0.94 },
  { id: 'RB-087', title: 'Checkout 5xx surge from upstream latency', tags: ['checkout', '504', 'gateway', 'timeout'], steps: ['Check upstream latency on dependencies', 'Enable gateway request hedging for idempotent reads', 'Apply checkout rate limit to protect DB'], successRate: 0.81 },
  { id: 'RB-140', title: 'Redis memory pressure / evictions', tags: ['redis', 'cache', 'evictions', 'memory'], steps: ['Check evicted_keys rate', 'Raise maxmemory or scale shard count', 'Audit TTLs on hot keys'], successRate: 0.88 },
  { id: 'RB-063', title: 'Kafka consumer lag', tags: ['kafka', 'lag', 'event-bus', 'queue'], steps: ['Check consumer group lag', 'Scale consumers', 'Inspect poison messages'], successRate: 0.79 },
];

export const POLICIES = [
  { id: 'opa.capacity.iops_double', rule: 'IOPS increases up to 2x current provisioned value are auto-approved; above 2x needs a human.', },
  { id: 'opa.prod.no_delete', rule: 'Deleting or recreating production data stores is never auto-approved.' },
  { id: 'opa.cost.ceiling', rule: 'Autonomous actions may add at most $1,500/month of spend.' },
  { id: 'opa.traffic.rate_limit', rule: 'Rate limits on revenue paths may be applied for at most 30 minutes autonomously.' },
];

// ---------- deterministic noise ----------
function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
function smoothNoise(t: number, seed: number) {
  const i = Math.floor(t);
  const f = t - i;
  const a = hash(i + seed * 1000);
  const b = hash(i + 1 + seed * 1000);
  const u = f * f * (3 - 2 * f);
  return a + (b - a) * u; // 0..1
}

/** Incident intensity over a repeating 6 minute cycle: build-up, peak, remediation, recovery. */
export function incidentPhase(nowMs: number) {
  const cycle = 360_000;
  const p = (nowMs % cycle) / cycle;
  let intensity: number;
  let stage: 'nominal' | 'building' | 'critical' | 'remediating' | 'recovered';
  if (p < 0.15) { intensity = 0.05; stage = 'nominal'; }
  else if (p < 0.35) { intensity = 0.05 + ((p - 0.15) / 0.2) * 0.9; stage = 'building'; }
  else if (p < 0.6) { intensity = 0.95; stage = 'critical'; }
  else if (p < 0.8) { intensity = 0.95 - ((p - 0.6) / 0.2) * 0.85; stage = 'remediating'; }
  else { intensity = 0.1; stage = 'recovered'; }
  return { intensity, stage, progress: p };
}

export interface ServiceMetrics {
  id: string;
  cpu: number;
  latencyP99: number;
  rps: number;
  errorRate: number;
  iops?: number;
  health: Health;
}

const IMPACT: Record<string, number> = {
  'database-master-01': 1,
  'checkout-service': 0.85,
  'payment-service': 0.55,
  'api-gateway': 0.35,
};

export function serviceMetrics(id: string, nowMs: number): ServiceMetrics {
  const s = SERVICES.find((x) => x.id === id) ?? SERVICES[0];
  const t = nowMs / 4000;
  const seed = SERVICES.indexOf(s) + 1;
  const n = smoothNoise(t, seed) - 0.5;
  const { intensity } = incidentPhase(nowMs);
  const k = (IMPACT[id] ?? 0) * intensity;
  const cpu = clamp(s.baseCpu + n * 8 + k * 38, 2, 99);
  const latencyP99 = s.baseLatency * (1 + n * 0.15 + k * (s.kind === 'database' ? 14 : 18));
  const rps = s.baseRps * (1 + n * 0.08 - k * 0.25);
  const errorRate = clamp(0.08 + n * 0.05 + k * 6.2, 0, 100);
  const health: Health = k > 0.6 ? 'critical' : k > 0.25 ? 'degraded' : 'healthy';
  const out: ServiceMetrics = { id, cpu: round(cpu, 1), latencyP99: round(latencyP99, 0), rps: round(rps, 0), errorRate: round(errorRate, 2), health };
  if (s.kind === 'database') out.iops = Math.round(1400 + n * 200 + intensity * 1600);
  return out;
}

export function clusterSnapshot(nowMs: number) {
  const services = SERVICES.map((s) => serviceMetrics(s.id, nowMs));
  const phase = incidentPhase(nowMs);
  const worst = services.reduce((a, b) => (b.errorRate > a.errorRate ? b : a));
  const health = round(99.99 - phase.intensity * 0.42 + (smoothNoise(nowMs / 9000, 42) - 0.5) * 0.01, 2);
  return {
    at: new Date(nowMs).toISOString(),
    healthScore: health,
    activeIncidents: phase.stage === 'nominal' || phase.stage === 'recovered' ? 0 : 1,
    stage: phase.stage,
    intensity: round(phase.intensity, 2),
    costEfficiency: round(88.4 + (smoothNoise(nowMs / 20000, 7) - 0.5) * 1.2, 1),
    reliabilityIndex: round(99.992 - phase.intensity * 0.03, 3),
    totalRps: services.reduce((a, b) => a + b.rps, 0),
    worstService: worst.id,
    services,
  };
}

/** Series of `points` samples ending at nowMs, spaced by stepMs. */
export function metricSeries(id: string, metric: keyof Omit<ServiceMetrics, 'id' | 'health'>, nowMs: number, points = 30, stepMs = 10_000) {
  const out: { t: number; label: string; value: number }[] = [];
  for (let i = points - 1; i >= 0; i--) {
    const ts = nowMs - i * stepMs;
    const m = serviceMetrics(id, ts) as unknown as Record<string, number>;
    const d = new Date(ts);
    out.push({ t: ts, label: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`, value: m[metric] ?? 0 });
  }
  return out;
}

export function forecast(nowMs: number) {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const start = 61 + smoothNoise(nowMs / 60000, 3) * 2;
  return days.map((day, i) => {
    const disk = start + i * 4.6 + i * i * 0.35;
    const memory = 72 + i * 3.4 + i * i * 0.2;
    const risk = Math.max(2, Math.round(Math.pow(Math.max(disk - 60, 0) / 36, 3) * 90));
    return { day: i === 6 ? 'Sun (proj)' : day, disk: round(Math.min(disk, 99), 1), memory: round(Math.min(memory, 99), 1), outageRisk: Math.min(risk, 95), projected: i >= 5 };
  });
}

function clamp(v: number, lo: number, hi: number) { return Math.min(hi, Math.max(lo, v)); }
function round(v: number, d: number) { const p = 10 ** d; return Math.round(v * p) / p; }
function pad(n: number) { return n.toString().padStart(2, '0'); }
