import { caseSpecs } from "@enab/shared/admin";
import type { AdminTable } from "./tables";
const state: [string, string] = ["status", "Trạng thái"];
const system = "admin.system.read";
export const workflowTables: Record<string, AdminTable> = {
  "access-log": {
    permission: system,
    key: "id",
    newest: "created_at",
    select: `SELECT id,actor_id,action,entity_type,result AS status,created_at FROM enab.audit_event WHERE entity_type IN('account','admin_visit','account_roles','account_role') OR action LIKE 'admin.role.%' OR action LIKE 'auth.%' OR result='denied'`,
    columns: [
      ["created_at", "Thời điểm"],
      ["actor_id", "Tài khoản"],
      ["action", "Sự kiện"],
      ["entity_type", "Đối tượng"],
      state,
    ],
    search: ["id", "actor_id", "action", "entity_type"],
  },
  sessions: {
    permission: system,
    key: "id",
    newest: "seen_at",
    select: `SELECT v.id,a.display_name,v.account_id,v.started_at,v.seen_at,v.expires_at,v.revision,
 (SELECT string_agg(r.role_code,', ' ORDER BY r.role_code) FROM enab.account_roles r WHERE r.user_id=v.account_id AND r.revoked_at IS NULL AND (r.expires_at IS NULL OR r.expires_at>now())) AS roles,
 CASE WHEN v.revoked_at IS NOT NULL THEN 'revoked' WHEN v.expires_at<=now() THEN 'expired' ELSE 'active' END AS status FROM enab.admin_visit v JOIN enab.account a ON a.id=v.account_id`,
    columns: [
      ["id", "Mã theo dõi"],
      ["display_name", "Nhân sự"],
      ["roles", "Vai trò hiện tại"],
      ["started_at", "Bắt đầu"],
      ["seen_at", "Lần cuối"],
      ["expires_at", "Hạn tối đa"],
      state,
    ],
    search: ["id", "display_name", "roles"],
    statuses: ["active", "revoked", "expired"],
  },
  "community-accounts": {
    permission: "admin.community.read",
    key: "id",
    select: `SELECT a.id,a.display_name,coalesce(b.revision,0) AS revision,b.updated_at,CASE WHEN b.blocked THEN 'locked' ELSE 'active' END AS status FROM enab.account a LEFT JOIN enab.community_restriction b ON b.account_id=a.id WHERE a.status='active' AND a.closed_at IS NULL AND
 (b.account_id IS NOT NULL OR EXISTS(SELECT FROM enab.community_record r WHERE r.author_id=a.id) OR EXISTS(SELECT FROM enab.community_membership m WHERE m.account_id=a.id) OR EXISTS(SELECT FROM enab.community_tag t WHERE t.account_id=a.id))`,
    columns: [
      ["id", "Mã thành viên"],
      ["display_name", "Tên hiển thị"],
      ["revision", "Phiên bản quyền"],
      ["updated_at", "Thay đổi gần nhất"],
      state,
    ],
    statuses: ["active", "locked"],
    search: ["id", "display_name"],
  },
  "b2b-enforcement": {
    permission: "admin.b2b.read",
    key: "id",
    newest: "created_at",
    select: `SELECT e.id,e.entity_id,s.name AS shop,g.capability,e.action,e.created_at,g.status FROM enab.audit_event e JOIN enab.b2b_grant g ON g.id=e.entity_id JOIN enab.shop s ON g.shop_id=s.id WHERE e.entity_type='b2b_grant'`,
    columns: [
      ["entity_id", "Mã quyền"],
      ["shop", "Gian hàng"],
      ["capability", "Năng lực"],
      ["action", "Thay đổi"],
      ["created_at", "Thời điểm"],
      ["status", "Hiện tại"],
    ],
    search: ["entity_id", "shop", "action", "capability"],
  },
  "payment-callbacks": {
    permission: "admin.finance.read",
    key: "id",
    newest: "received_at",
    select: `SELECT jsonb_build_array(e.provider,e.event_key)::text AS id,e.provider,e.event_key,e.event_type,e.correlation_id,p.amount,p.currency,e.received_at,e.processed_at,e.last_error_code,e.attempts,
 CASE WHEN e.processed_at IS NOT NULL THEN 'processed' WHEN e.last_error_code IS NOT NULL THEN 'failed' ELSE 'pending' END AS status
 FROM enab.external_event e JOIN enab.payment p ON e.correlation_id=p.id AND e.provider=p.provider`,
    columns: [
      ["event_key", "Mã callback"],
      ["provider", "Đối tác"],
      ["correlation_id", "Giao dịch"],
      ["amount", "Số tiền đơn"],
      ["currency", "Tiền tệ"],
      ["received_at", "Ngày nhận"],
      ["attempts", "Số lần"],
      ["last_error_code", "Mã lỗi"],
      state,
    ],
    search: ["event_key", "provider", "correlation_id", "last_error_code"],
    statuses: ["processed", "failed", "pending"],
  },
};
for (const [screen, spec] of Object.entries(caseSpecs)) {
  const statuses = new Set([
    spec.initial,
    ...Object.keys(spec.steps),
    ...Object.values(spec.steps).flatMap((s) => Object.values(s)),
  ]);
  const columns: [string, string][] = [
    ["id", "Mã hồ sơ"],
    ["title", "Tiêu đề"],
    ...spec.fields.map(([k, l]) => [k, l] as [string, string]),
  ];
  const extra =
    screen === "physical"
      ? [
          ["team", "Đội hỗ trợ"],
          ["cost", "Chi phí (đồng)"],
        ]
      : screen.endsWith("-report")
        ? [["summary", "Số liệu đã chốt"]]
        : screen === "ai-photo"
          ? [["summary", "Kết quả kiểm tra"]]
          : screen === "course-categories"
            ? [["courses", "Số khóa"]]
            : [];
  columns.push(
    ...(extra as [string, string][]),
    ["assigned_to", "Phụ trách"],
    ["reason", "Căn cứ gần nhất"],
    ["updated_at", "Cập nhật"],
    state,
  );
  const fields = [...spec.fields, ...extra].map(([k]) =>
    k === "courses"
      ? "(SELECT count(*)::int FROM enab.academy_resource r WHERE r.kind='courses' AND lower(r.data->>'category')=lower(c.title)) AS courses"
      : "c.data->>'" + k + "' AS \"" + k + '"',
  );
  workflowTables[screen] = {
    permission: "admin." + spec.domain + ".read",
    key: "id",
    newest: "updated_at",
    columns,
    statuses: [...statuses],
    search: ["id", "title", "reason", "assigned_to"],
    select:
      `SELECT c.id,c.title,c.status,c.revision,c.created_by,c.subject_id,c.assigned_to,c.reason,c.updated_at,c.data,${fields.join(",")} FROM enab.admin_case c WHERE c.screen='${screen}'` +
      (screen === "beneficiaries"
        ? " AND c.status<>'withdrawn' AND (c.data->>'expiresAt')::timestamptz>now() AND EXISTS(SELECT FROM enab.claim x WHERE x.id=(c.data->>'claimId')::uuid AND x.status='approved' AND x.withdrawn_at IS NULL AND (x.valid_until IS NULL OR x.valid_until>=current_date))"
        : ""),
  };
}
