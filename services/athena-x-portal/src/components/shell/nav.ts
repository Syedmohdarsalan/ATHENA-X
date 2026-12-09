import { Activity, Network, Cpu, AlertTriangle, TrendingUp, GitBranch } from 'lucide-react';
export const NAV = [
  { label: 'Command Center', route: '/', icon: Activity, hint: 'Live health, KPIs and AI briefing' },
  { label: 'Digital Twin', route: '/twin', icon: Network, hint: 'Live topology and node telemetry' },
  { label: 'Agent Intelligence', route: '/reasoning', icon: Cpu, hint: 'Run the Claude agent swarm' },
  { label: 'Incident Center', route: '/incidents', icon: AlertTriangle, hint: 'Blast radius, timeline, AI postmortem' },
  { label: 'Predictive Intelligence', route: '/predictive', icon: TrendingUp, hint: 'Capacity forecasts and risk' },
  { label: 'Knowledge Graph', route: '/knowledge', icon: GitBranch, hint: 'Dependencies, owners, relations' },
] as const;
