import { useTranslation } from "@/features/language/LanguageProvider";
import type { SellerApplication } from "@enab/shared/workspace";
import { applicationStateLabels } from "@enab/shared/workspace";
import { sellerSubjectLabels } from "./SellerRegistrationInfo";
const dateFormat = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});
function ApplicationTime({ value }: { value?: string }) {
  const ui = useTranslation();
  const date = value ? new Date(value) : undefined;
  return date && Number.isFinite(date.getTime()) ? (
    <time dateTime={date.toISOString()} title={ui("Giờ Việt Nam (UTC+7)")}>
      {dateFormat.format(date)}
    </time>
  ) : (
    <span>{ui("Chưa có thông tin")}</span>
  );
}
export default function SellerApplicationSummary({
  application: a,
}: {
  application: SellerApplication;
}) {
  const ui = useTranslation();
  return (
    <div className="seller-application-summary">
      <div className="seller-application-heading">
        <p>
          {ui("Mã hồ sơ")} <strong>{a.code || ui("Đang cấp mã")}</strong>
        </p>
        <span className="seller-application-badge" data-status={a.status}>
          {applicationStateLabels[a.status] ?? ui("Đang xử lý")}
        </span>
      </div>
      <dl className="seller-application-metadata">
        <div>
          <dt>{ui("Loại chủ thể")}</dt>
          <dd>
            {sellerSubjectLabels[
              a.seller_type as keyof typeof sellerSubjectLabels
            ] ?? ui("Chưa xác định")}
          </dd>
        </div>
        <div>
          <dt>{ui("Ngày tạo")}</dt>
          <dd>
            <ApplicationTime value={a.created_at} />
          </dd>
        </div>
        <div>
          <dt>{ui("Cập nhật gần nhất")}</dt>
          <dd>
            <ApplicationTime value={a.updated_at} />
          </dd>
        </div>
      </dl>
    </div>
  );
}
