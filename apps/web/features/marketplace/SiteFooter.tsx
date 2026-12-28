"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "@/features/language/LanguageProvider";
import styles from "./site-footer.module.css";

type FooterLink = {
  label: string;
  href: string;
  translate?: boolean;
};

type FooterGroup = {
  id: string;
  title: string;
  links: FooterLink[];
};

const FOOTER_GROUPS: readonly FooterGroup[] = [
  {
    id: "explore",
    title: "Khám phá enab",
    links: [
      { label: "Marketplace", href: "/", translate: false },
      { label: "Academy", href: "/academy", translate: false },
      { label: "Community", href: "/community", translate: false },
      { label: "Business", href: "/business", translate: false },
    ],
  },
  {
    id: "support",
    title: "Hỗ trợ khách hàng",
    links: [
      { label: "Trung tâm trợ giúp", href: "/help" },
      { label: "Chính sách đổi trả", href: "/policy?id=returns" },
      { label: "Liên hệ", href: "/contact" },
    ],
  },
  {
    id: "seller",
    title: "Dành cho người bán",
    links: [
      { label: "Kênh người bán", href: "/seller" },
      { label: "Đăng ký bán hàng", href: "/seller?section=onboarding" },
      { label: "Hướng dẫn bán hàng", href: "/academy?view=courses" },
      { label: "Nhãn xác minh", href: "/trust" },
    ],
  },
  {
    id: "about",
    title: "Về enab",
    links: [
      { label: "Giới thiệu", href: "/about" },
      { label: "Tác động xã hội", href: "/impact" },
      { label: "Chính sách bảo mật", href: "/policy?id=privacy" },
      { label: "Điều khoản sử dụng", href: "/policy?id=terms" },
    ],
  },
];

export default function SiteFooter() {
  const ui = useTranslation();
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  function toggleGroup(id: string) {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <footer className={`sitefoot ${styles.footer}`}>
      <div className={`shell ${styles.inner}`}>
        <div className={styles.grid}>
          <div className={styles.brand}>
            <a
              href="/"
              className={styles.logoLink}
              aria-label={ui("enab. Trang chủ")}
            >
              <img
                src="/reverse-footer.svg"
                alt="enab."
                className={styles.logo}
                width={136}
                height={39}
              />
            </a>
            <p className={styles.description}>
              {ui(
                "Kết nối cơ hội, phát triển kỹ năng và xây dựng sinh kế bền vững.",
              )}
            </p>
            <p className={styles.slogan}>LEARN. CONNECT. EARN.</p>
          </div>

          <div className={styles.columns}>
            {FOOTER_GROUPS.map((group) => {
              const isOpen = Boolean(openGroups[group.id]);
              const panelId = `site-footer-group-${group.id}`;
              return (
                <nav
                  key={group.id}
                  className={styles.column}
                  aria-labelledby={`${panelId}-heading`}
                  data-open={isOpen ? "true" : "false"}
                >
                  <h2 id={`${panelId}-heading`} className={styles.heading}>
                    <span className={styles.headingStatic}>
                      {ui(group.title)}
                    </span>
                    <button
                      type="button"
                      className={styles.accordionTrigger}
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => toggleGroup(group.id)}
                    >
                      <span>{ui(group.title)}</span>
                      <ChevronDown
                        size={18}
                        className={styles.chevron}
                        aria-hidden="true"
                      />
                    </button>
                  </h2>

                  <div id={panelId} className={styles.listWrap}>
                    <ul className={styles.list}>
                      {group.links.map((item) => (
                        <li key={item.href}>
                          <a href={item.href} className={styles.link}>
                            {item.translate === false
                              ? item.label
                              : ui(item.label)}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                </nav>
              );
            })}
          </div>
        </div>

        <div className={styles.bottomBar}>
          <p className={styles.copyright}>
            {ui("© enab. Bảo lưu mọi quyền.")}
          </p>
        </div>
      </div>
    </footer>
  );
}
