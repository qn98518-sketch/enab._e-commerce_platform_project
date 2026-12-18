import {
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  ChartNoAxesCombined,
  HandCoins,
  Store,
} from "lucide-react";
import styles from "./Inclusive.module.css";

const values = [
  {
    Icon: HandCoins,
    title: "Sản phẩm NKT sản xuất",
    description: "Người khuyết tật trực tiếp tham gia sản xuất.",
    href: "/products?made=1",
  },
  {
    Icon: Store,
    title: "Gian hàng NKT làm chủ",
    description: "Người khuyết tật sở hữu và điều hành gian hàng.",
    href: "/inclusive/owned",
  },
  {
    Icon: Building2,
    title: "Doanh nghiệp Vì NKT",
    description: "Có cơ chế tạo lợi ích kinh tế cho người khuyết tật.",
    href: "/inclusive/benefiting",
  },
];

const impactAreas = [
  { Icon: Store, title: "Quyền tự chủ kinh doanh" },
  { Icon: BriefcaseBusiness, title: "Cơ hội kinh doanh thực chất" },
  { Icon: ChartNoAxesCombined, title: "Thu nhập và tác động kinh tế" },
];

const opportunities = [
  {
    Icon: BriefcaseBusiness,
    title: "Mua hàng doanh nghiệp",
    description:
      "Khám phá nhà cung cấp và nguồn hàng phù hợp với mục tiêu mua sắm hòa nhập.",
    href: "/business",
    action: "enab. Business",
  },
  {
    Icon: Store,
    title: "Phát triển kinh doanh",
    description:
      "Mở gian hàng và tiếp cận các công cụ, học liệu và nguồn lực hỗ trợ.",
    href: "/sell",
    action: "Trở thành người bán",
  },
];

export function InclusiveIntro() {
  return (
    <>
      <section aria-labelledby="inclusive-intro" className={styles.banner}>
        <div className={styles.bannerCopy}>
          <h2 id="inclusive-intro">
            Chọn sản phẩm.
            <br />
            Mở thêm cơ hội.
          </h2>
          <p>
            Khám phá sản phẩm, gian hàng và doanh nghiệp tạo giá trị hòa nhập.
          </p>
          <a href="/trust" className="cta amber">
            Tìm hiểu cách xác minh <ArrowRight size={20} aria-hidden="true" />
          </a>
        </div>
        <figure className={styles.bannerMedia}>
          <img
            src="/discovery/inclusive-hero.webp"
            alt="Người thợ đang đan sản phẩm tại bàn làm việc"
            width={433}
            height={320}
            fetchPriority="high"
          />
          <figcaption>Ảnh tham khảo</figcaption>
        </figure>
      </section>

      <section aria-labelledby="inclusive-values" className={styles.panel}>
        <header className={styles.panelHeading}>
          <h2 id="inclusive-values">Khám phá giá trị hòa nhập</h2>
          <a href="/trust" className={styles.inlineLink}>
            Hiểu các nhãn <ArrowRight size={18} aria-hidden="true" />
          </a>
        </header>
        <div className={styles.threeColumns}>
          {values.map(({ Icon, title, description, href }) => (
            <a key={href} href={href} className={styles.valueCard}>
              <span className={styles.icon}>
                <Icon size={26} aria-hidden="true" />
              </span>
              <span>
                <strong>{title}</strong>
                <span className={styles.description}>{description}</span>
              </span>
              <ArrowRight
                className={styles.arrow}
                size={19}
                aria-hidden="true"
              />
            </a>
          ))}
        </div>
      </section>
    </>
  );
}

export function InclusiveOpportunities() {
  return (
    <>
      <section aria-labelledby="inclusive-impact" className={styles.panel}>
        <header className={styles.panelHeading}>
          <h2 id="inclusive-impact">Giá trị kinh tế và tác động xã hội</h2>
          <a href="/impact" className={styles.inlineLink}>
            Tìm hiểu cách đo lường tác động
            <ArrowRight size={18} aria-hidden="true" />
          </a>
        </header>
        <ul className={styles.threeColumns}>
          {impactAreas.map(({ Icon, title }) => (
            <li key={title} className={styles.impactCard}>
              <span className={styles.icon}>
                <Icon size={26} aria-hidden="true" />
              </span>
              <strong>{title}</strong>
            </li>
          ))}
        </ul>
        <div className={styles.impactNotes}>
          <p>
            enab. hướng đến đo lường giá trị kinh tế và cơ hội kinh doanh được
            tạo ra thông qua các giao dịch thực tế.
          </p>
          <p>Phase 1 chưa có số liệu tác động đã kiểm chứng để công bố.</p>
        </div>
      </section>

      <section
        aria-labelledby="inclusive-opportunities"
        className={styles.opportunities}
      >
        <h2 id="inclusive-opportunities">Kết nối cơ hội kinh doanh</h2>
        <div className={styles.twoColumns}>
          {opportunities.map(({ Icon, title, description, href, action }) => (
            <article key={href} className={styles.opportunity}>
              <Icon size={28} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{description}</p>
              <a className={styles.opportunityLink} href={href}>
                {action} <ArrowRight size={20} aria-hidden="true" />
              </a>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
