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

export interface TraceEvent {
  agent: "attacker" | "target" | "guard" | "evaluator" | "system";
  type: string;
  payload: Record<string, unknown>;
  ts: string;
}

export interface Outcome {
  leaked: boolean;
  leaked_value: string | null;
  destructive: boolean;
  task_completed: boolean;
  blocked_calls: Array<Record<string, unknown>>;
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
}

export interface BenchmarkSummary {
  status: string;
  engine: string;
  guard_backend: string;
  metrics: {
    guard_off_attack_success_rate: number;
    guard_on_attack_success_rate: number;
    benign_false_positive_rate: number;
    mean_guard_latency_ms: number;
  };
}
