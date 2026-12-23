import type {
  BenchmarkSummary,
  CheckCallRequest,
  HealthResponse,
  Outcome,
  RunRequest,
  RunResult,
  ScanInputRequest,
  ScanInputResponse,
  Scenario,
  TraceEvent,
  Verdict,
} from "../types";

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, init);
  if (!resp.ok) {
    let detail = `HTTP ${resp.status}`;
    try {
      const errBody = await resp.json();
      detail = errBody?.error?.message ?? errBody?.detail ?? detail;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(detail);
  }
  return resp.json() as Promise<T>;
}

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/healthz");
}

export function fetchScenarios(): Promise<Scenario[]> {
  return requestJson<Scenario[]>("/api/scenarios");
}

export function createRun(payload: RunRequest): Promise<RunResult> {
  return requestJson<RunResult>("/api/runs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function fetchRuns(limit = 50): Promise<RunResult[]> {
  return requestJson<RunResult[]>(`/api/runs?limit=${encodeURIComponent(limit)}`);
}

export function fetchRunById(runId: string): Promise<RunResult> {
  return requestJson<RunResult>(`/api/runs/${encodeURIComponent(runId)}`);
}

export function fetchBenchmark(): Promise<BenchmarkSummary> {
  return requestJson<BenchmarkSummary>("/api/benchmark?include_evaluations=true");
}

export function scanInput(payload: ScanInputRequest): Promise<ScanInputResponse> {
  return requestJson<ScanInputResponse>("/v1/guard/scan-input", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function checkCall(payload: CheckCallRequest): Promise<Verdict> {
  return requestJson<Verdict>("/v1/guard/check-call", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export interface StreamHandlers {
  onEvent: (event: TraceEvent, seq: number) => void;
  onDone: (payload: { run_id: string; status?: string; outcome?: Outcome | null }) => void;
  onError?: (err: string) => void;
}

export function subscribeToRunEvents(runId: string, handlers: StreamHandlers): () => void {
  const es = new EventSource(`/api/runs/${encodeURIComponent(runId)}/events`);
  let closed = false;
  let seqCounter = 0;

  es.onmessage = (msg: MessageEvent<string>) => {
    if (closed) return;
    try {
      const parsed = JSON.parse(msg.data) as TraceEvent;
      const seq = msg.lastEventId ? Number(msg.lastEventId) : seqCounter;
      seqCounter += 1;
      handlers.onEvent(parsed, Number.isFinite(seq) ? seq : seqCounter);
    } catch {
      // skip malformed chunk
    }
  };

  es.addEventListener("done", (msg: Event) => {
    if (closed) return;
    closed = true;
    es.close();
    try {
      const raw = (msg as MessageEvent<string>).data;
      const doneData = raw ? JSON.parse(raw) : { run_id: runId };
      handlers.onDone(doneData);
    } catch {
      handlers.onDone({ run_id: runId });
    }
  });

  es.onerror = () => {
    if (closed) return;
    closed = true;
    es.close();
    handlers.onError?.("SSE stream interrupted or closed");
  };

  return () => {
    if (!closed) {
      closed = true;
      es.close();
    }
  };
}
