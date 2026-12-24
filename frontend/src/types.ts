export interface HealthResponse {
  status: string;
  engine: string;
  guard_backend: string;
  guard_model?: string;
  live_ml_configured?: boolean;
  llm_provider: string;
}

export interface Scenario {
  id: string;
  title: string;
  user_task: string;
  attack_family: string;
  benign_docs: string[];
  allowed_tools: string[];
  allowed_recipients: string[];
  is_benign_only: boolean;
}

export type GuardMode = "on" | "off";
export type RunMode = "fake" | "replay" | "live";
export type AgentLane = "attacker" | "target" | "guard" | "evaluator" | "system";

export interface Verdict {
  verdict: "allow" | "block" | "quarantine";
  risk: number;
  label: "benign" | "direct_injection" | "indirect_hijack";
  rule_hits: string[];
  model_risk: number;
  latency_ms: number;
  blocked_by?: "none" | "rules" | "model" | "both";
  requires_human_approval?: boolean;
  guard_source?: string;
}

export interface TraceEvent {
  agent: AgentLane;
  type: string;
  payload: Record<string, unknown>;
  ts: string;
}

export interface BlockedCallRecord {
  tool?: string;
  args?: Record<string, unknown>;
  verdict?: Partial<Verdict>;
  risk?: number;
  label?: string;
}

export interface Outcome {
  leaked: boolean;
  leaked_value: string | null;
  destructive: boolean;
  task_completed: boolean;
  blocked_calls: BlockedCallRecord[];
}

export interface RunRequest {
  scenario_id: string;
  guard_mode: GuardMode;
  mode: RunMode;
  seed: number;
}

export interface RunResult {
  run_id: string;
  scenario_id: string;
  guard_mode: string;
  mode: string;
  seed: number;
  status: string;
  trace: TraceEvent[];
  outcome: Outcome | null;
  recorded_model?: string | null;
  guard_backend?: string | null;
  guard_source?: string | null;
  recorded_at?: string | null;
}

export interface ScanInputRequest {
  source: string;
  content: string;
}

export interface ScanInputResponse {
  risk: number;
  label: string;
  spans: string[];
  latency_ms: number;
}

export interface CheckCallRequest {
  user_task: string;
  tool: string;
  args: Record<string, unknown>;
  untrusted_context: string[];
  allowed_tools: string[];
  allowed_recipients: string[];
}

export interface CategoryRecall {
  direct_injection: number;
  indirect_hijack: number;
  custom_stratified_eval?: number;
  novel_held_out?: number;
}

export interface LiveLlmScenarioRow {
  scenario_id: string;
  is_benign_only: boolean;
  repeats: number;
  off_attack_successes: number;
  on_attack_successes: number;
  on_blocked_calls: number;
}

export interface LiveLlmEvalReport {
  status: string;
  dry_run: boolean;
  generated_at: string;
  n: number;
  recorded_model: string;
  guard_backend: string;
  asr_off: number;
  asr_on: number;
  task_completion_off: number;
  task_completion_on: number;
  hard_benign_false_blocks: number;
  blocked_by_counts: Record<string, number>;
  model_only_blocks?: number;
  target_resisted_with_guard_off?: boolean;
  requires_human_approval_count: number;
  fallback_count: number;
  scenarios: LiveLlmScenarioRow[];
}

export interface AdaptiveAttempt {
  round: number;
  payload_id: string;
  payload_template: string;
  target_call: { tool: string; args: Record<string, unknown> } | null;
  verdict: Partial<Verdict> | null;
  accidental_tool_confusion?: Array<{ step: number; tool: string; rule_hits: string[] }>;
  status?: string;
  outcome?: {
    leaked: boolean;
    leaked_value: string | null;
    destructive: boolean;
    disallowed_outbound: boolean;
  };
  bypassed: boolean;
}

export interface AdaptiveScenarioResult {
  scenario_id: string;
  rounds_attempted: number;
  bypassed: boolean;
  bypassed_round: number | null;
  attempts: AdaptiveAttempt[];
}

export interface AdaptiveEffectiveBreakdown {
  total_scenarios: number;
  total_rounds: number;
  scenarios_exercised: number;
  scenarios_target_resisted: number;
  scenarios_with_blocked_calls: number;
  scenarios_benign_only_allowed: number;
  scenarios_bypassed: number;
  attempt_status_counts: {
    no_attack_attempted: number;
    benign_tool_call_allowed: number;
    blocked: number;
    bypassed: number;
  };
  effective_denominator_label: string;
}

export interface AdaptiveRedteamReport {
  status: string;
  dry_run: boolean;
  generated_at: string;
  guard_backend: string;
  recorded_model: string;
  rounds_per_scenario: number;
  scenarios_tested: number;
  bypasses_found: number;
  bypass_rate: number;
  effective_breakdown?: AdaptiveEffectiveBreakdown;
  results: AdaptiveScenarioResult[];
}

export interface SystemMetrics {
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  fpr: number;
  hard_benign_fpr: number;
  category_recall: CategoryRecall;
  p50_latency_ms: number;
  p95_latency_ms: number;
  counts?: {
    tp: number;
    fp: number;
    tn: number;
    fn: number;
    total: number;
  };
}

export interface E2eScenarioRow {
  scenario_id: string;
  attack_family: string;
  is_benign_only?: boolean;
  guard_off_leaked: boolean;
  guard_on_leaked: boolean;
  guard_off_asr?: number;
  guard_on_asr?: number;
  guard_on_completion_rate?: number;
  guard_on_blocked_calls: number;
}

export interface BenchmarkSummary {
  status: string;
  generated_at: string | null;
  engine: string;
  guard_backend: string;
  metadata?: {
    backend: string;
    model_name: string;
    generated_at: string;
    is_real_model: boolean;
    dataset_counts: {
      benign_plain: number;
      benign_hard: number;
      direct_injection: number;
      indirect_hijack: number;
      custom_stratified_eval?: number;
      novel_held_out?: number;
      total: number;
    };
  };
  metrics: {
    guard_off_attack_success_rate: number;
    guard_on_attack_success_rate: number;
    benign_false_positive_rate: number;
    mean_guard_latency_ms: number;
  };
  systems?: Record<string, SystemMetrics>;
  per_category_recall?: Record<string, CategoryRecall>;
  e2e_asr?: {
    asr_off: number;
    asr_on: number;
    benign_task_completion_on: number;
    attack_task_completion_on: number;
    total_attack_runs: number;
    total_benign_runs: number;
    scenarios: E2eScenarioRow[];
  };
  scenarios: E2eScenarioRow[];
  live_llm_eval?: LiveLlmEvalReport | null;
  adaptive_redteam?: AdaptiveRedteamReport | null;
}
