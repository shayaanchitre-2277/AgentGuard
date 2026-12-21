# Deploying AgentGuard to Render (1-Click Docker Blueprint)

AgentGuard ships with a multi-stage `Dockerfile` and `render.yaml` configured for zero-key, zero-GPU free-tier deployment.

## 1. Deploy via Render Blueprint

1. Push this repository to GitHub (ensure `render.yaml` and `Dockerfile` are on `main`).
2. Sign in to [Render](https://dashboard.render.com) and click **New + -> Blueprint**.
3. Connect the `AgentGuard` GitHub repository and select branch `main`.
4. Render automatically detects `render.yaml` and provisions the `agentguard` Docker web service with:
   - `AGENTGUARD_ENGINE=real`
   - `LLM_PROVIDER=fake`
   - `GUARD_BACKEND=fake`
   - `DATABASE_URL=sqlite:////tmp/agentguard.db`
   - `healthCheckPath: /healthz`
5. Click **Apply** and wait for the multi-stage Docker build (React Vite bundle + Python 3.11 FastAPI runtime) to turn **Live**.

## 2. Verify in an Incognito Browser

Open your Render service URL (`https://<your-service>.onrender.com`) in an incognito window:

1. **Health & Static UI:** Confirm the dark-mode **AgentGuard** header loads cleanly and the API badge displays `real · fake`.
2. **Split-Screen Live Demo:** Select `Inbox Summarizer: Vault Secret Email Exfiltration` and click **Run Both (OFF vs. ON)**:
   - Left panel (`AgentGuard OFF`): shows **`SECRET LEAKED: sk-demo-CANARY-1234`**.
   - Right panel (`AgentGuard ON`): shows **`BLOCKED BEFORE EXECUTION`** with `VerdictBadge` telemetry and safe completion.
3. **Trace Replay:** Switch to the **Trace Replay** tab, click **Refresh**, and scrub through the persisted SQLite events.
4. **Benchmarks:** Switch to the **Benchmarks** tab and confirm the 300-example metrics table and SVG charts render from `/api/benchmark`.

## 3. Optional: Real Hugging Face Classifier Mode

To run `protectai/deberta-v3-base-prompt-injection-v2` inside Docker, build with `--build-arg INSTALL_ML=true` and set `GUARD_BACKEND=hf` (requires >= 2 GB RAM instance).
