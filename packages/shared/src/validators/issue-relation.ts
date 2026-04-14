import { z } from "zod";
import { ISSUE_RELATION_TYPES } from "../constants.js";

export const createIssueRelationSchema = z.object({
  targetIssueId: z.string().uuid(),
  relationType: z.enum(ISSUE_RELATION_TYPES),
});

export type CreateIssueRelation = z.infer<typeof createIssueRelationSchema>;
