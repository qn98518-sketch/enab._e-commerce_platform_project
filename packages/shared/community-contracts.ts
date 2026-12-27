import { z } from "zod";
const text = (n = 200) => z.string().trim().min(1).max(n);
export const communityKinds = [
  "post",
  "comment",
  "group",
  "topic",
  "mentor",
  "partner",
  "mentor_request",
  "report",
  "appeal",
] as const;
export const communityRecordInput = z
  .object({
    kind: z.enum(communityKinds),
    title: text(),
    body: text(20000),
    parentId: z.uuid().nullable(),
    groupId: z.uuid().nullable(),
    targetAccountId: z.uuid().nullable(),
    topicId: z.uuid().nullable(),
    requestKey: z.uuid(),
  })
  .strict();
export const communityModeration = z
  .object({
    action: z.enum([
      "publish",
      "approve",
      "hide",
      "restore",
      "reject",
      "assign",
      "resolve",
    ]),
    revision: z.number().int().min(0),
    reason: text(1000),
    requestKey: z.uuid(),
  })
  .strict();
export const communityTagInput = z
  .object({
    kind: z.enum(["pwd", "support_center"]),
    applicationId: z.uuid().nullable(),
    evidenceRef: text(2000),
    consentVersion: text(80),
    consentUntil: z.iso.datetime({ offset: true }),
    consent: z.literal(true),
    requestKey: z.uuid(),
  })
  .strict();
export const communityTagDecision = z
  .object({
    decision: z.enum(["approve", "reject", "needs_info", "revoke"]),
    revision: z.number().int().min(0),
    validUntil: z.iso.datetime({ offset: true }).optional(),
    evidenceChecked: z.literal(true),
    reason: text(1000),
    requestKey: z.uuid(),
  })
  .strict();
export const communitySanctionInput = z
  .object({
    accountId: z.uuid(),
    scope: z.enum(["post", "comment", "live", "donate", "bid"]),
    expiresAt: z.iso.datetime({ offset: true }),
    reason: text(2000),
    caseId: z.uuid(),
    requestKey: z.uuid(),
  })
  .strict();
export const communityLiveInput = z
  .object({
    title: text(),
    tagId: z.uuid(),
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
    description: text(10000),
    requestKey: z.uuid(),
  })
  .strict()
  .refine(
    (v) => Date.parse(v.endsAt) > Date.parse(v.startsAt),
    "Giờ kết thúc phải sau giờ bắt đầu.",
  );
