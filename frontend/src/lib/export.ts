import type { Defect, Test } from "@/lib/types";
import { downloadText } from "./utils";
import { formatValue, humanize } from "./format";

function csvCell(value: unknown): string {
  const text = formatValue(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function testsToCsv(tests: Test[]): string {
  const header = [
    "key",
    "title",
    "feature",
    "category",
    "priority",
    "risk_level",
    "review_status",
    "automation_feasible",
    "last_status",
    "requirements",
  ];
  const rows = tests.map((test) =>
    [
      test.key,
      test.title,
      test.feature,
      test.category,
      test.priority,
      test.risk_level,
      test.review_status,
      test.automation_feasible,
      test.last_status ?? "",
      test.requirement_keys.join("; "),
    ]
      .map(csvCell)
      .join(","),
  );
  return [header.join(","), ...rows].join("\n");
}

export function testsToMarkdown(tests: Test[]): string {
  const lines = [
    "# Test cases",
    "",
    `Exported ${tests.length} test case${tests.length === 1 ? "" : "s"}.`,
    "",
    "| Key | Title | Feature | Priority | Risk | Review | Automated |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const test of tests) {
    lines.push(
      `| ${test.key} | ${test.title.replace(/\|/g, "\\|")} | ${test.feature} | ${test.priority} | ${test.risk_level} | ${humanize(test.review_status)} | ${test.automation_feasible ? "Yes" : "No"} |`,
    );
  }
  return lines.join("\n");
}

export function defectsToMarkdown(defects: Defect[]): string {
  const lines = ["# Defects", "", `Exported ${defects.length} defect${defects.length === 1 ? "" : "s"}.`, ""];
  for (const defect of defects) {
    lines.push(
      `## ${defect.key} — ${defect.summary}`,
      "",
      `- Severity: ${defect.severity}`,
      `- Priority: ${defect.priority}`,
      `- Status: ${defect.status}`,
      `- Adjudication: ${defect.adjudication}`,
      `- Confidence: ${defect.confidence}`,
      `- Feature: ${defect.feature}`,
      `- Requirements: ${defect.requirement_keys.join(", ") || "—"}`,
      "",
      defect.description,
      "",
      "### Steps to reproduce",
      ...(defect.steps.length
        ? defect.steps.map((step, index) => `${index + 1}. ${step}`)
        : ["No reproduction steps provided."]),
      "",
      `**Expected:** ${defect.expected || "—"}`,
      "",
      `**Actual:** ${defect.actual || "—"}`,
      "",
      `**Root cause:** ${defect.root_cause || "—"}`,
      "",
      `**Next action:** ${defect.next_action || "—"}`,
      "",
    );
  }
  return lines.join("\n");
}

export function exportTests(tests: Test[], format: "csv" | "json" | "md"): void {
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "csv") {
    downloadText(`testpilot-tests-${stamp}.csv`, testsToCsv(tests), "text/csv");
  } else if (format === "json") {
    downloadText(
      `testpilot-tests-${stamp}.json`,
      JSON.stringify(tests, null, 2),
      "application/json",
    );
  } else {
    downloadText(`testpilot-tests-${stamp}.md`, testsToMarkdown(tests), "text/markdown");
  }
}

export function exportDefects(defects: Defect[]): void {
  const stamp = new Date().toISOString().slice(0, 10);
  downloadText(
    `testpilot-defects-${stamp}.md`,
    defectsToMarkdown(defects),
    "text/markdown",
  );
}
