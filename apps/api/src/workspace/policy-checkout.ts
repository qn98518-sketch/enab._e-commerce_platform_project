import { ConflictException } from "@nestjs/common";
import type { PoolClient } from "pg";
import type { PolicySnapshot } from "@enab/shared/checkout";
export async function officialPolicies(
  c: PoolClient,
): Promise<PolicySnapshot[]> {
  return (
    await c.query(
      `SELECT DISTINCT ON(slug) id,slug AS key,title,body,version,owner_label AS owner,published_at AS "effectiveAt" FROM enab.content WHERE kind='policy' AND slug IN('purchase','shipping','returns','protection','terms','privacy','accessibility') AND workspace_status='approved' AND NOT workspace_sample AND published_at<=clock_timestamp() AND (ends_at IS NULL OR ends_at>clock_timestamp()) ORDER BY slug,version DESC`,
    )
  ).rows;
}
export async function requirePolicyReceipts(c: PoolClient, actor: string) {
  const required = (await officialPolicies(c)).filter(
    (p) => p.key !== "accessibility",
  );
  if (!required.length) return;
  const receipts = (
    await c.query(
      "SELECT content_id FROM enab.consent WHERE user_id=$1 AND accepted=true AND content_id=ANY($2::uuid[])",
      [actor, required.map((p) => p.id)],
    )
  ).rows;
  if (required.some((p) => !receipts.some((r) => r.content_id === p.id)))
    throw new ConflictException(
      "Cần xem và đồng ý chính sách hiện hành trước khi gửi hồ sơ.",
    );
}
export async function acceptOrderPolicies(
  c: PoolClient,
  actor: string,
  policies: PolicySnapshot[],
  ids: string[],
) {
  const required = policies
    .filter((p) => p.key !== "accessibility")
    .map((p) => p.id);
  if (
    ids.length !== new Set(ids).size ||
    required.some((id) => !ids.includes(id)) ||
    ids.some((id) => !required.includes(id))
  )
    throw new ConflictException(
      "Cần đồng ý đúng phiên bản chính sách của báo giá.",
    );
  for (const id of ids)
    await c.query(
      "INSERT INTO enab.consent(user_id,content_id,accepted) VALUES($1,$2,true)",
      [actor, id],
    );
}
