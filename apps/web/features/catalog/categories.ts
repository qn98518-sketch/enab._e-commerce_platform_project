import { type Product, remote } from "./model";
import roots from "@/features/catalog/data/taxonomy.json";
import codes from "@/features/catalog/data/mapping.json";

export type CategoryNode = [
  id: string,
  name: string,
  children: CategoryNode[],
  active?: boolean,
];

function activeBranches(branches: CategoryNode[]): CategoryNode[] {
  return branches.flatMap(([id, name, children, active]) =>
    active === false ? [] : [[id, name, activeBranches(children)]],
  );
}

export const categoryTree = activeBranches(roots as CategoryNode[]);
const paths = new Map<string, CategoryNode[]>();

function indexBranches(branches: CategoryNode[], parents: CategoryNode[]) {
  for (const node of branches) {
    const path = [...parents, node];
    paths.set(node[0], path);
    indexBranches(node[2], path);
  }
}

indexBranches(categoryTree, []);

export const categoryPath = (id: string) => paths.get(id) ?? [];
export const categoryNode = (id: string) => paths.get(id)?.at(-1);
export const categoryNodes = [...paths.values()].map((path) => path.at(-1)!);
export const categoryHref = (id: string) =>
  "/category?" + new URLSearchParams({ categoryId: id });

const legacyCategoryIds: Record<string, string> = {
  "Thủ công": "C07-02",
  "Quà tặng": "C07-01",
  "Văn phòng phẩm": "C06",
  "Thời trang": "C01",
  "Làm đẹp": "C02",
  "Gia dụng": "C03",
  "Công nghệ": "C04",
  "Thực phẩm": "C05",
};

export function productCategoryId(p: Product) {
  if (p.categoryId !== undefined) return p.categoryId;
  if (!remote && /^\d+$/.test(p.id)) {
    const code = codes[Number(p.id)];
    if (code) return code;
  }
  return legacyCategoryIds[p.category] ?? "";
}

export function hasActiveCategory(p: Product) {
  return paths.has(productCategoryId(p));
}

export function belongsToCategory(p: Product, id: string) {
  return categoryPath(productCategoryId(p)).some(
    ([ancestor]) => ancestor === id,
  );
}

export function marketplaceCategoryId(name: string) {
  return legacyCategoryIds[name] ?? "";
}

// Broad industry choices use the same active taxonomy and legacy aliases as Marketplace.
export const marketplaceIndustries = categoryNodes.filter(
  ([id]) =>
    categoryPath(id).length === 1 ||
    Object.values(legacyCategoryIds).includes(id),
);
