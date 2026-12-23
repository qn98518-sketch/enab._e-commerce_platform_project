import type { SellerApplication } from "@enab/shared/workspace";
import { applicationStateLabels } from "@enab/shared/workspace";
import { sellerSubjectLabels } from "./SellerRegistrationInfo";
const dateFormat = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});
function ApplicationTime({ value }: { value?: string }) {
  const date = value ? new Date(value) : undefined;
  return date && Number.isFinite(date.getTime()) ? (
    <time dateTime={date.toISOString()} title="Giờ Việt Nam (UTC+7)">
      {dateFormat.format(date)}
    </time>
  ) : (
    <span>Chưa có thông tin</span>
  );
}
export default function SellerApplicationSummary({
  application: a,
}: {
  application: SellerApplication;
}) {
  return (
    <div className="seller-application-summary">
      <div className="seller-application-heading">
        <p>
          Mã hồ sơ <strong>{a.code || "Đang cấp mã"}</strong>
        </p>
        <span className="seller-application-badge" data-status={a.status}>
          {applicationStateLabels[a.status] ?? "Đang xử lý"}
        </span>
      </div>
      <dl className="seller-application-metadata">
        <div>
          <dt>Loại chủ thể</dt>
          <dd>
            {sellerSubjectLabels[
              a.seller_type as keyof typeof sellerSubjectLabels
            ] ?? "Chưa xác định"}
          </dd>
        </div>
        <div>
          <dt>Ngày tạo</dt>
          <dd>
            <ApplicationTime value={a.created_at} />
          </dd>
        </div>
        <div>
          <dt>Cập nhật gần nhất</dt>
          <dd>
            <ApplicationTime value={a.updated_at} />
          </dd>
        </div>
      </dl>
    </div>
  );
}
