import { useTranslation } from "@/features/language/LanguageProvider";
import {
  ArrowRight,
  ChevronDown,
  ClipboardList,
  Package,
  Repeat,
  Search,
  SlidersHorizontal,
} from "lucide-react";

import "./business-guide.css";

const quoteUrl = "/business?view=new";
const suppliersUrl = "/business?view=suppliers";
const requestsUrl = "/business?view=requests";

const solutions = [
  {
    title: "Mua số lượng lớn",
    description: "Lấy báo giá theo số lượng, quy cách và địa điểm giao hàng.",
    notes:
      "Tôi cần mua số lượng lớn.\nSản phẩm và quy cách …\nSố lượng …\nĐịa điểm giao hàng …",
    icon: Package,
  },
  {
    title: "Mua hàng định kỳ",
    description: "Trao đổi số lượng mỗi đợt, tần suất và lịch giao dự kiến.",
    notes:
      "Tôi cần mua hàng định kỳ.\nSản phẩm …\nSố lượng mỗi đợt …\nTần suất và lịch giao …",
    icon: Repeat,
  },
  {
    title: "Sản xuất theo yêu cầu",
    description: "Gửi thông số, vật liệu và mốc duyệt mẫu trước khi sản xuất.",
    notes:
      "Tôi cần sản xuất theo yêu cầu.\nThông số và vật liệu …\nSố lượng …\nNgày cần duyệt mẫu …",
    icon: ClipboardList,
  },
  {
    title: "Tìm nguồn cung",
    description: "Nêu mặt hàng, ngân sách và tiêu chí chọn nhà cung cấp.",
    notes:
      "Tôi cần tìm nguồn cung.\nMặt hàng …\nNgân sách dự kiến …\nTiêu chí chọn nhà cung cấp …",
    icon: Search,
  },
  {
    title: "Tùy chỉnh sản phẩm",
    description: "Hỏi về in logo, phối màu hoặc đóng gói theo bộ nhận diện.",
    notes:
      "Tôi cần tùy chỉnh sản phẩm.\nSản phẩm …\nYêu cầu về logo, màu sắc và bao bì …\nSố lượng …",
    icon: SlidersHorizontal,
  },
];

const steps = [
  {
    title: "Tìm nguồn cung",
    description: "Xem sản phẩm và hồ sơ nhà cung cấp theo ngành hàng.",
  },
  {
    title: "Gửi yêu cầu báo giá",
    description: "Ghi rõ số lượng, quy cách và thời hạn cần hàng.",
  },
  {
    title: "Trao đổi báo giá",
    description:
      "Trao đổi về mẫu, giá, tiến độ giao hàng và các chi phí đi kèm.",
  },
  {
    title: "Xác nhận giao dịch",
    description:
      "Thống nhất quy cách, lịch giao và điều kiện thanh toán với nhà cung cấp.",
  },
];

const questions = [
  {
    question: "Số lượng đặt hàng tối thiểu là bao nhiêu?",
    answer:
      "Mức tối thiểu tùy sản phẩm và nhà cung cấp. Hãy ghi số lượng dự kiến trong yêu cầu báo giá và hỏi thêm mức tối thiểu cho từng màu hoặc kích cỡ nếu cần.",
  },
  {
    question: "Tôi có thể thêm logo hoặc đặt theo quy cách riêng không?",
    answer:
      "Hãy mô tả vị trí in, kích thước logo, vật liệu và bao bì cần dùng. Nhà cung cấp sẽ xác nhận khả năng thực hiện, chi phí phát sinh và tiến độ duyệt mẫu.",
  },
  {
    question: "Tôi có thể đặt mẫu thử trước khi mua số lượng lớn không?",
    answer:
      "Hãy hỏi nhà cung cấp về phí làm mẫu, thời gian gửi mẫu và khả năng điều chỉnh mẫu trước khi sản xuất.",
  },
  {
    question: "Tôi biết thời gian và chi phí giao hàng ở đâu?",
    answer:
      "Cung cấp địa điểm giao hàng, ngày cần nhận và lịch giao từng đợt nếu có. Đề nghị nhà cung cấp ghi rõ cước và thời gian giao dự kiến trong báo giá.",
  },
  {
    question: "Tôi có thể yêu cầu hóa đơn cho doanh nghiệp không?",
    answer:
      "Hãy hỏi nhà cung cấp về loại hóa đơn có thể xuất và kiểm tra báo giá đã gồm thuế hay chưa. Xác nhận thông tin xuất hóa đơn trước khi chốt giao dịch.",
  },
  {
    question: "Điều kiện thanh toán được thỏa thuận thế nào?",
    answer:
      "Thống nhất phương thức thanh toán, mức đặt cọc và các mốc thanh toán trực tiếp với nhà cung cấp trước khi xác nhận giao dịch.",
  },
];

export default function BusinessGuide() {
  const ui = useTranslation();
  return (
    <div className="biz-guide">
      <section
        id="biz-solutions"
        className="bgd-solutions"
        aria-labelledby="bgd-solutions-title"
      >
        <div className="bgd-intro">
          <h2 id="bgd-solutions-title">{ui("Giải pháp mua hàng doanh nghiệp")}</h2>
          <p>
            {ui("Chọn nhu cầu để mở yêu cầu báo giá với phần mô tả có sẵn. Bạn có thể chỉnh sửa trước khi gửi.")}
          </p>
        </div>
        <ul className="bgd-solution-list" role="list">
          {solutions.map(({ title, description, notes, icon: Icon }) => (
            <li key={title}>
              <a
                href={`${quoteUrl}&notes=${encodeURIComponent(ui(notes))}`}
                aria-label={ui(`Yêu cầu báo giá cho nhu cầu ${title.toLocaleLowerCase("vi")}`)}
              >
                <Icon size={24} aria-hidden="true" />
                <div>
                  <h3>{ui(title)}</h3>
                  <p>{ui(description)}</p>
                </div>
                <ArrowRight size={20} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section
        id="biz-impact"
        className="bgd-impact"
        aria-labelledby="bgd-impact-title"
      >
        <figure>
          <img
            src="/business/workshop.jpg"
            alt={ui("Các thợ may làm việc tại xưởng")}
            width={346}
            height={260}
          />
          <figcaption>{ui("Ảnh minh họa do AI tạo")}</figcaption>
        </figure>
        <div className="bgd-impact-copy">
          <h2 id="bgd-impact-title">{ui("Mua hàng theo tiêu chí hòa nhập")}</h2>
          <p>
            {ui("Khi tìm nguồn cung, doanh nghiệp có thể chủ động mời thêm cơ sở sản xuất nhỏ và doanh nghiệp do người khuyết tật làm chủ tham gia báo giá.")}
          </p>
          <p>
            {ui("Nêu rõ yêu cầu ngay từ đầu và dùng cùng tiêu chí về chất lượng, giá và tiến độ để so sánh các đề xuất.")}
          </p>
          <a className="bgd-text-link" href={suppliersUrl}>
            {ui("Khám phá nhà cung cấp")} <ArrowRight size={18} aria-hidden="true" />
          </a>
        </div>
      </section>

      <section id="biz-how" aria-labelledby="bgd-how-title">
        <h2 id="bgd-how-title">{ui("Từ nhu cầu đến đơn hàng")}</h2>
        <ol className="bgd-steps" role="list">
          {steps.map(({ title, description }, index) => (
            <li key={title}>
              <span className="bgd-step-number" aria-hidden="true">
                {index + 1}
              </span>
              <h3>{ui(title)}</h3>
              <p>{ui(description)}</p>
            </li>
          ))}
        </ol>
        <a className="bgd-text-link" href={requestsUrl}>
          {ui("Theo dõi yêu cầu của tôi")} <ArrowRight size={18} aria-hidden="true" />
        </a>
      </section>

      <section
        id="biz-contact"
        className="bgd-contact"
        aria-labelledby="bgd-contact-title"
      >
        <div className="bgd-intro">
          <h2 id="bgd-contact-title">{ui("Bạn đang cần mua gì?")}</h2>
          <p>
            {ui("Chia sẻ mặt hàng, số lượng và ngày cần nhận để nhà cung cấp có thông tin chuẩn bị báo giá.")}
          </p>
        </div>
        <div className="bgd-actions">
          <a className="pt-button pt-primary" href={quoteUrl}>
            {ui("Yêu cầu báo giá")} <ArrowRight size={18} aria-hidden="true" />
          </a>
          <a className="pt-button pt-outline" href={suppliersUrl}>
            {ui("Tìm nhà cung cấp")}
          </a>
        </div>
      </section>

      <section id="biz-faq" className="bgd-faq" aria-labelledby="bgd-faq-title">
        <div className="bgd-intro">
          <h2 id="bgd-faq-title">{ui("Câu hỏi thường gặp")}</h2>
          <a className="bgd-text-link" href="/help">
            {ui("Trung tâm trợ giúp")} <ArrowRight size={18} aria-hidden="true" />
          </a>
        </div>
        <div className="bgd-faq-list">
          {questions.map(({ question, answer }) => (
            <details key={question}>
              <summary>
                {ui(question)}
                <ChevronDown size={20} aria-hidden="true" />
              </summary>
              <p>{ui(answer)}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
