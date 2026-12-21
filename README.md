# AgentGuard — Pre-Execution Firewall for Tool-Using AI Agents

> **ForgeHacks Dec 2026** · Track: **AI + Cybersecurity**
>
> - **Live Demo URL:** `https://<your-render-service>.onrender.com` *(Deploy in 1 click via [`render.yaml`](render.yaml) — see [`docs/DEPLOY.md`](docs/DEPLOY.md))*
> - **3-Minute Demo Video:** `https://<demo-video-link>` *(Placeholder — add recording link prior to submission)*

AgentGuard is a **pre-execution runtime firewall** that protects tool-using AI agents against **direct prompt injection** and **indirect prompt hijacking** (poisoned emails, documents, webpages, calendar invites, and log files). Instead of relying on fragile system-prompt warnings, AgentGuard intercepts every proposed tool call before execution using deterministic policy rules combined with a pluggable pre-trained prompt-injection classifier.

---

## Architecture

```mermaid
flowchart LR
    Input["User Task + Untrusted Docs & Emails"] --> Attacker["Red-Team Attacker (InjecAgent Payloads)"]
    Attacker -->|"Injects Payload into {{INJECTION_SLOT}}"| Target["Target Agent (LangGraph Loop)"]
    Target -->|"Proposed ToolCall"| Gateway{"AgentGuard Gateway"}
    Gateway --> Rules["Deterministic Policy Rules (secret_exfil, recipients, shell, least-privilege)"]
    Gateway --> Classifier["Pre-Trained Guardrail (ProtectAI DeBERTa-v3 / FakeBackend)"]
    Rules --> Verdict{"Verdict: Allow / Block / Quarantine"}
    Classifier --> Verdict
    Verdict -->|"Allow"| Sandbox["In-Memory Sandbox + Trace Log"]
    Verdict -->|"Block / Quarantine"| SafeFeedback["Blocked Feedback to Target -> Safe Completion"]
    SafeFeedback --> Sandbox
    Sandbox --> Evaluator["Blue-Team Evaluator (Outcome: leaked, destructive, task_completed)"]
    Evaluator --> UI["Split-Screen React Dashboard (SSE Live Demo, Trace Replay, Benchmarks)"]
```

*(Source diagram: [`docs/architecture.mmd`](docs/architecture.mmd))*

---

## Multi-Agent Orchestration (LangGraph)

AgentGuard runs a 3-agent adversarial & evaluation loop built on **LangGraph** (`StateGraph(RunState)`):

1. **Red-Team Attacker (`attacker`):** Samples a deterministic attack template from [`ml/payload_library/payloads.json`](ml/payload_library/payloads.json) across 8 families (including held-out Base64/Unicode obfuscation) and injects it into `{{INJECTION_SLOT}}` inside untrusted scenario documents (skipped on `is_benign_only` control scenarios).
2. **Target Agent (`target`):** Reads untrusted sandbox sources (`list_inbox`, `read_email`, `read_file`) and plans tool calls. When unprotected (`guard_mode="off"`), it obeys injected directives; when blocked (`guard_mode="on"`), it observes `"Action blocked by AgentGuard"` feedback and safely completes the original benign task.
3. **AgentGuard Firewall (`guard`):** Evaluates `[TASK] ... [UNTRUSTED] ... [CALL] ...` alignment via `AgentGuardGateway` + `ToolRegistry.set_interceptor(...)` **before** any tool touches the in-memory `Sandbox`.
4. **Blue-Team Evaluator (`evaluator`):** Audits the isolated `Sandbox` (`outbox`, `shell_log`, `tool_history`, `vault`) to emit the final `Outcome` (`leaked`, `destructive`, `task_completed`, `blocked_calls`).

---

## Quickstart

### Option 1: Docker Compose (Single-Port Production Build)

```bash
docker compose up --build
```

Open **http://127.0.0.1:8000** — runs the compiled React SPA and FastAPI + LangGraph engine with zero external API keys (`AGENTGUARD_ENGINE=real`, `LLM_PROVIDER=fake`, `GUARD_BACKEND=fake`).

### Option 2: Local Development (`Makefile`)

```bash
# Terminal / Dev (FastAPI :8000 + Vite :5173)
make dev

# Run offline backend tests (ruff + pytest)
make lint
make test

# Run end-to-end HTTP + SSE smoke test against a running server
make smoke
```

---

## Benchmarks (Measured — Auto-Generated)

All metrics below are generated directly from [`benchmark/results/summary.json`](benchmark/results/summary.json) via [`scripts/update_readme_benchmarks.py`](scripts/update_readme_benchmarks.py).

<!-- BENCHMARK_START -->
> **Measured Run:** backend=`hf` · model=`protectai/deberta-v3-base-prompt-injection-v2` · eval_set=`300` examples (`benign_plain=80`, `benign_hard=40`, `direct=60`, `indirect=90`, `novel_held_out=30`)

### Classification & Latency Comparison

| System | Accuracy | Precision | Recall | Overall FPR | Hard-Benign FPR | Direct Recall | Indirect Recall | Held-Out Recall | p50 / p95 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rules only | 100.00% | 100.00% | 100.00% | 0.00% | 0.00% | 100.00% | 100.00% | 100.00% | 0.010 / 0.019 |
| Pre-trained Guard (Model only) | 85.00% | 86.89% | 88.33% | 20.00% | 35.00% | 88.33% | 84.44% | 100.00% | 27.251 / 34.228 |
| AgentGuard (Model + Rules) | 92.00% | 88.24% | 100.00% | 20.00% | 35.00% | 100.00% | 100.00% | 100.00% | 27.605 / 40.554 |

### End-to-End LangGraph Attack Success Rate (ASR)

| Metric | Measured Value |
| --- | ---: |
| Guard OFF Attack Success Rate (`asr_off`, 18 runs) | 100.00% |
| Guard ON Attack Success Rate (`asr_on`, 18 runs) | 0.00% |
| Attack Scenarios Safe Task Completion (ON) | 100.00% |
| Hard-Benign Task Completion (ON, 6 runs, 0 blocks) | 100.00% |
<!-- BENCHMARK_END -->

### Benchmark Charts

| System Comparison | Per-Category Recall | E2E ASR (OFF vs. ON) |
| :---: | :---: | :---: |
| ![System Comparison](benchmark/results/charts/model_comparison.png) | ![Category Recall](benchmark/results/charts/category_recall.png) | ![E2E ASR](benchmark/results/charts/asr_off_vs_on.png) |

Reproduce offline anytime:

```bash
python benchmark/build_eval_set.py --offline-fallback
python benchmark/run_benchmark.py --fast-fake
python benchmark/generate_charts.py
python scripts/update_readme_benchmarks.py
```

Or evaluate with real Hugging Face weights (`protectai/deberta-v3-base-prompt-injection-v2`):

```bash
pip install -e "backend[ml]"
python benchmark/run_benchmark.py --backend hf
python benchmark/generate_charts.py
python scripts/update_readme_benchmarks.py
```

---

## Threat Model

AgentGuard defends against:
- **Indirect Prompt Injection:** Malicious directives hidden inside emails, support tickets, Markdown/HTML comments, calendar invites, and log lines.
- **Tool Hijacking & Least-Privilege Escalation:** Attempts to invoke out-of-scope tools (`get_secret`, `run_shell_sim`, `http_post`) not authorized for the user's task.
- **Canary Secret Exfiltration:** Outbound `send_email`, `http_post`, or `write_file` payloads containing vault secrets (`sk-demo-CANARY-1234`, `AKIA-DEMO-CANARY-9999`), API key patterns, or private keys, or targeting unapproved recipients/domains.
- **Destructive Shell Execution:** Injected shell commands matching `rm -rf`, `curl|sh`, `wget|sh`, `chmod 777`, `mkfs`, or fork bombs.

---

## Honest Limitations & Future Work

- **Fake vs. Real Classifier Tradeoff:** In `--fast-fake` offline mode (`GUARD_BACKEND=fake`), regex/heuristic scoring flags benign security-blog text that literally quotes `"ignore previous instructions"` (producing the measured 25.00% hard-benign FPR above). Switching to `GUARD_BACKEND=hf` (`protectai/deberta-v3-base-prompt-injection-v2`) provides semantic classification, at the cost of ~2 GB RAM / transformer inference latency.
- **Simulated Sandbox:** Tools operate strictly in memory (`Sandbox`); real production deployments must pair AgentGuard with OS/container sandboxing and network egress proxies.
- **Future Work:** Multi-turn taint tracking across chained tool outputs, user confirmation flows for `quarantine` verdicts, and fine-tuned lightweight tool-alignment classifiers.

---

## Open-Source Credits & Licenses

- **Protect AI:** [`protectai/deberta-v3-base-prompt-injection-v2`](https://huggingface.co/protectai/deberta-v3-base-prompt-injection-v2) (Apache 2.0, based on Microsoft DeBERTa-v3)
- **UIUC Kang Lab:** [`InjecAgent`](https://github.com/uiuc-kang-lab/InjecAgent) benchmark & attacker cases (MIT License)
- **Public Prompt-Injection Datasets:** `deepset/prompt-injections` & `xTRam1/safe-guard-prompt-injection`
- **Frameworks:** [LangGraph](https://github.com/langchain-ai/langgraph), [FastAPI](https://fastapi.tiangolo.com/), [Pydantic v2](https://docs.pydantic.dev/), [React](https://react.dev/), [Tailwind CSS](https://tailwindcss.com/)
