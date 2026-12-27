const actions = new Map(
  Object.entries({
    "workspace.delegation.invited": "Đã gửi lời mời hỗ trợ",
    "workspace.delegation.accepted": "Đã nhận lời hỗ trợ",
    "workspace.delegation.saved": "Đã cập nhật bản nháp",
    "workspace.delegation.revoked": "Đã thu hồi quyền hỗ trợ",
    "workspace.delegation.owner-reviewed": "Đã rà soát bản nháp",
    "workspace.draft.create": "Tạo bản nháp sản phẩm",
    "workspace.draft.save": "Lưu bản nháp sản phẩm",
    "workspace.draft.submit": "Gửi sản phẩm xét duyệt",
    "workspace.draft.decision": "Xét duyệt sản phẩm",
    "workspace.product.availability": "Cập nhật trạng thái bán",
    "workspace.shop.decision": "Xét duyệt hồ sơ gian hàng",
    "workspace.shop.pause": "Cập nhật chế độ tạm nghỉ",
    "workspace.shop.reverified": "Xác minh lại gian hàng",
    "workspace.shop.save": "Lưu hồ sơ gian hàng",
    "workspace.shop.status": "Cập nhật trạng thái gian hàng",
    "workspace.shop.submit": "Gửi hồ sơ gian hàng xét duyệt",
    "workspace.finance.open": "Mở kỳ đối soát",
    "workspace.finance.payout-requested": "Yêu cầu chi trả",
    "workspace.finance.submitted": "Gửi chứng từ tài chính",
    "workspace.payout.destination": "Cập nhật nơi nhận tiền",
    "workspace.seller.expense": "Cập nhật chi phí",
    "workspace.seller.quick-reply": "Cập nhật mẫu trả lời",
    "workspace.seller.review-reply": "Phản hồi đánh giá",
    "workspace.shipment.packed": "Đóng gói đơn hàng",
    "workspace.shipment.submitted": "Gửi chứng từ giao nhận",
    "workspace.application.appeal": "Gửi kháng nghị hồ sơ",
    "workspace.application.draft": "Tạo hồ sơ bán hàng",
    "workspace.application.edit": "Chỉnh sửa hồ sơ bán hàng",
    "workspace.application.submit": "Gửi hồ sơ bán hàng",
    "b2b.offer": "Gửi chào bán B2B",
    "b2b.quote": "Gửi báo giá B2B",
    "b2b.production": "Cập nhật sản xuất B2B",
  }),
);
const entities = new Map(
  Object.entries({
    draft_grant: "Ủy quyền nháp",
    product: "Sản phẩm",
    listing: "Bản đăng bán",
    shop: "Gian hàng",
    shipment: "Vận đơn",
    application: "Hồ sơ bán hàng",
    review: "Đánh giá",
    expense: "Chi phí",
    settlement: "Kỳ đối soát",
    payout: "Chi trả",
    manual_finance_proof: "Chứng từ tài chính",
    manual_shipment_proof: "Chứng từ giao nhận",
    b2b: "Business B2B",
    sales_order: "Đơn hàng",
    order: "Đơn hàng",
    sku: "SKU",
    ticket: "Phiếu hỗ trợ",
    voucher: "Mã ưu đãi",
    claim: "Hồ sơ xác minh",
  }),
);
export function auditAction(code: string) {
  return (
    actions.get(code) ??
    (code.startsWith("workspace.delegation.")
      ? "Cập nhật ủy quyền"
      : "Hoạt động khác")
  );
}
export function auditEntity(code: string) {
  return entities.get(code) ?? "Khác";
}
