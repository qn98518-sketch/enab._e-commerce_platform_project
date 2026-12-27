"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useState } from "react";
import { loadWorkspacePolicies, type DisplayPolicy } from "./Policies";
export const sellerSubjectLabels = {
  individual: "A. Cá nhân NKT",
  representative: "B. Người đại diện hợp pháp",
  organization: "C. Tổ chức/doanh nghiệp",
} as const;
export const sellerChecklist = {
  individual: [
    "Thông tin người bán và liên hệ đầy đủ",
    "Tài liệu danh tính và quyền bán phù hợp",
    "Loại sản phẩm, ngành hàng và kinh nghiệm bán hàng",
  ],
  representative: [
    "Thông tin chủ thể được đại diện: email cá nhân hoặc mã đăng ký doanh nghiệp",
    "Thông tin đại diện và phạm vi được bán hàng",
    "Giấy ủy quyền còn hiệu lực, khớp chủ thể và người đại diện",
    "Tài liệu danh tính/quyền bán và sản phẩm dự định kinh doanh",
  ],
  organization: [
    "Tên tổ chức và mã đăng ký/mã số thuế",
    "Người đại diện và ủy quyền còn hiệu lực",
    "Thông tin liên hệ và kế hoạch sản phẩm",
    "Tài liệu ưu tiên riêng, chỉ khi có đề nghị xét ưu tiên",
  ],
};
export default function SellerRegistrationInfo() {
  const ui = useTranslation();
  const [policies, setPolicies] = useState<DisplayPolicy[]>([]),
    [state, setState] = useState("loading"),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    setState("loading");
    void loadWorkspacePolicies()
      .then((p) => {
        if (live) {
          setPolicies(p);
          setState("ready");
        }
      })
      .catch(() => {
        if (live) setState("error");
      });
    return () => {
      live = false;
    };
  }, [attempt]);
  return (
    <section
      className="surface review-card seller-admission-info"
      aria-labelledby="seller-conditions-title"
    >
      <h2 id="seller-conditions-title">Trước khi đăng ký bán hàng</h2>
      <div className="seller-admission-grid seller-admission-benefits">
        <div>
          <h3>Quyền lợi</h3>
          <p>
            Sau khi hồ sơ được duyệt và gian hàng được phép hoạt động, bạn có
            thể quản lý sản phẩm, đơn hàng, trao đổi với khách và theo dõi tài
            chính theo quyền được cấp.
          </p>
        </div>
        <div>
          <h3>{ui("Điều kiện tham gia")}</h3>
          <p>
            Dùng tài khoản enab đã xác nhận email; khai đúng chủ thể, có quyền
            bán và cung cấp tài liệu phù hợp. Nhãn xác minh được xét riêng,
            không tự phát sinh khi đăng ký bán.
          </p>
        </div>
        <div>
          <h3>Trách nhiệm người bán</h3>
          <p>
            Cung cấp thông tin trung thực, mô tả và tồn kho chính xác; xử lý đơn
            hàng, bảo vệ dữ liệu khách và phối hợp hỗ trợ theo chính sách được
            công bố.
          </p>
        </div>
        <div>
          <h3>Phí và chi phí</h3>
          <p>
            Áp dụng theo chính sách, phạm vi dịch vụ và phiên bản đã được công
            bố. Trang này không cam kết miễn phí hoặc áp mức phí chưa được phê
            duyệt. Chi phí giao hàng của từng đơn được thể hiện khi đặt hàng.
          </p>
        </div>
      </div>
      <h3>Chuẩn bị hồ sơ theo chủ thể</h3>
      <div className="seller-admission-grid">
        {Object.entries(sellerChecklist).map(([key, items]) => (
          <div key={key}>
            <h4>
              {sellerSubjectLabels[key as keyof typeof sellerSubjectLabels]}
            </h4>
            <ul>
              {items.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <h3>Chính sách đang được công bố</h3>
      {state === "loading" ? (
        <p role="status">Đang tải chính sách…</p>
      ) : state === "error" ? (
        <p role="alert">
          Chưa tải được chính sách.{" "}
          <button type="button" onClick={() => retry((x) => x + 1)}>
            {ui("Thử lại")}
          </button>
        </p>
      ) : policies.length ? (
        policies.map((p) => (
          <details key={p.ref}>
            <summary>
              {p.title} · phiên bản {p.version}
            </summary>
            <p className="policy-body">{p.body}</p>
            <a href={"/policy?version=" + encodeURIComponent(p.ref)}>
              Xem phiên bản chính sách
            </a>
          </details>
        ))
      ) : (
        <p>
          Chưa có phiên bản chính sách được công bố tại mục này. Khi có phiên
          bản chính thức áp dụng, bạn sẽ được xem trước khi gửi hồ sơ; nội dung
          mẫu không được dùng làm điều khoản hay biểu phí.
        </p>
      )}
      <p>
        <a href="/support">Hỗ trợ đăng ký và theo dõi phiếu</a> ·{" "}
        <a href="/help">{ui("Trung tâm trợ giúp")}</a> ·{" "}
        <a href="/trust">Hiểu các xác minh</a>
      </p>
    </section>
  );
}
