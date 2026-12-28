// Cuog 59ad6da, operations/{identity,finance,monitoring,business,academy,community}.
// Adapted to the enab schema. No local role codes or demo records.
import type { AdminTable } from "./tables";

const b2b = "admin.b2b.read",
  finance = "admin.finance.read",
  academy = "admin.academy.read",
  community = "admin.community.read";
const status: [string, string] = ["status", "Trạng thái"];
const shop: [string, string] = ["shop", "Gian hàng"];
const period: [string, string] = ["period", "Tháng"];
const course: [string, string] = ["course", "Khóa học"];
const assessment: AdminTable = {
  permission: b2b,
  key: "id",
  reference: "id",
  newest: "updated_at",
  select: `SELECT a.id,s.name AS shop,a.capability,a.gates,a.data,a.status,a.revision,a.updated_at,
  (SELECT string_agg(k.code,', ' ORDER BY k.code) FROM enab.sku k WHERE k.shop_id=a.shop_id AND k.id=ANY(a.sku_ids)) AS skus
  FROM enab.b2b_assessment a JOIN enab.shop s ON s.id=a.shop_id`,
  columns: [
    shop,
    ["capability", "Năng lực"],
    ["skus", "SKU"],
    ["gates", "Minh chứng 4 Gate"],
    status,
  ],
  search: ["id", "shop", "capability", "skus"],
  statuses: ["submitted", "needs_info", "approved", "rejected"],
};
// The same cohort is used for the numerators and denominators in each window.
const windows = `SELECT s.id::text||':'||w.days AS id,s.name AS shop,w.days,k.*,v.*
 FROM enab.shop s CROSS JOIN (VALUES(90),(180)) w(days)
 CROSS JOIN LATERAL (
   SELECT count(*)::int AS orders,count(o.completed_at)::int AS completed,count(o.handover_by)::int AS due,
   count(*) FILTER(WHERE EXISTS(SELECT FROM enab.order_event e WHERE e.order_id=o.id AND e.status='confirmed' AND e.occurred_at<=o.created_at+interval '24 hours'))::int AS confirmed,
   count(*) FILTER(WHERE EXISTS(SELECT FROM enab.shipment h WHERE h.order_id=o.id AND h.handed_over_at<=o.handover_by))::int AS ontime
   FROM enab.sales_order o WHERE o.shop_id=s.id AND o.created_at>=now()-w.days*interval '1 day'
 ) k CROSS JOIN LATERAL (
   SELECT round(avg(r.stars),2) AS stars,count(*)::int AS reviews FROM enab.review r JOIN enab.order_item i ON i.id=r.item_id
   WHERE i.shop_id=s.id AND r.created_at>=now()-w.days*interval '1 day'
 ) v WHERE s.status='active'`;
const performance: AdminTable = {
  permission: b2b,
  key: "id",
  search: ["id", "shop", "days"],
  select: windows,
  columns: [
    shop,
    ["days", "Số ngày"],
    ["orders", "Đơn"],
    ["confirmed", "Xác nhận ≤24h"],
    ["due", "Có hạn bàn giao"],
    ["ontime", "Đúng hạn"],
    ["completed", "Hoàn tất"],
    ["reviews", "Đánh giá"],
    ["stars", "Điểm trung bình"],
  ],
};
function dashboard(
  permission: string,
  sources: Record<string, string>,
): AdminTable {
  return {
    permission,
    key: "id",
    columns: [
      ["id", "Nghiệp vụ"],
      ["records", "Tổng bản ghi"],
    ],
    search: ["id"],
    select: Object.entries(sources)
      .map(
        ([label, from]) =>
          "SELECT '" +
          label +
          "' AS id,count(*)::int AS records FROM enab." +
          from,
      )
      .join(" UNION ALL "),
  };
}
export const operationTables: Record<string, AdminTable> = {
  "buyer-history": {
    permission: "admin.identity.read",
    key: "id",
    reference: "buyer_id",
    newest: "created_at",
    select:
      "select id,buyer_id,order_no,source,created_at,status from enab.sales_order",
    columns: [
      ["buyer_id", "Mã người mua"],
      ["order_no", "Mã đơn"],
      ["source", "Nguồn"],
      ["created_at", "Ngày đặt"],
      status,
    ],
    search: ["buyer_id", "order_no", "source"],
  },
  "payment-exceptions": {
    permission: finance,
    key: "id",
    reference: "order_id",
    newest: "created_at",
    select:
      `SELECT p.id,p.order_id,p.provider,p.external_ref,p.failure_code,p.amount,p.currency,
        p.status,p.created_at,o.order_no,o.total AS order_total,o.currency AS order_currency,
        CASE WHEN p.currency <> o.currency THEN 'Khác tiền tệ'
             WHEN p.amount <> o.total THEN 'Lệch số tiền'
             ELSE 'Lỗi giao dịch' END AS discrepancy
       FROM enab.payment p JOIN enab.sales_order o ON o.id=p.order_id
       WHERE p.status='failed' OR p.failure_code IS NOT NULL
          OR p.currency <> o.currency OR p.amount <> o.total`,
    columns: [
      ["external_ref", "Mã giao dịch"],
      ["order_no", "Đơn hàng"],
      ["discrepancy", "Cần kiểm tra"],
      ["order_total", "Tổng đơn"],
      ["order_currency", "Tiền tệ đơn"],
      ["provider", "Kênh"],
      ["failure_code", "Mã lỗi"],
      ["amount", "Số tiền"],
      ["currency", "Tiền tệ"],
      ["created_at", "Thời điểm"],
      status,
    ],
    search: ["id", "order_id", "order_no", "external_ref", "provider", "failure_code"],
  },
  "finance-report": {
    permission: finance,
    key: "id",
    newest: "period",
    select: `SELECT concat_ws('/',period,provider,currency) AS id,period,provider,currency,sum(paid) AS paid,sum(refunded) AS refunded,sum(paid-refunded) AS net
   FROM (SELECT to_char(coalesce(settled_at,created_at) AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM') AS period,provider,currency,amount AS paid,0 AS refunded
     FROM enab.payment WHERE status='succeeded'
     UNION ALL SELECT to_char(coalesce(r.settled_at,r.created_at) AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM'),p.provider,p.currency,0,r.amount
     FROM enab.refund r JOIN enab.payment p ON p.id=r.payment_id WHERE r.status='succeeded') events GROUP BY period,provider,currency`,
    columns: [
      period,
      ["provider", "Kênh"],
      ["currency", "Tiền tệ"],
      ["paid", "Thu thành công"],
      ["refunded", "Đã hoàn"],
      ["net", "Thu ròng"],
    ],
    search: ["period", "provider", "currency"],
  },
  "b2b-assessments": assessment,
  "capability-review": {
    ...assessment,
    columns: [
      shop,
      ["capability", "Năng lực"],
      ["skus", "SKU"],
      ["data", "Hồ sơ cung ứng"],
      status,
    ],
  },
  "b2b-kpi-detail": performance,
  "b2b-candidates": { ...performance, select: windows + " AND w.days=90" },
  "b2b-performance": {
    permission: b2b,
    key: "id",
    search: ["id", "shop", "capability"],
    select: `SELECT g.id,s.name AS shop,g.capability,g.status,g.expires_at,count(o.id)::int AS orders,count(DISTINCT o.buyer_id)::int AS buyers,count(*) FILTER(WHERE o.status='completed')::int AS completed
  FROM enab.b2b_grant g JOIN enab.shop s ON s.id=g.shop_id LEFT JOIN enab.b2b_offer f ON f.grant_id=g.id LEFT JOIN enab.b2b_quote q ON q.offer_id=f.id LEFT JOIN enab.b2b_order o ON o.quote_id=q.id GROUP BY g.id,s.name`,
    columns: [
      shop,
      ["capability", "Năng lực"],
      ["buyers", "Người mua riêng biệt"],
      ["orders", "Đơn B2B"],
      ["completed", "Hoàn tất"],
      ["expires_at", "Hết hạn"],
      status,
    ],
  },
  "academy-dashboard": dashboard(academy, {
    "Khóa học": "academy_resource WHERE kind='courses'",
    "Lượt ghi danh": "academy_enrollment",
    "Chứng nhận": "academy_certificate WHERE status='issued'",
    "Bài nộp": "academy_submission",
    Workshop: "academy_resource WHERE kind='workshops'",
    "Đăng ký sự kiện": "academy_registration",
  }),
  "academy-report": {
    permission: academy,
    key: "id",
    search: ["id", "course"],
    select: `SELECT r.id,r.title AS course,r.status,count(e.id)::int AS enrollments,count(c.id) FILTER(WHERE c.status='issued')::int AS issued FROM enab.academy_resource r LEFT JOIN enab.academy_enrollment e ON e.course_id=r.id LEFT JOIN enab.academy_certificate c ON c.enrollment_id=e.id WHERE r.kind='courses' GROUP BY r.id`,
    columns: [
      course,
      ["enrollments", "Ghi danh"],
      ["issued", "Chứng nhận hiệu lực"],
      status,
    ],
  },
  "certificate-eligibility": {
    permission: academy,
    key: "id",
    reference: "id",
    search: ["id", "display_name", "course"],
    statuses: ["eligible", "incomplete", "disabled", "issued", "revoked"],
    select: `SELECT e.id,a.display_name,r.title AS course,progress.*,progress.required-progress.passed AS remaining,
     CASE WHEN cert.id IS NOT NULL THEN cert.status
       WHEN r.status<>'published' OR r.data->>'certificateEnabled' IS DISTINCT FROM 'true' THEN 'disabled'
       WHEN progress.required>0 AND progress.passed=progress.required THEN 'eligible' ELSE 'incomplete' END AS status
     FROM enab.academy_enrollment e JOIN enab.account a ON a.id=e.account_id JOIN enab.academy_resource r ON r.id=e.course_id
     LEFT JOIN enab.academy_certificate cert ON cert.enrollment_id=e.id
     CROSS JOIN LATERAL (SELECT count(*)::int AS required,count(*) FILTER(WHERE CASE
       WHEN u->>'kind' IN ('exercise','question') THEN EXISTS(SELECT FROM enab.academy_submission b WHERE b.enrollment_id=e.id AND b.unit_id=(u->>'id')::uuid AND b.status='graded' AND b.score>=greatest(e.passing_score,coalesce((u->>'passingScore')::int,0)))
       ELSE EXISTS(SELECT FROM enab.academy_learning_event l WHERE l.enrollment_id=e.id AND l.unit_id=(u->>'id')::uuid) END)::int AS passed
       FROM jsonb_array_elements(e.required_units) u) progress`,
    columns: [
      ["display_name", "Học viên"],
      course,
      ["passed", "Đã đạt"],
      ["remaining", "Còn phải đạt"],
      ["required", "Bắt buộc"],
      status,
    ],
  },
  "community-dashboard": dashboard(community, {
    "Bài viết": "community_record WHERE kind='post'",
    "Bình luận": "community_record WHERE kind='comment'",
    Nhóm: "community_record WHERE kind='group'",
    "Thành viên đang tham gia": "community_membership WHERE status='active'",
    "Báo cáo": "community_record WHERE kind='report'",
    "Phiên trực tiếp": "community_live",
  }),
  "community-report": {
    permission: community,
    key: "id",
    newest: "period",
    search: ["period", "kind"],
    select: `SELECT concat_ws('/',period,kind,status) AS id,period,kind,status,count(*)::int AS records FROM
   (SELECT to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM') AS period,kind,status FROM enab.community_record) r GROUP BY period,kind,status`,
    columns: [period, ["kind", "Loại"], status, ["records", "Số bản ghi"]],
  },
  "live-monitor": {
    permission: community,
    key: "id",
    newest: "starts_at",
    search: ["id", "host", "title"],
    select: `SELECT l.id,a.display_name AS host,l.title,l.starts_at,l.ends_at,l.revision,l.status FROM enab.community_live l JOIN enab.account a ON a.id=l.host_id WHERE l.status IN ('live','approved','paused')`,
    columns: [
      ["title", "Phiên"],
      ["host", "Người tổ chức"],
      ["starts_at", "Bắt đầu"],
      ["ends_at", "Kết thúc"],
      status,
    ],
    statuses: ["approved", "live", "paused"],
  },
};
