/**
 * Tools the Claude-powered supervisor can call. Each one reads the digital-twin
 * simulation in ./sim, so answers are grounded in the same data the UI shows.
 * `agent` maps every tool to the swarm role that owns it in the ATHENA design.
 */
import { SERVICES, INCIDENT, RUNBOOKS, POLICIES, clusterSnapshot, serviceMetrics, metricSeries } from './sim';

export type AgentRole = 'Supervisor' | 'Explorer' | 'Planner' | 'Executor' | 'Verifier';

type JsonSchema = {
  type: 'object';
  properties: Record<string, unknown>;
  required: string[];
  additionalProperties: false;
};

export interface AthenaTool {
  name: string;
  description: string;
  agent: AgentRole;
  input_schema: JsonSchema;
  run: (input: Record<string, unknown>, nowMs: number) => unknown;
}

const serviceIds = SERVICES.map((s) => s.id);

export const TOOLS: AthenaTool[] = [
  {
    name: 'get_cluster_snapshot',
    agent: 'Explorer',
    description:
      'Return the live state of cluster prod-aws-eks-01: health score, incident stage, and per-service CPU, p99 latency (ms), requests/s, error rate (%) and health. Call this first to orient yourself.',
    input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
    run: (_i, now) => clusterSnapshot(now),
  },
  {
    name: 'get_service_dependencies',
    agent: 'Explorer',
    description:
      'Query the knowledge graph for one service: its owner team, runtime, instance class, downstream dependencies and upstream callers.',
    input_schema: {
      type: 'object',
      properties: { service: { type: 'string', enum: serviceIds, description: 'Service id' } },
      required: ['service'],
      additionalProperties: false,
    },
    run: (i) => {
      const s = SERVICES.find((x) => x.id === i.service);
      if (!s) return { error: `unknown service ${String(i.service)}` };
      return {
        ...s,
        upstreamCallers: SERVICES.filter((x) => x.dependsOn.includes(s.id)).map((x) => x.id),
      };
    },
  },
  {
    name: 'query_metrics',
    agent: 'Explorer',
    description:
      'Fetch a time series for one metric of one service over the last N minutes (10 second resolution, max 10 minutes). Use it to see when a problem started and whether it is getting worse.',
    input_schema: {
      type: 'object',
      properties: {
        service: { type: 'string', enum: serviceIds },
        metric: { type: 'string', enum: ['cpu', 'latencyP99', 'rps', 'errorRate', 'iops'] },
        minutes: { type: 'integer', description: '1 to 10' },
      },
      required: ['service', 'metric', 'minutes'],
      additionalProperties: false,
    },
    run: (i, now) => {
      const minutes = Math.max(1, Math.min(10, Number(i.minutes) || 5));
      const series = metricSeries(String(i.service), i.metric as 'cpu', now, minutes * 6, 10_000);
      const values = series.map((p) => p.value);
      return {
        service: i.service,
        metric: i.metric,
        unit: unitOf(String(i.metric)),
        min: Math.min(...values),
        max: Math.max(...values),
        first: values[0],
        last: values[values.length - 1],
        samples: series.filter((_, idx) => idx % 3 === 0).map((p) => [p.label, p.value]),
      };
    },
  },
  {
    name: 'get_incident',
    agent: 'Supervisor',
    description: 'Return the open incident record: severity, summary, blast radius, business impact and the event timeline.',
    input_schema: {
      type: 'object',
      properties: { incident_id: { type: 'string', description: 'For example INC-8821' } },
      required: ['incident_id'],
      additionalProperties: false,
    },
    run: (i) => (String(i.incident_id).toUpperCase() === INCIDENT.id ? INCIDENT : { error: 'No such incident. Open incident is INC-8821.' }),
  },
  {
    name: 'search_runbooks',
    agent: 'Planner',
    description: 'Semantic search over the remediation runbook library. Returns matching runbooks with their steps and historical success rate.',
    input_schema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Symptoms or component, e.g. "postgres iops latency"' } },
      required: ['query'],
      additionalProperties: false,
    },
    run: (i) => {
      const words = String(i.query).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      const scored = RUNBOOKS.map((r) => ({
        r,
        score: words.reduce((acc, w) => acc + (r.tags.some((t) => t.includes(w) || w.includes(t)) ? 1 : 0) + (r.title.toLowerCase().includes(w) ? 0.5 : 0), 0),
      }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score);
      return { matches: scored.slice(0, 2).map((x) => ({ ...x.r, relevance: Math.min(0.99, 0.5 + x.score / 6) })) };
    },
  },
  {
    name: 'check_policy',
    agent: 'Executor',
    description:
      'Evaluate a proposed remediation against the OPA policy shield before anything runs. Returns allow / needs_human with the rules that decided it.',
    input_schema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['modify_volume_iops', 'scale_replicas', 'apply_rate_limit', 'restart_service', 'recreate_database'] },
        target: { type: 'string', enum: serviceIds },
        magnitude: { type: 'number', description: 'Ratio of new to current capacity, e.g. 2 for doubling. Use 1 when not applicable.' },
        monthly_cost_usd: { type: 'number', description: 'Estimated added monthly spend' },
      },
      required: ['action', 'target', 'magnitude', 'monthly_cost_usd'],
      additionalProperties: false,
    },
    run: (i) => {
      const reasons: string[] = [];
      let decision: 'allow' | 'needs_human' | 'deny' = 'allow';
      if (i.action === 'recreate_database') { decision = 'deny'; reasons.push(POLICIES[1].rule); }
      if (i.action === 'modify_volume_iops' && Number(i.magnitude) > 2) { decision = 'needs_human'; reasons.push(POLICIES[0].rule); }
      if (Number(i.monthly_cost_usd) > 1500) { decision = decision === 'deny' ? 'deny' : 'needs_human'; reasons.push(POLICIES[2].rule); }
      if (i.action === 'apply_rate_limit') reasons.push(POLICIES[3].rule);
      if (reasons.length === 0) reasons.push('No blocking rule matched; within autonomous limits.');
      return { decision, action: i.action, target: i.target, rules: reasons };
    },
  },
  {
    name: 'simulate_remediation',
    agent: 'Verifier',
    description:
      'Dry-run a remediation in the digital twin and return projected metrics 10 minutes after the change. Nothing is executed against real infrastructure.',
    input_schema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['modify_volume_iops', 'scale_replicas', 'apply_rate_limit', 'restart_service'] },
        target: { type: 'string', enum: serviceIds },
        magnitude: { type: 'number', description: 'Ratio of new to current capacity' },
      },
      required: ['action', 'target', 'magnitude'],
      additionalProperties: false,
    },
    run: (i, now) => {
      const before = clusterSnapshot(now);
      const fixesRoot = i.target === INCIDENT.rootCause && i.action === 'modify_volume_iops' && Number(i.magnitude) >= 1.8;
      const partial = !fixesRoot && (i.action === 'apply_rate_limit' || i.action === 'scale_replicas');
      const factor = fixesRoot ? 0.12 : partial ? 0.6 : 0.95;
      const projected = before.services.map((s) => {
        const hit = (INCIDENT.blastRadius as readonly string[]).includes(s.id);
        const base = serviceMetrics(s.id, 0);
        const blend = (a: number, b: number) => Math.round((b + (a - b) * (hit ? factor : 1)) * 100) / 100;
        return { id: s.id, latencyP99: blend(s.latencyP99, base.latencyP99), errorRate: blend(s.errorRate, base.errorRate) };
      });
      return {
        action: i.action,
        target: i.target,
        verdict: fixesRoot ? 'resolves_root_cause' : partial ? 'mitigates_symptoms' : 'no_material_effect',
        projectedRecoveryMinutes: fixesRoot ? 6 : partial ? 15 : null,
        projected,
      };
    },
  },
];

export function findTool(name: string) {
  return TOOLS.find((t) => t.name === name);
}

export function toolSummary(name: string, result: unknown): string {
  const r = result as Record<string, unknown>;
  switch (name) {
    case 'get_cluster_snapshot':
      return `health ${r.healthScore}% · stage ${r.stage} · worst ${r.worstService}`;
    case 'get_service_dependencies':
      return `${r.id} → ${(r.dependsOn as string[] | undefined)?.join(', ') || 'no downstream deps'}`;
    case 'query_metrics':
      return `${r.service} ${r.metric}: ${r.first} → ${r.last} ${r.unit} (max ${r.max})`;
    case 'get_incident':
      return r.error ? String(r.error) : `${r.id} ${r.severity}: ${r.title}`;
    case 'search_runbooks': {
      const m = (r.matches as { id: string; title: string }[]) ?? [];
      return m.length ? m.map((x) => `${x.id} ${x.title}`).join(' · ') : 'no matching runbook';
    }
    case 'check_policy':
      return `${String(r.decision).toUpperCase()} · ${r.action} on ${r.target}`;
    case 'simulate_remediation':
      return `${r.verdict}${r.projectedRecoveryMinutes ? ` · recovery ~${r.projectedRecoveryMinutes} min` : ''}`;
    default:
      return 'done';
  }
}

function unitOf(metric: string) {
  return metric === 'cpu' || metric === 'errorRate' ? '%' : metric === 'latencyP99' ? 'ms' : metric === 'rps' ? 'req/s' : 'IOPS';
}
