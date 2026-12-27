import { useLayoutEffect, useRef } from "react";

// Search terms and live filters should never restart a section animation.
export function useSectionMotion(
  path: string,
  params: URLSearchParams,
  reduced: boolean,
) {
  const key = JSON.stringify([
    path,
    ...[
      "section",
      "view",
      "tab",
      "panel",
      "id",
      "page",
      "categoryId",
      "shopId",
      "step",
    ].map((name) => params.get(name)),
  ]);
  const previous = useRef(key);
  useLayoutEffect(() => {
    if (previous.current === key) return;
    previous.current = key;
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const main = document.getElementById("main");
    if (
      !main ||
      !main.animate ||
      reduced ||
      preference.matches ||
      document.hidden
    )
      return;

    let animation: Animation | undefined;
    const observer = new MutationObserver(reveal);
    function reveal() {
      if (!main || main.querySelector(".route-loading")) return;
      observer.disconnect();
      if (preference.matches || document.body.classList.contains("still"))
        return;
      // Leave persistent navigation, dialogs and focus alone.
      const content =
        main.querySelector<HTMLElement>(
          "#seller-content, [data-admin-content], .pt-shell",
        ) ?? main;
      animation = content.animate([{ opacity: 0.56 }, { opacity: 1 }], {
        duration: 200,
        easing: "cubic-bezier(.2,.7,.2,1)",
        id: "enab-section",
      });
    }
    function cancel() {
      observer.disconnect();
      animation?.cancel();
    }
    if (main.querySelector(".route-loading"))
      observer.observe(main, { subtree: true, childList: true });
    else reveal();
    preference.addEventListener("change", cancel);
    return () => {
      preference.removeEventListener("change", cancel);
      cancel();
    };
  }, [key, reduced]);
}
