import { useTranslation } from "@/features/language/LanguageProvider";

export default function RouteLoading() {
  const ui = useTranslation();
  return (
    <div className="shell route-loading" role="status">
      <span>{ui("Đang tải…")}</span>
      <div aria-hidden="true" />
    </div>
  );
}
