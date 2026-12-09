/**
 * Server-side ATHENA supervisor loop.
 *
 * Live mode: Claude (Anthropic Messages API, streaming, adaptive thinking) runs a
 * manual tool-use loop over the digital-twin tools in ./tools.
 * Demo mode (no ANTHROPIC_API_KEY): a scripted run that calls the same tools in
 * a fixed order so the UI still works offline. The UI labels which mode ran.
 */
import Anthropic from '@anthropic-ai/sdk';
import { TOOLS, findTool, toolSummary, type AgentRole } from './tools';
import { INCIDENT } from './sim';

export type Mode = 'chat' | 'investigate' | 'postmortem' | 'briefing';

export type AthenaEvent =
  | { type: 'meta'; live: boolean; model: string }
  | { type: 'stage'; agent: AgentRole }
  | { type: 'reasoning'; delta: string }
  | { type: 'text'; delta: string }
  | { type: 'tool_call'; id: string; name: string; agent: AgentRole; input: unknown }
  | { type: 'tool_result'; id: string; name: string; summary: string; isError?: boolean }
  | { type: 'done'; usage?: { input: number; output: number } }
  | { type: 'error'; message: string };

export interface ChatTurn { role: 'user' | 'assistant'; content: string }

export const MODEL = process.env.ATHENA_MODEL || 'claude-opus-5-5';
export const isLive = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

const SYSTEM = `You are ATHENA, the supervisor agent of ATHENA-X, an autonomous cloud reliability platform for cluster prod-aws-eks-01.
You coordinate four specialist roles, each exposed to you as tools: Explorer (cluster snapshot, dependencies, metrics), Planner (runbook search), Executor (OPA policy check) and Verifier (digital-twin dry run).
Ground every claim in tool results; never invent metrics, services or runbooks. If data is missing, say so.
You never execute changes on real infrastructure. You can only recommend, policy-check and dry-run them.
Write for an on-call SRE: short paragraphs, concrete numbers with units, service ids in backticks. Use Markdown headings and bullet lists only when they help.`;

const MODE_INSTRUCTIONS: Record<Mode, string> = {
  chat: 'Answer the operator\'s question. Use tools whenever the answer depends on live state. Keep it under 180 words unless asked for more.',
  investigate: `Run a full root-cause investigation of the open incident ${INCIDENT.id}. Work in this order: orient with the snapshot and incident record, trace dependencies and metrics to isolate the root cause, search runbooks, policy-check the best remediation, then dry-run it in the twin. Finish with a report using these headings: "Root cause", "Evidence", "Recommended action", "Policy", "Projected outcome", "Confidence" (a percentage with one line of justification).`,
  postmortem: `Write a blameless postmortem for ${INCIDENT.id}. Pull the incident record, check current metrics, and look up the runbook used. Sections: Summary, Impact, Timeline, Root cause, What went well, What went wrong, Action items (owner team + priority). Under 450 words.`,
  briefing: 'Give a 3-bullet shift briefing on the current state of the cluster: overall health, the biggest risk right now, and the one thing the on-call engineer should do next. Use the snapshot tool. Under 90 words, no headings.',
};

function encode(e: AthenaEvent) {
  return new TextEncoder().encode(JSON.stringify(e) + '\n');
}

export function runAthena(mode: Mode, history: ChatTurn[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    async start(controller) {
      const emit = (e: AthenaEvent) => controller.enqueue(encode(e));
      try {
        if (isLive()) await runLive(mode, history, emit);
        else await runDemo(mode, history, emit);
      } catch (err) {
        emit({ type: 'error', message: describeError(err) });
      } finally {
        controller.close();
      }
    },
  });
}

async function runLive(mode: Mode, history: ChatTurn[], emit: (e: AthenaEvent) => void) {
  const client = new Anthropic();
  emit({ type: 'meta', live: true, model: MODEL });
  emit({ type: 'stage', agent: 'Supervisor' });

  const messages: Anthropic.Beta.BetaMessageParam[] = history.length
    ? history.map((t) => ({ role: t.role, content: t.content }))
    : [{ role: 'user', content: mode === 'investigate' ? `Investigate ${INCIDENT.id} now.` : mode === 'postmortem' ? `Write the postmortem for ${INCIDENT.id}.` : 'Brief me.' }];

  const tools: Anthropic.Beta.BetaTool[] = TOOLS.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.input_schema,
    strict: true,
    eager_input_streaming: true,
  }));

  let usageIn = 0;
  let usageOut = 0;
  const maxTurns = mode === 'chat' || mode === 'briefing' ? 5 : 12;

  for (let turn = 0; turn < maxTurns; turn++) {
    const stream = client.beta.messages.stream({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thinking: { type: 'adaptive', display: 'summarized' },
      output_config: { effort: mode === 'investigate' ? 'medium' : 'low' },
      system: [
        { type: 'text', text: SYSTEM },
        { type: 'text', text: MODE_INSTRUCTIONS[mode], cache_control: { type: 'ephemeral' } },
      ],
      tools,
      messages,
    });

    for await (const event of stream) {
      if (event.type === 'content_block_delta') {
        if (event.delta.type === 'text_delta') emit({ type: 'text', delta: event.delta.text });
        else if (event.delta.type === 'thinking_delta') emit({ type: 'reasoning', delta: event.delta.thinking });
      }
    }
    const message = await stream.finalMessage();
    usageIn += message.usage.input_tokens;
    usageOut += message.usage.output_tokens;

    if (message.stop_reason === 'refusal') {
      emit({ type: 'error', message: 'Claude declined this request.' });
      break;
    }

    if (message.stop_reason === 'max_tokens') {
      emit({ type: 'error', message: 'Response hit the token limit before finishing.' });
      break;
    }
    const toolUses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
    if (message.stop_reason !== 'tool_use' || toolUses.length === 0) break;

    messages.push({ role: 'assistant', content: message.content as Anthropic.Beta.BetaContentBlockParam[] });

    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const use of toolUses) {
      const tool = findTool(use.name);
      const input = (use.input ?? {}) as Record<string, unknown>;
      const missing = tool?.input_schema.required.filter((k) => !(k in input)) ?? [];
      emit({ type: 'stage', agent: tool?.agent ?? 'Supervisor' });
      emit({ type: 'tool_call', id: use.id, name: use.name, agent: tool?.agent ?? 'Supervisor', input });
      if (!tool || missing.length) {
        const msg = !tool ? `Unknown tool ${use.name}` : `INVALID_JSON: missing ${missing.join(', ')}`;
        emit({ type: 'tool_result', id: use.id, name: use.name, summary: msg, isError: true });
        results.push({ type: 'tool_result', tool_use_id: use.id, content: msg, is_error: true });
        continue;
      }
      const result = tool.run(input, Date.now());
      emit({ type: 'tool_result', id: use.id, name: use.name, summary: toolSummary(use.name, result) });
      results.push({ type: 'tool_result', tool_use_id: use.id, content: JSON.stringify(result) });
    }
    messages.push({ role: 'user', content: results });
    emit({ type: 'stage', agent: 'Supervisor' });
  }
  emit({ type: 'done', usage: { input: usageIn, output: usageOut } });
}

// ---------------------------------------------------------------------------
// Demo mode: deterministic, offline. Calls the real tool functions.
// ---------------------------------------------------------------------------
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function typeOut(text: string, emit: (e: AthenaEvent) => void, kind: 'text' | 'reasoning' = 'text') {
  const tokens = text.match(/\S+\s*|\s+/g) ?? [];
  for (let i = 0; i < tokens.length; i += 3) {
    emit({ type: kind, delta: tokens.slice(i, i + 3).join('') });
    await sleep(kind === 'text' ? 28 : 14);
  }
}

async function callTool(name: string, input: Record<string, unknown>, emit: (e: AthenaEvent) => void) {
  const tool = findTool(name)!;
  const id = `demo_${name}_${Math.random().toString(36).slice(2, 8)}`;
  emit({ type: 'stage', agent: tool.agent });
  emit({ type: 'tool_call', id, name, agent: tool.agent, input });
  await sleep(650);
  const result = tool.run(input, Date.now());
  emit({ type: 'tool_result', id, name, summary: toolSummary(name, result) });
  await sleep(250);
  return result as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
}

async function runDemo(mode: Mode, history: ChatTurn[], emit: (e: AthenaEvent) => void) {
  emit({ type: 'meta', live: false, model: 'demo-script' });
  emit({ type: 'stage', agent: 'Supervisor' });

  if (mode === 'investigate' || mode === 'postmortem') {
    await typeOut('Orienting on cluster state and the open incident before narrowing down the root cause.', emit, 'reasoning');
    const snap = await callTool('get_cluster_snapshot', {}, emit);
    const inc = await callTool('get_incident', { incident_id: INCIDENT.id }, emit);
    const deps = await callTool('get_service_dependencies', { service: 'checkout-service' }, emit);
    await typeOut(` checkout-service depends on ${deps.dependsOn.join(', ')}. Checking which dependency degraded first.`, emit, 'reasoning');
    const iops = await callTool('query_metrics', { service: 'database-master-01', metric: 'iops', minutes: 10 }, emit);
    const lat = await callTool('query_metrics', { service: 'checkout-service', metric: 'latencyP99', minutes: 10 }, emit);
    const rb = await callTool('search_runbooks', { query: 'postgres iops latency rds' }, emit);
    const pol = await callTool('check_policy', { action: 'modify_volume_iops', target: 'database-master-01', magnitude: 2, monthly_cost_usd: 390 }, emit);
    const sim = await callTool('simulate_remediation', { action: 'modify_volume_iops', target: 'database-master-01', magnitude: 2 }, emit);
    emit({ type: 'stage', agent: 'Supervisor' });
    const top = rb.matches[0];
    const report =
      mode === 'investigate'
        ? `## Root cause\n\`database-master-01\` hit its gp3 ceiling: IOPS peaked at ${iops.max} against a 3000 limit (now ${iops.last}). ${inc.summary}\n\n## Evidence\n- \`checkout-service\` p99 peaked at ${lat.max} ms in the last 10 min (now ${lat.last} ms, baseline ~84 ms).\n- Cluster health ${snap.healthScore}%, stage **${snap.stage}**, worst service \`${snap.worstService}\`.\n- \`checkout-service\` and \`payment-service\` both depend on \`database-master-01\`; \`redis-cache\` is healthy.\n\n## Recommended action\n${top.id} ${top.title}: raise gp3 IOPS 3000 → 6000 and throttle the reindex batch until queue depth < 8.\n\n## Policy\n**${String(pol.decision).toUpperCase()}**: ${pol.rules[0]}\n\n## Projected outcome\nTwin dry-run verdict \`${sim.verdict}\`, recovery in about ${sim.projectedRecoveryMinutes} min.\n\n## Confidence\n92%. Metrics, dependency path and runbook all point to the same component.`
        : `## Summary\n${inc.summary}\n\n## Impact\n- ~$${inc.revenueLossPerMin}/min revenue at risk, ${inc.affectedSessions.toLocaleString()} sessions affected.\n- Blast radius: ${inc.blastRadius.map((s: string) => `\`${s}\``).join(', ')}.\n\n## Timeline\n${inc.timeline.map((e: { t: string; label: string }) => `- **${e.t}** ${e.label}`).join('\n')}\n\n## Root cause\nThe nightly reindex shared the primary's 3000 IOPS budget with live checkout traffic.\n\n## What went well\n- Root cause isolated in under 2 minutes; policy gate approved a bounded change (${pol.decision}).\n\n## What went wrong\n- No IOPS headroom alert; the batch window overlapped peak traffic.\n\n## Action items\n- **DB Infrastructure (P1):** alert at 80% provisioned IOPS.\n- **Core Transactions (P2):** move reindex to a replica.\n- **Platform Edge (P3):** checkout hedging per RB-087.`;
    await typeOut(report, emit);
  } else if (mode === 'briefing') {
    const snap = await callTool('get_cluster_snapshot', {}, emit);
    const worst = snap.services.find((s: { id: string }) => s.id === snap.worstService);
    await typeOut(
      `- **Health ${snap.healthScore}%**, incident stage *${snap.stage}*, ${snap.totalRps.toLocaleString()} req/s across 7 services.\n- **Biggest risk:** \`${snap.worstService}\` at ${worst.errorRate}% errors, p99 ${worst.latencyP99} ms.\n- **Next:** ${snap.stage === 'nominal' || snap.stage === 'recovered' ? 'review the IOPS headroom forecast on Predictive.' : 'open Agent Intelligence and run the investigation on INC-8821.'}`,
      emit,
    );
  } else {
    const q = (history.filter((h) => h.role === 'user').pop()?.content ?? '').toLowerCase();
    const match = /(\w+[-]\w+(?:-\w+)?)/.exec(q)?.[1];
    const known = ['api-gateway', 'checkout-service', 'payment-service', 'catalog-service', 'database-master-01', 'redis-cache', 'event-bus'];
    const svc = known.find((k) => q.includes(k) || (match && k.startsWith(match))) ?? (q.includes('redis') ? 'redis-cache' : q.includes('postgres') || q.includes('db') || q.includes('database') ? 'database-master-01' : q.includes('checkout') ? 'checkout-service' : q.includes('payment') ? 'payment-service' : null);
    if (svc) {
      const deps = await callTool('get_service_dependencies', { service: svc }, emit);
      const m = await callTool('query_metrics', { service: svc, metric: 'latencyP99', minutes: 5 }, emit);
      await typeOut(
        `\`${svc}\` (${deps.runtime}, owned by ${deps.team}) has p99 latency moving ${m.first} → ${m.last} ms over the last 5 minutes, peak ${m.max} ms. It depends on ${deps.dependsOn.length ? deps.dependsOn.map((d: string) => `\`${d}\``).join(', ') : 'nothing downstream'} and is called by ${deps.upstreamCallers.length ? deps.upstreamCallers.map((d: string) => `\`${d}\``).join(', ') : 'no internal callers'}.\n\nDemo mode: the tool calls are real, the wording is scripted. Set \`ANTHROPIC_API_KEY\` for live Claude reasoning.`,
        emit,
      );
    } else {
      const snap = await callTool('get_cluster_snapshot', {}, emit);
      await typeOut(
        `Cluster health is **${snap.healthScore}%** and the incident cycle is in the *${snap.stage}* stage. The most stressed service is \`${snap.worstService}\`. Ask me about a specific service, or run the investigation from Agent Intelligence.\n\nDemo mode: the tool calls are real, the wording is scripted. Set \`ANTHROPIC_API_KEY\` for live Claude reasoning.`,
        emit,
      );
    }
  }
  emit({ type: 'done' });
}

function describeError(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) return 'Anthropic API key was rejected. Check ANTHROPIC_API_KEY.';
  if (err instanceof Anthropic.RateLimitError) return 'Rate limited by the Anthropic API. Try again in a moment.';
  if (err instanceof Anthropic.APIError) return `Anthropic API error ${err.status ?? ''}: ${err.message}`;
  if (err instanceof Error) return err.message;
  return 'Unknown error';
}
