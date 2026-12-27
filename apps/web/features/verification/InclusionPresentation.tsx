import { useTranslation } from "@/features/language/LanguageProvider";
import {
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  ChartNoAxesCombined,
  HandHeart,
  Store,
} from "lucide-react";
import styles from "./inclusion-presentation.module.css";

const groups = [
  {
    kind: "made",
    Icon: HandHeart,
    name: "Sản phẩm NKT sản xuất",
    description: "Người khuyết tật trực tiếp tham gia sản xuất.",
    href: "/products?made=1",
  },
  {
    kind: "owned",
    Icon: Store,
    name: "Gian hàng NKT làm chủ",
    description: "Người khuyết tật sở hữu và điều hành gian hàng.",
    href: "/inclusive/owned",
  },
  {
    kind: "benefit",
    Icon: Building2,
    name: "Doanh nghiệp Vì NKT",
    description: "Có cơ chế tạo lợi ích kinh tế cho người khuyết tật.",
    href: "/inclusive/benefiting",
  },
] as const;
export type InclusionValueKind = (typeof groups)[number]["kind"];

export function InclusionBanner() {
  const ui = useTranslation();
  return (
    <section
      className={styles.banner}
      aria-label={ui("Chọn sản phẩm. Mở thêm cơ hội.")}
    >
      <div className={styles.copy}>
        <h2>
          {ui("Chọn sản phẩm.")}
          <br />
          {ui("Mở thêm cơ hội.")}
        </h2>
        <p>
          {ui("Khám phá sản phẩm, gian hàng và doanh nghiệp tạo giá trị hòa nhập.")}
        </p>
        <a className={styles.action} href="/trust">
          {ui("Tìm hiểu các xác minh")} <ArrowRight size={24} aria-hidden="true" />
        </a>
      </div>
      <div className={styles.visual}>
        <img
          src="/hero.jpg"
          alt={ui("Ảnh minh họa người thợ giới thiệu sản phẩm đan tại xưởng")}
          fetchPriority="high"
        />
        <span className={styles.caption}>{ui("Ảnh minh họa AI")}</span>
      </div>
    </section>
  );
}

export function InclusionValues({
  kinds,
}: {
  kinds?: readonly InclusionValueKind[];
}) {
  const ui = useTranslation();
  const visible = groups.filter(
    (group) => !kinds || kinds.includes(group.kind),
  );
  if (!visible.length) return null;
  return (
    <section className={styles.values} aria-label={ui("Khám phá giá trị hòa nhập")}>
      <header className={styles.heading}>
        <h2>{ui("Khám phá giá trị hòa nhập")}</h2>
        <a className={styles.help} href="/trust">
          {ui("Hiểu các nhãn")} <ArrowRight size={18} aria-hidden="true" />
        </a>
      </header>
      <div className={styles.cards}>
        {visible.map(({ kind, Icon, name, description, href }) => (
          <a key={kind} href={href}>
            <span className={styles.icon}>
              <Icon size={28} aria-hidden="true" />
            </span>
            <span className={styles.content}>
              <strong>{ui(name)}</strong>
              <span>{ui(description)}</span>
            </span>
            <ArrowRight size={20} aria-hidden="true" className={styles.arrow} />
          </a>
        ))}
      </div>
    </section>
  );
}

export function InclusionImpact() {
  const ui = useTranslation();
  return (
    <section className={styles.impact} aria-labelledby="inclusion-impact-title">
      <header className={styles.impactHeading}>
        <h2 id="inclusion-impact-title">{ui("Giá trị kinh tế và tác động xã hội")}</h2>
        <a className={styles.help} href="/impact">
          {ui("Tìm hiểu cách đo lường tác động")}
          <ArrowRight size={18} aria-hidden="true" />
        </a>
      </header>
      <ul className={styles.impactCards}>
        {(
          [
            [Store, "Quyền tự chủ kinh doanh"],
            [BriefcaseBusiness, "Cơ hội kinh doanh thực chất"],
            [ChartNoAxesCombined, "Thu nhập và tác động kinh tế"],
          ] as const
        ).map(([Icon, title]) => (
          <li key={title}>
            <span className={styles.icon}>
              <Icon size={28} aria-hidden="true" />
            </span>
            <h3>{ui(title)}</h3>
          </li>
        ))}
      </ul>
      <div className={styles.impactNotes}>
        <p>
          {ui("enab. hướng đến đo lường giá trị kinh tế và cơ hội kinh doanh được tạo ra thông qua các giao dịch thực tế.")}
        </p>
        <p className={styles.phaseNotice}>
          <strong>{ui("Giai đoạn 1:")}</strong> {ui("Chưa có dữ liệu tác động đã kiểm chứng để công bố.")}
        </p>
      </div>
    </section>
  );
}

export function InclusionBusiness() {
  const ui = useTranslation();
  return (
    <section
      className={styles.business}
      aria-labelledby="inclusion-business-title"
    >
      <h2 className={styles.businessHeading} id="inclusion-business-title">
        {ui("Kết nối cơ hội kinh doanh")}
      </h2>
      <div className={styles.businessCards}>
        <article className={styles.businessBuyer}>
          <BriefcaseBusiness size={32} aria-hidden="true" />
          <h3>{ui("Mua hàng doanh nghiệp")}</h3>
          <p>
            {ui("Khám phá nhà cung cấp và nguồn hàng phù hợp với mục tiêu mua sắm hòa nhập.")}
          </p>
          <a className={styles.businessAction} href="/business">
            enab. Business <ArrowRight size={24} aria-hidden="true" />
          </a>
        </article>
        <article className={styles.businessSeller}>
          <Store size={32} aria-hidden="true" />
          <h3>{ui("Phát triển kinh doanh")}</h3>
          <p>
            {ui("Mở gian hàng và tiếp cận các công cụ, học liệu và nguồn lực hỗ trợ.")}
          </p>
          <a className={styles.businessAction} href="/sell">
            {ui("Trở thành người bán")} <ArrowRight size={24} aria-hidden="true" />
          </a>
        </article>
      </div>
    </section>
  );
}
