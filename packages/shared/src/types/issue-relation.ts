export interface IssueRelation {
  id: string;
  companyId: string;
  sourceIssueId: string;
  targetIssueId: string;
  relationType: "depends_on" | "related" | "duplicate";
  createdByAgentId: string | null;
  createdByUserId: string | null;
  createdAt: string;
}

export interface IssueRelationView extends IssueRelation {
  sourceIssue?: { id: string; title: string; status: string; identifier: string | null };
  targetIssue?: { id: string; title: string; status: string; identifier: string | null };
}
