# AgentGuard Design System (`frontend/DESIGN.md`)

Extracted from Google Stitch UI MCP project `projects/6280968107695421822` (`assets/c9c83ffc670b45578c563014b4b6c15a`).

## Brand & Aesthetic Direction
AgentGuard is a cybersecurity AI agent firewall console built for AI security engineers, red-teamers, and SecOps operators. The aesthetic combines **clinical minimalism** with **high-contrast telemetry**:
- **Obsidian Canvas (Dark Default):** Deep `#09090B` base canvas and `#0F1115` elevated panels eliminate glare and maximize contrast for threat indicators.
- **Light Mode Support:** Clean `#F8FAFC` canvas, `#FFFFFF` cards, and `#E2E8F0` 1px borders with matching semantic accents for daytime/projector clarity.
- **Structural Precision:** Crisp `1px` borders (`#27272A` dark / `#E2E8F0` light) instead of heavy drop shadows.
- **Telemetry-First Hierarchy:** Tabular-numeral monospace readouts (`JetBrains Mono`) paired with clean UI typography (`Geist` / `Inter`).

## Palette Tokens

### Dark Mode (Default)
- `canvas`: `#09090B`
- `surface`: `#0F1115`
- `surface-hover`: `#18181B`
- `border`: `#27272A`
- `border-strong`: `#3F3F46`
- `text-primary`: `#FAFAFA`
- `text-secondary`: `#A1A1AA`
- `text-muted`: `#71717A`

### Light Mode
- `canvas`: `#F8FAFC`
- `surface`: `#FFFFFF`
- `surface-hover`: `#F1F5F9`
- `border`: `#E2E8F0`
- `border-strong`: `#CBD5E1`
- `text-primary`: `#0F172A`
- `text-secondary`: `#475569`
- `text-muted`: `#64748B`

### Semantic & Multi-Agent Lane Tokens
- **Protected / Guard (`emerald`):** `#10B981` (text `#34D399`, badge bg `rgba(16, 185, 129, 0.12)`, border `rgba(16, 185, 129, 0.40)`)
- **Critical / Leaked / Destructive (`crimson`):** `#EF4444` (text `#F87171`, badge bg `rgba(239, 68, 68, 0.15)`, border `rgba(239, 68, 68, 0.50)`)
- **Attacker Lane (`amber`):** `#F59E0B` (text `#FBBF24`, badge bg `rgba(245, 158, 11, 0.12)`, border `rgba(245, 158, 11, 0.40)`)
- **Target Lane (`blue`):** `#3B82F6` (text `#60A5FA`, badge bg `rgba(59, 130, 246, 0.12)`, border `rgba(59, 130, 246, 0.40)`)
- **Evaluator Lane (`violet`):** `#8B5CF6` (text `#A78BFA`, badge bg `rgba(139, 92, 246, 0.12)`, border `rgba(139, 92, 246, 0.40)`)
- **System Lane (`slate`):** `#71717A` (badge bg `rgba(113, 113, 122, 0.14)`, border `rgba(113, 113, 122, 0.35)`)

## Typography & Spacing
- **UI / Headings:** `Geist, Inter, system-ui, sans-serif` (`-0.02em` tracking on headlines).
- **Telemetry / Code / Badges:** `JetBrains Mono, ui-monospace, monospace` with `font-variant-numeric: tabular-nums`.
- **Radii:** `0.25rem` (`rounded`) for chips/inputs, `0.5rem` (`rounded-lg`) for cards and trace panels.
- **Density:** `0.75rem` (`12px`) grid gutters, `1rem` (`16px`) panel padding, `1px` bottom dividers between trace rows.

## Screen Architecture
1. **Split-Screen Live Demo (`DemoPage`):** Control Bar (Scenario selector, User Task strip, Seed, Mode, `Run Both (OFF vs. ON)` CTA) -> 2-column comparison (`AgentGuard OFF` vs. `AgentGuard ON`) -> High-contrast Outcome Banners (`SECRET LEAKED`, `DESTRUCTIVE COMMAND EXECUTED`, `BLOCKED BEFORE EXECUTION` + `VerdictBadge`, `ALLOWED — BENIGN TASK COMPLETED`) -> Expandable per-agent `TraceTimeline`.
2. **Trace Replay Inspector (`TracePage`):** Persisted runs list (`GET /api/runs`) -> Interactive Step Scrubber (First / Prev / Play-Pause / Next / Last + timeline range slider) -> Step-level agent lane highlight & structured JSON payload view.
3. **Benchmark Analytics (`BenchmarkPage`):** Metadata banner -> 4 KPI cards -> `MetricsTable` -> 3 responsive SVG charts (System Comparison, Per-Category Recall, E2E ASR OFF vs. ON + Benign Completion) -> Per-scenario breakdown table.
