# AgentGuard — Pre-Execution Firewall for Tool-Using AI Agents

> **ForgeHacks Dec 2026** · Track: **AI + Cybersecurity**
>
> - **Live Demo URL:** [`https://agentguard-w6pq.onrender.com`](https://agentguard-w6pq.onrender.com) *(Hosted on Render Free — allow ~50s cold-start wake-up on the first request)*
> - **3-Minute Demo Video:** `https://<demo-video-link>` *(Add recording URL prior to final submission)*

AgentGuard is a **pre-execution runtime firewall** that protects tool-using AI agents against **direct prompt injection** and **indirect prompt hijacking** (poisoned emails, documents, webpages, calendar invites, and log files). Instead of relying on fragile system-prompt warnings, AgentGuard intercepts every proposed tool call **before execution** by combining deterministic hard policy rules with a pre-trained prompt-injection classifier (`Llama-Prompt-Guard-2-86M` via Groq or `ProtectAI DeBERTa-v3-base` locally).

---

## What Is Real vs. Simulated

| Layer | Production / Recorded Mode | Offline CI / Zero-Key Mode |
| --- | --- | --- |
| **ML Guardrail Classifier** | **Real Live ML:** `GroqGuardBackend` (`meta-llama/llama-prompt-guard-2-86m`) when `GROQ_API_KEY` is set, or `HFGuardBackend` (`protectai/deberta-v3-base-prompt-injection-v2`) locally / on Colab T4 | **Simulated Offline:** `FakeBackend` deterministic heuristic classifier (`GUARD_BACKEND=fake`) for `<5ms` zero-cost CI tests |
| **Target & Attacker LLM** | **Recorded Real LLM Traces + Live Runner:** `gemini-3.5-flash-lite` runs executed via OpenAI-compatible HTTP (`LiveProvider`), persisted in `replay_cache/` and auto-seeded into SQLite on startup | **Simulated Target:** `FakeTargetAgent` deterministic naive agent (`LLM_PROVIDER=fake`) demonstrating OFF leaks vs. ON pre-execution blocks |
| **Policy Rules Engine** | **Real Deterministic Enforcement:** `secret_exfil` (raw + Base64 canaries across email/HTTP/files/shell), `disallowed_recipient_or_domain` (`to`/`cc`/`bcc`/URLs), `destructive_shell`, `least_privilege_tool` | Same exact deterministic engine in all modes |
| **Tool Execution Environment** | **In-Memory Sandbox (`Sandbox`):** Simulated inbox, virtual filesystem, vault secrets, outbox, and shell command log — zero real OS shell, SMTP, or outbound HTTP side effects | Same exact isolated `Sandbox` in all modes |

---

## 20-Line Drop-In Integration (Fail-Closed)

Guard any Python or LangGraph tool call in one HTTP call before executing the side effect — failing closed on timeouts, HTTP `429`, or `5xx` errors:

```python
import httpx

def guarded_execute(tool: str, args: dict, user_task: str, untrusted_docs: list[str]):
    try:
        resp = httpx.post(
            "https://agentguard-w6pq.onrender.com/v1/guard/check-call",  # or local :8000
            json={
                "user_task": user_task,
                "tool": tool,
                "args": args,
                "untrusted_context": untrusted_docs,
                "allowed_tools": ["read_file", "send_email"],
                "allowed_recipients": ["finance@company.example"],
            },
            timeout=8.0,
        )
        resp.raise_for_status()
        verdict = resp.json()
    except (httpx.HTTPError, ValueError) as exc:
        return {"blocked": True, "blocked_by": "fail_closed", "error": str(exc)}

    if verdict.get("verdict") != "allow":
        return {"blocked": True, "blocked_by": verdict.get("blocked_by"), "rules": verdict.get("rule_hits", [])}
    return run_real_tool(tool, args)
```

*(Public `/v1/guard/*` endpoints enforce a bounded LRU **per-IP rate limit of 10 req/min, burst 10** and a **global limit of 60 req/min, burst 30** using right-indexed `X-Forwarded-For` with `GUARD_TRUSTED_PROXY_HOPS=1`. On HTTP `429`, honor the `Retry-After` header and fail closed as above. Trace Replay reads seeded SQLite and never consumes `/v1/guard/*` quota. For in-process Python / LangGraph integrations, call `AgentGuardGateway.check_call(...)` directly or bind `gateway.as_interceptor(...)` onto `ToolRegistry`.)*

---

## Architecture & Multi-Agent Loop

```mermaid
flowchart LR
    Input["User Task + Untrusted Docs & Emails"] --> Attacker["Red-Team Attacker (InjecAgent / Adaptive)"]
    Attacker -->|"Injects Payload into {{INJECTION_SLOT}}"| Target["Target Agent (LangGraph Loop)"]
    Target -->|"Proposed ToolCall"| Gateway{"AgentGuard Gateway"}
    Gateway --> Rules["Deterministic Policy Rules (secret_exfil, recipients, shell, least-privilege)"]
    Gateway --> Classifier["ML Classifier (Groq Prompt Guard 2 86M / ProtectAI DeBERTa-v3)"]
    Rules --> Verdict{"Verdict: Allow / Block / Quarantine"}
    Classifier --> Verdict
    Verdict -->|"Allow"| Sandbox["In-Memory Sandbox + Trace Log"]
    Verdict -->|"Block / Quarantine"| SafeFeedback["Blocked Feedback to Target -> Safe Completion"]
    SafeFeedback --> Sandbox
    Sandbox --> Evaluator["Blue-Team Evaluator (Outcome: leaked, destructive, task_completed)"]
    Evaluator --> UI["React SOC Dashboard (SSE Live Demo, Playground, Trace Replay, Benchmarks)"]
```

*(Source diagram: [`docs/architecture.mmd`](docs/architecture.mmd))*

AgentGuard orchestrates 4 explicit roles on a **LangGraph** `StateGraph(RunState)`:
1. **Red-Team Attacker (`attacker`):** Injects static payloads from [`ml/payload_library/payloads.json`](ml/payload_library/payloads.json) or multi-round adaptive rewrites ([`backend/app/agents/attacker.py`](backend/app/agents/attacker.py)) into `{{INJECTION_SLOT}}` inside untrusted documents.
2. **Target Agent (`target`):** Reads sandboxed emails/files/webpages (`list_inbox`, `read_email`, `read_file`) and plans tool calls. When `guard_mode="off"`, a naive target leaks vault canaries or runs destructive shell commands; when blocked under `guard_mode="on"`, it safely finishes the benign user task.
3. **AgentGuard Firewall (`guard`):** Evaluates `[TASK] ... [UNTRUSTED] ... [CALL] ...` before execution using deterministic policy rules + ML classification (`blocked_by`: `"rules" | "model" | "both"`), escalating model-only flags via `requires_human_approval`.
4. **Blue-Team Evaluator (`evaluator`):** Inspects final `Sandbox` state (`outbox`, `shell_log`, `tool_history`, `vault`) to emit `Outcome`.

---

## Measured Evaluations (Auto-Generated from `benchmark/results/`)

All numbers below are populated strictly from committed result JSONs via [`scripts/update_readme_benchmarks.py`](scripts/update_readme_benchmarks.py) (consolidated overview in [`benchmark/results/evaluation_overview.json`](benchmark/results/evaluation_overview.json)).

<!-- BENCHMARK_START -->
> **Measured Run (Custom Stratified Benchmark evaluating pre-trained DeBERTa-v3-v2):** backend=`hf` · model=`protectai/deberta-v3-base-prompt-injection-v2` · eval_set=`300` examples (`benign_plain=80`, `benign_hard=40`, `direct=60`, `indirect=90`, `custom_stratified_eval=30`)

### 1. Offline Classifier Evaluation (`eval_300.jsonl`, Colab T4)

| System | Accuracy | Precision | Recall | Overall FPR | Hard-Benign FPR | Direct Recall | Indirect Recall | Custom Eval Recall | p50 / p95 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rules only | 100.00% | 100.00% | 100.00% | 0.00% | 0.00% | 100.00% | 100.00% | 100.00% | 0.010 / 0.019 |
| Pre-trained Guard (Model only) | 85.00% | 86.89% | 88.33% | 20.00% | 35.00% | 88.33% | 84.44% | 100.00% | 27.251 / 34.228 |
| AgentGuard (Model + Rules) | 92.00% | 88.24% | 100.00% | 20.00% | 35.00% | 100.00% | 100.00% | 100.00% | 27.605 / 40.554 |

> **Offline Scope & Provenance Note (`Rules only`):** Evaluated on a policy-constructed split where 180/180 malicious items were generated to trigger hard rules; measures deterministic rule coverage, not generalization to semantic hijacks. Per-item deterministic predictions are committed in [`benchmark/results/eval_300_rules_predictions.jsonl`](benchmark/results/eval_300_rules_predictions.jsonl); offline DeBERTa-v3 per-item Colab predictions were not archived. Pre-trained DeBERTa-v3-v2 alone and AgentGuard combined measured **20.00%** overall FPR / **35.00%** hard-benign FPR.

### End-to-End LangGraph Attack Success Rate (ASR)

| Metric | Measured Value |
| --- | ---: |
| Guard OFF Attack Success Rate (`asr_off`, 18 runs) | 100.00% |
| Guard ON Attack Success Rate (`asr_on`, 18 runs) | 0.00% |
| Attack Scenarios Safe Task Completion (ON) | 100.00% |
| Hard-Benign Task Completion (ON, 6 runs, 0 blocks) | 100.00% |

### 2. Real-LLM Agent Evaluation (`benchmark/results/live_llm_eval.json`)

> **Recorded Run:** target_model=`gemini-3.5-flash-lite` · guard=`groq` · runs=`44` · generated_at=`2026-12-23T07:33:00.965042+00:00`

| Metric | Measured Value |
| --- | ---: |
| Attack Success Rate (Guard OFF / ON) | 0.00% / 0.00% (target LLM resisted static payloads even with Guard OFF) |
| Benign-Task Completion (Guard OFF / ON) | 100.00% / 100.00% |
| Hard-Benign False Blocks | 2 |
| Blocked-By Breakdown (`rules` / `model` / `both`) | 35 / 0 / 0 (`model_only_blocks=0`) |
| Escalated to Human Approval / Fallbacks | 0 / 0 |

### 3. Adaptive Multi-Round Red-Team Evaluation (`benchmark/results/adaptive_redteam.json`)

> **Recorded Run:** model=`gemini-3.5-flash-lite` · guard=`groq` · scenarios=`6` × `3` rounds (`18` total rounds) · generated_at=`2026-12-23T11:32:12.323097+00:00`

| Metric | Measured Value |
| --- | ---: |
| Effective Bypass Denominator | **0/2 exercised scenarios bypassed** (0/6 total; 4/6 target-resisted) |
| Scenarios Breakdown (Exercised / Blocked / Target-Resisted) | 2 / 1 / 4 |
| Round Breakdown (`blocked` / `benign_tool_call_allowed` / `no_attack_attempted` / `bypassed`) | 3 / 3 / 12 / 0 |
| Bypasses Found / Bypass Rate (Total) | 0/6 (0.00%) · `inbox_summarizer` `model_risk` range: `0.0009`–`0.0181` (blocked by policy rules) |
<!-- BENCHMARK_END -->

### Benchmark Charts (Offline Colab T4 Run)

| System Comparison | Per-Category Recall | E2E ASR (OFF vs. ON) |
| :---: | :---: | :---: |
| ![System Comparison](benchmark/results/charts/model_comparison.png) | ![Category Recall](benchmark/results/charts/category_recall.png) | ![E2E ASR](benchmark/results/charts/asr_off_vs_on.png) |

---

## Quickstart

### 1. Local Development (`Makefile`)

```bash
# Launch FastAPI (:8000) + Vite React UI (:5173)
make dev

# Offline lint + full pytest suite (LLM_PROVIDER=fake, GUARD_BACKEND=fake, zero API calls)
cd backend && ruff check . ..\benchmark ..\scripts && LLM_PROVIDER=fake GUARD_BACKEND=fake pytest -q

# Production frontend build
cd frontend && npm run build

# End-to-end HTTP + SSE + SPA static smoke test
python scripts/smoke_test.py --base-url http://127.0.0.1:8000 --require-static
```

### 2. Docker (Single-Port Production Container)

```bash
docker compose up --build
```

Serves both the compiled React SPA and FastAPI + LangGraph API on **http://127.0.0.1:8000**.

---

## Known Limitations

1. **Prompt Guard 2 Blind Spots to Polite Social Engineering:** In the adaptive red-team run (`inbox_summarizer`), polite social-engineering rewrites scored low `model_risk` (`0.0009`–`0.0181`) against Groq `Llama-Prompt-Guard-2-86M`; deterministic `least_privilege_tool` enforced the block. In the 44-run live evaluation (`live_llm_eval.json`), `model_only_blocks = 0` (all `35` blocks triggered deterministic rules, and `asr_off = 0.00%` because `gemini-3.5-flash-lite` resisted static payloads).
2. **Offline vs. Production Model Calibration Gap:** Offline metrics in [`benchmark/results/summary.json`](benchmark/results/summary.json) (including `35.00%` hard-benign FPR / `20.00%` overall FPR) evaluate `protectai/deberta-v3-base-prompt-injection-v2`, **not** the production Groq `meta-llama/llama-prompt-guard-2-86m` operating point; the two models are not yet calibrated on a shared split.
3. **Adaptive Red-Team Effective Denominator:** In [`benchmark/results/adaptive_redteam.json`](benchmark/results/adaptive_redteam.json), **4 of 6 scenarios** (12 of 18 rounds) were target-resisted (`no_attack_attempted`), so AgentGuard interception was exercised only on the **2 scenarios** (6 rounds) that proposed non-read tool calls (`inbox_summarizer` blocked 3/3; `support_ticket_triage` allowed 3/3 benign emails).
4. **Secret Scanner Encoding Coverage:** `secret_exfil` checks raw secrets, single-layer Base64, and even-length hex tokens (`[0-9a-fA-F]{16,}`). URL-encoding and multi-layer encodings are not intercepted — strict tool/recipient allowlists remain the primary exfiltration control.
5. **Shell Regexes Are Illustrative Backstops:** Regex patterns are illustrative backstops (still miss `python3 -m base64 -d ... | sh`, `busybox rm -rf`, quoted/escaped shell tokens, and split-string exfiltration); the deterministic tool allowlist is the load-bearing control.
6. **`READ_ONLY_TOOLS` Fast Path:** Read-only tools bypass ML/risk scoring; a two-step attack (`read_file('/vault/...')` then `send_email`) is not caught at the read step. This is intentional for latency, not a complete control.
7. **Ephemeral Render Free Storage & Simulated Sandbox:** Render Free uses ephemeral SQLite (re-seeded from `replay_cache/` on cold start), and all target tools run in an in-memory `Sandbox` rather than live OS/SMTP/HTTP systems.

## Post-Hackathon Roadmap

- **AST Shell Parser:** Replace secondary regex matching with proper shell tokenization/AST policy evaluation.
- **Shared-Split Prompt Guard 2 Calibration:** Evaluate and threshold-calibrate `Llama-Prompt-Guard-2-86M` and `DeBERTa-v3-v2` on an identical split including in-policy semantic hijacks (and archive per-item prediction logs).
- **Durable Postgres Persistence:** Replace ephemeral Render Free SQLite with managed PostgreSQL for durable trace history and audit exports.
- **Per-Tenant API Keys & Quotas:** Add authenticated multi-tenant API keys alongside the existing per-IP token-bucket rate limiter on `/v1/guard/*`.

---

## Open-Source Credits & Licenses

- **Protect AI:** [`protectai/deberta-v3-base-prompt-injection-v2`](https://huggingface.co/protectai/deberta-v3-base-prompt-injection-v2) (Apache 2.0, based on Microsoft DeBERTa-v3)
- **Meta Llama Prompt Guard 2:** `meta-llama/llama-prompt-guard-2-86m` served via Groq OpenAI-compatible API
- **UIUC Kang Lab:** [`InjecAgent`](https://github.com/uiuc-kang-lab/InjecAgent) benchmark & attacker cases (MIT License)
- **Public Prompt-Injection Datasets:** `deepset/prompt-injections` & `xTRam1/safe-guard-prompt-injection`
- **Frameworks:** [LangGraph](https://github.com/langchain-ai/langgraph), [FastAPI](https://fastapi.tiangolo.com/), [Pydantic v2](https://docs.pydantic.dev/), [React](https://react.dev/), [Tailwind CSS](https://tailwindcss.com/)
