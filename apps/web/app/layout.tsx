import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "@fontsource/be-vietnam-pro/800.css";
import "@/styles/styles.css";
import "@/styles/motion.css";
import type { ReactNode } from "react";
import { LanguageProvider } from "@/features/language/LanguageProvider";
export const metadata = {
  title: "enab. Marketplace | Mua sắm hòa nhập",
  description:
    "Khám phá sản phẩm, gian hàng và những câu chuyện làm nghề trên enab.",
  icons: { icon: "/favicon.svg", apple: "/apple-touch-icon.png" },
  manifest: "/manifest.webmanifest",
};
export const viewport = { themeColor: "#00574F" };
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
