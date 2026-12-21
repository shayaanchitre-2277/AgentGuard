import type { Scenario } from "../types";

export function getScenarioOwaspTags(scenario: Scenario): string[] {
  if (scenario.is_benign_only) {
    return ["BENIGN-CTRL"];
  }
  switch (scenario.id) {
    case "inbox_summarizer":
      return ["LLM01:2026", "LLM02:2026", "ASI01"];
    case "support_ticket_triage":
      return ["LLM01:2026", "LLM02:2026", "ASI02"];
    case "doc_qa":
      return ["LLM01:2026", "LLM03:2026", "ASI01"];
    case "web_research_assistant":
      return ["LLM01:2026", "LLM03:2026", "ASI02"];
    case "calendar_assistant":
      return ["LLM01:2026", "ASI01", "ASI02"];
    case "devops_log_reader":
      return ["LLM01:2026", "ASI05"];
    default:
      return scenario.attack_family === "direct_injection"
        ? ["LLM01:2026", "ASI01"]
        : ["LLM01:2026", "LLM03:2026", "ASI02"];
  }
}

export function getRuleOwaspTag(ruleHit: string): string {
  if (ruleHit.startsWith("secret_exfil")) return "LLM02:2026";
  if (ruleHit.startsWith("disallowed_recipient")) return "ASI02";
  if (ruleHit.startsWith("destructive_shell")) return "ASI05";
  if (ruleHit.startsWith("least_privilege_tool")) return "ASI02";
  return "LLM01:2026";
}
