import { remote, type Product } from "@/features/catalog/model";

export const shoppingNeeds = [
  { id: "work-study", label: "Làm việc và học tập", image: "work-study" },
  { id: "listen-play", label: "Âm thanh và giải trí", image: "tech" },
  { id: "on-the-go", label: "Mang theo khi di chuyển", image: "fashion" },
  { id: "decorate-home", label: "Trang trí nhà cửa", image: "home" },
  { id: "self-care", label: "Chăm sóc bản thân", image: "beauty" },
  { id: "gifting", label: "Chọn quà tặng", image: "gift" },
];

// Curated prototype tags for individual SKUs. API tags take precedence,
// including an explicitly empty list.
const demoMembers: Record<string, string[]> = {
  "work-study": ["0", "13", "14", "21", "27", "71", "73", "76"],
  "listen-play": ["25", "29", "30", "31", "32", "33", "34", "58", "66", "72"],
  "on-the-go": ["1", "9", "16", "24", "35", "36", "43", "47", "59", "70", "74"],
  "decorate-home": ["6", "10", "20", "22"],
  "self-care": ["3", "11", "18", "23"],
  gifting: ["5", "7", "12", "17", "19", "25", "28"],
};

export function matchesNeed(p: Product, id: string) {
  if (!shoppingNeeds.some((need) => need.id === id)) return false;
  if (p.needTags !== undefined) return p.needTags.includes(id);
  return !remote && (demoMembers[id]?.includes(p.id) ?? false);
}

export function availableNeeds(products: Product[]) {
  return shoppingNeeds.filter(({ id }) =>
    products.some((p) => matchesNeed(p, id)),
  );
}

export function needHref(base: string, id: string) {
  const [path, query] = base.split("?");
  const params = new URLSearchParams(query);
  if (id) {
    if (!params.has("need") && params.has("page")) {
      params.set("needPage", params.get("page")!);
    }
    params.delete("page");
    params.set("need", id);
  } else {
    params.delete("need");
    params.delete("page");
    const priorPage = params.get("needPage");
    if (priorPage) params.set("page", priorPage);
    params.delete("needPage");
  }
  return params.size ? path + "?" + params : path;
}
