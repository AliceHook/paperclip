export interface IssueLifecycleGate {
  id: string;
  companyId: string;
  issueId: string;
  gateType: "tests_pass" | "lint_clean" | "review_approved" | "ci_green" | "custom";
  status: "pending" | "passed" | "failed" | "skipped";
  gateConfig: Record<string, unknown> | null;
  checkedAt: string | null;
  checkedByAgentId: string | null;
  checkedByUserId: string | null;
  resultDetail: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}
