import { listingReviewScope } from "../workspace/review-scope";
import { adminTables } from "./tables";
import { sourceTables } from "./source-tables";

// Static, server-owned SQL fragments. The permission check happens before querying.
export function adminQueueSpecs() {
  const specs = [
    [
      "seller-app",
      "Hồ sơ bán hàng",
      "application.review",
      `SELECT count(*) FILTER(WHERE status IN('submitted','appealed'))::int AS pending,count(*)::int AS total FROM enab.application WHERE retired_at IS NULL AND status<>'draft' AND applicant_id<>$1`,
    ],
    [
      "product-review",
      "Sản phẩm chờ duyệt",
      "listing.review",
      `SELECT count(*)::int AS pending,count(*)::int AS total FROM enab.listing l JOIN enab.product p ON p.id=l.product_id JOIN enab.shop s ON s.id=p.shop_id WHERE ${listingReviewScope}`,
    ],
    [
      "claims",
      "Claim xác minh",
      "claim.review",
      `SELECT count(*) FILTER(WHERE c.status IN('submitted','needs_info','appealed'))::int AS pending,count(*)::int AS total FROM enab.claim c JOIN enab.shop s ON s.id=c.shop_id WHERE c.assigned_to=$1 AND c.submitted_by<>$1 AND s.owner_id<>$1`,
    ],
    [
      "tickets",
      "Phiếu hỗ trợ",
      "support.manage",
      `SELECT count(*) FILTER(WHERE status NOT IN('resolved','closed'))::int AS pending,count(*)::int AS total FROM enab.ticket WHERE workspace_managed=true AND (assigned_to IS NULL OR assigned_to=$1)`,
    ],
    [
      "reconcile",
      "Chứng từ tài chính",
      "finance.review",
      `SELECT count(*) FILTER(WHERE status='submitted')::int AS pending,count(*)::int AS total FROM enab.manual_finance_proof f WHERE submitted_by<>$1 AND NOT EXISTS(SELECT FROM enab.shop s WHERE s.id=f.shop_id AND s.owner_id=$1)`,
    ],
  ];
  // Reuse the same projection and permission as the destination table.
  for (const [id, label, condition] of [
    ["b2b-app", "Hồ sơ B2B", "status='submitted'"],
    ["b2b-offers", "Chào bán B2B", "status='submitted'"],
    ["submissions", "Bài nộp chờ chấm", "status='submitted'"],
    ["reports", "Báo cáo cộng đồng", "status IN ('submitted','assigned')"],
    [
      "moderation-appeals",
      "Kháng nghị cộng đồng",
      "status IN ('submitted','assigned')",
    ],
    ["payment-exceptions", "Thanh toán bất thường", "true"],
    [
      "order-exceptions",
      "Đơn cần kiểm tra",
      "status IN ('failed_delivery','pending')",
    ],
    ["event-failures", "Đồng bộ thất bại", "true"],
  ]) {
    const t = sourceTables[id] ?? adminTables[id];
    specs.push([
      id,
      label,
      t.permission,
      `SELECT count(*) FILTER(WHERE ${condition})::int AS pending,count(*)::int AS total FROM (${t.select}) records`,
    ]);
  }

  return specs;
}

// Keep the original queues usable while the additive migration is staged.
export function caseQueueSpecs() {
  return [
    [
      "physical",
      "Đóng gói và lấy hàng",
      "status IN ('submitted','assigned','confirmed','processing')",
    ],
    ["violations", "Phản ánh sản phẩm", "status IN ('submitted','assigned')"],
    ["privacy", "Quyền riêng tư", "status IN ('submitted','assigned')"],
    ["beneficiaries", "Đồng thuận chờ duyệt", "status='submitted'"],
    ["b2b-commitments", "Cam kết B2B", "status='submitted'"],
    [
      "b2b-review-cases",
      "Đề nghị xét lại B2B",
      "status IN ('submitted','assigned')",
    ],
  ].map(([id, label, condition]) => {
    const t = sourceTables[id];
    return [
      id,
      label,
      t.permission,
      `SELECT count(*) FILTER(WHERE (${condition}) AND subject_id<>$1 AND (assigned_to IS NULL OR assigned_to=$1))::int AS pending,count(*)::int AS total FROM (${t.select}) records`,
    ];
  });
}
