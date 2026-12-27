import { Fragment } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "@/features/language/LanguageProvider";
import { pageHref } from "./productPages";
import styles from "./product-pagination.module.css";

export default function ProductPagination({
  path,
  params,
  heading,
  page,
  pages,
}: {
  path: "/inclusive" | "/offers";
  params: URLSearchParams;
  heading: string;
  page: number;
  pages: number;
}) {
  const ui = useTranslation();
  if (pages < 2) return null;
  const link = (n: number) => ({
    href: pageHref(path, params, n),
    "data-product-heading": heading,
  });
  const numbers = Array.from({ length: pages }, (_, i) => i + 1).filter(
    (n) => pages <= 7 || n === 1 || n === pages || Math.abs(page - n) <= 1,
  );
  return (
    <nav
      className={`pages ${styles.pager}`}
      aria-label={ui("Phân trang sản phẩm")}
    >
      {page > 1 && (
        <a {...link(page - 1)} rel="prev" aria-label={ui("Trang trước")}>
          <ChevronLeft size={18} aria-hidden="true" />
        </a>
      )}
      {numbers.map((n, i) => (
        <Fragment key={n}>
          {i > 0 && n > numbers[i - 1] + 1 && <span aria-hidden="true">…</span>}
          {n === page ? (
            <span aria-current="page">{n}</span>
          ) : (
            <a {...link(n)}>{n}</a>
          )}
        </Fragment>
      ))}
      {page < pages && (
        <a {...link(page + 1)} rel="next" aria-label={ui("Trang sau")}>
          <ChevronRight size={18} aria-hidden="true" />
        </a>
      )}
    </nav>
  );
}
