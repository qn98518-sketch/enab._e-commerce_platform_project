import { ArrowRight, Building2, HandHeart, Store } from "lucide-react";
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
  return (
    <section
      className={styles.banner}
      aria-label="Chọn sản phẩm. Mở thêm cơ hội."
    >
      <div className={styles.copy}>
        <h2>
          Chọn sản phẩm.
          <br />
          Mở thêm cơ hội.
        </h2>
        <p>
          Khám phá sản phẩm, gian hàng và doanh nghiệp tạo giá trị hòa nhập.
        </p>
        <a className={styles.action} href="/trust">
          Tìm hiểu các xác minh <ArrowRight size={24} aria-hidden="true" />
        </a>
      </div>
      <div className={styles.visual}>
        <img
          src="/hero.jpg"
          alt="Ảnh minh họa người thợ giới thiệu sản phẩm đan tại xưởng"
          fetchPriority="high"
        />
        <span className={styles.caption}>Ảnh minh họa AI</span>
      </div>
    </section>
  );
}

export function InclusionValues({
  kinds,
}: {
  kinds?: readonly InclusionValueKind[];
}) {
  const visible = groups.filter(
    (group) => !kinds || kinds.includes(group.kind),
  );
  if (!visible.length) return null;
  return (
    <section className={styles.values} aria-label="Khám phá giá trị hòa nhập">
      <header className={styles.heading}>
        <h2>Khám phá giá trị hòa nhập</h2>
        <a className={styles.help} href="/trust">
          Hiểu các nhãn <ArrowRight size={18} aria-hidden="true" />
        </a>
      </header>
      <div className={styles.cards}>
        {visible.map(({ kind, Icon, name, description, href }) => (
          <a key={kind} href={href}>
            <span className={styles.icon}>
              <Icon size={28} aria-hidden="true" />
            </span>
            <span className={styles.content}>
              <strong>{name}</strong>
              <span>{description}</span>
            </span>
            <ArrowRight size={20} aria-hidden="true" className={styles.arrow} />
          </a>
        ))}
      </div>
    </section>
  );
}
