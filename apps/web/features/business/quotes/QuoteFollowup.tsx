import { useTranslation } from "@/features/language/LanguageProvider";
import { useState, type FormEvent } from "react";

const trackingFields = {
  agreement: {
    label: "Đơn hàng / hợp đồng",
    options: ["Đang trao đổi", "Đã đối chiếu điều kiện"],
  },
  documents: {
    label: "Chứng từ",
    options: ["Đã yêu cầu", "Đã xem chứng từ"],
  },
  sample: {
    label: "Mẫu sản phẩm",
    options: ["Đã yêu cầu", "Đã xem mẫu"],
  },
  quality: {
    label: "Kiểm tra chất lượng",
    options: ["Chờ kiểm tra", "Đã kiểm tra", "Cần xử lý"],
  },
  delivery: {
    label: "Giao hàng",
    options: ["Chờ giao", "Đang giao", "Đã nhận hàng"],
  },
  acceptance: {
    label: "Nghiệm thu",
    options: ["Chờ nghiệm thu", "Đã nghiệm thu", "Cần xử lý"],
  },
  payment: {
    label: "Thanh toán",
    options: ["Chờ thanh toán", "Đã thanh toán", "Cần đối soát"],
  },
};

const issueTypes = [
  "Điều kiện báo giá / hợp đồng",
  "Chứng từ / mẫu / chất lượng",
  "Giao hàng / nghiệm thu",
  "Thanh toán",
  "Khác",
];

export type Followup = {
  tracking?: Record<string, string>;
  termsNote?: string;
  purchase?: { code: string; stage: string };
  issue?: { category: string; details: string };
};

type Feedback = { text: string; error?: boolean };

export default function QuoteFollowup({
  followup,
  save,
}: {
  followup?: Followup;
  save: (changes: Partial<Followup>) => boolean;
}) {
  const ui = useTranslation();
  const [trackingFeedback, setTrackingFeedback] = useState<Feedback>();
  const [issueFeedback, setIssueFeedback] = useState<Feedback>();

  function saveTracking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const tracking = Object.fromEntries(
      Object.keys(trackingFields).map((name) => [name, String(data.get(name))]),
    );
    const termsNote = String(data.get("termsNote") ?? "").trim();
    setTrackingFeedback(
      save({ tracking, termsNote })
        ? { text: "Đã lưu theo dõi trên trình duyệt này." }
        : { text: "Không thể lưu theo dõi. Vui lòng thử lại.", error: true },
    );
  }

  function saveIssue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const category = String(data.get("category") ?? "");
    const details = String(data.get("details") ?? "").trim();
    if (!details) {
      setIssueFeedback({ text: "Nhập mô tả vấn đề.", error: true });
      event.currentTarget.querySelector("textarea")?.focus();
      return;
    }
    setIssueFeedback(
      save({ issue: { category, details } })
        ? { text: "Đã lưu vấn đề trên trình duyệt này." }
        : { text: "Không thể lưu vấn đề. Vui lòng thử lại.", error: true },
    );
  }

  return (
    <details className="rq-followup">
      <summary>Theo dõi sau báo giá</summary>
      <div className="rq-followup-body">
        <p className="pt-muted">
          Ghi lại tiến độ theo trao đổi với nhà cung cấp. Thông tin chỉ lưu trên
          trình duyệt này.
        </p>
        <form
          className="pt-form"
          onSubmit={saveTracking}
          onChange={() => setTrackingFeedback(undefined)}
        >
          <div className="pt-form-row">
            {Object.entries(trackingFields).map(
              ([name, { label, options }]) => (
                <label key={name}>
                  {label}
                  <select
                    name={name}
                    defaultValue={followup?.tracking?.[name] ?? ""}
                  >
                    <option value="">Chưa cập nhật</option>
                    {options.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                </label>
              ),
            )}
          </div>
          <label>
            Ghi chú về điều kiện hoặc hợp đồng <small>{ui("(tùy chọn)")}</small>
            <textarea
              name="termsNote"
              rows={2}
              maxLength={800}
              defaultValue={followup?.termsNote}
            />
          </label>
          <button type="submit" className="pt-button pt-outline">
            Lưu theo dõi
          </button>
          {trackingFeedback && <SaveFeedback feedback={trackingFeedback} />}
        </form>
        <form
          className="pt-form rq-followup-issue"
          onSubmit={saveIssue}
          onChange={() => setIssueFeedback(undefined)}
        >
          <h3>Ghi nhận vấn đề</h3>
          <p className="pt-muted">
            Lưu thông tin để trao đổi với nhà cung cấp hoặc bộ phận hỗ trợ.
          </p>
          <label>
            Loại vấn đề
            <select
              name="category"
              required
              defaultValue={followup?.issue?.category ?? ""}
            >
              <option value="" disabled>
                Chọn loại vấn đề
              </option>
              {issueTypes.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </label>
          <label>
            Mô tả vấn đề
            <textarea
              name="details"
              rows={3}
              required
              maxLength={800}
              defaultValue={followup?.issue?.details}
            />
          </label>
          <button type="submit" className="pt-button pt-outline">
            Lưu vấn đề
          </button>
          {issueFeedback && <SaveFeedback feedback={issueFeedback} />}
        </form>
      </div>
    </details>
  );
}

function SaveFeedback({ feedback }: { feedback: Feedback }) {
  return (
    <p
      role={feedback.error ? "alert" : "status"}
      className={
        feedback.error ? "pt-feedback rq-error" : "pt-feedback pt-success"
      }
    >
      {feedback.text}
    </p>
  );
}
