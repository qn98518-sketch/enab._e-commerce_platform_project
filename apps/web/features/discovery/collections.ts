import { useEffect, useState } from "react";
import { useManagedContent } from "@/features/cms/useManagedContent";
import { remote, type Product } from "@/features/catalog/model";

type Collection = {
  id: string;
  title: string;
  legacyCategory: string;
  image: string;
  productIds: readonly string[];
  shopIds?: readonly string[];
  startsAt: string;
  endsAt: string | null;
};

// The frontend demo has no editorial calendar feed yet.
const demoWindow = {
  startsAt: "2026-01-01T00:00:00+07:00",
  endsAt: "2028-01-01T00:00:00+07:00",
};
const catalog: Collection[] = [
  {
    id: "tech",
    title: "Góc công nghệ",
    legacyCategory: "Công nghệ",
    image: "/tech.jpg",
    productIds: ["0", "9", "14", "21", "29", "30", "31", "32"],
    ...demoWindow,
  },
  {
    id: "home",
    title: "Nhà đẹp, sống tiện nghi",
    legacyCategory: "Gia dụng",
    image: "/home.jpg",
    productIds: ["2", "6", "15", "22", "26"],
    ...demoWindow,
  },
  {
    id: "fashion",
    title: "Phong cách hằng ngày",
    legacyCategory: "Thời trang",
    image: "/fashion.jpg",
    productIds: ["4", "8", "16", "24"],
    ...demoWindow,
  },
  {
    id: "craft",
    title: "Thủ công & mỹ nghệ",
    legacyCategory: "Thủ công",
    image: "/craft.jpg",
    productIds: ["1", "5", "10", "12", "20"],
    ...demoWindow,
  },
  {
    id: "beauty",
    title: "Chăm sóc bản thân",
    legacyCategory: "Làm đẹp",
    image: "/beauty.jpg",
    productIds: ["3", "11", "18", "23"],
    ...demoWindow,
  },
  {
    id: "office",
    title: "Góc làm việc",
    legacyCategory: "Văn phòng phẩm",
    image: "/office.jpg",
    productIds: ["13", "27"],
    ...demoWindow,
  },
  {
    id: "gift",
    title: "Quà tặng tinh tế",
    legacyCategory: "Quà tặng",
    image: "/gift.jpg",
    productIds: ["7", "17", "19", "25"],
    ...demoWindow,
  },
  {
    id: "food",
    title: "Bữa ăn & không gian bếp",
    legacyCategory: "Thực phẩm",
    image: "/food.jpg",
    productIds: ["28"],
    ...demoWindow,
  },
  {
    id: "holiday",
    title: "Quà tặng cuối năm",
    legacyCategory: "",
    image: "/gift.jpg",
    productIds: ["7", "17"],
    startsAt: "2026-12-24T00:00:00+07:00",
    endsAt: "2027-01-01T00:00:00+07:00",
  },
];

export function publicCollections(now = Date.now()) {
  return remote
    ? []
    : catalog.filter(
        (collection) =>
          Date.parse(collection.startsAt) <= now &&
          (!collection.endsAt || now < Date.parse(collection.endsAt)),
      );
}

export function usePublicCollections(enabled = true) {
  const feed = useManagedContent("collection", "marketplace", enabled);
  const [now, setNow] = useState<number>();
  useEffect(() => {
    if (!enabled || remote) return;
    let timer: number | undefined;
    function refresh() {
      window.clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      const next = catalog
        .flatMap(({ startsAt, endsAt }) => [
          Date.parse(startsAt),
          endsAt ? Date.parse(endsAt) : NaN,
        ])
        .filter((time) => time > current);
      if (next.length) {
        timer = window.setTimeout(
          refresh,
          Math.min(24 * 60 * 60 * 1000, Math.min(...next) - current),
        );
      }
    }
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled]);
  const items: Collection[] | undefined = remote
    ? feed.loading
      ? undefined
      : feed.items.map((entry): Collection => ({
          id: entry.slug,
          title: entry.title,
          legacyCategory: "",
          image: entry.data.image,
          productIds: entry.data.skuIds,
          shopIds: entry.data.shopIds,
          startsAt: entry.publishedAt,
          endsAt: entry.endsAt,
        }))
    : now === undefined
      ? undefined
      : publicCollections(now);
  return {
    items,
    error: feed.error,
    loading: remote ? feed.loading : now === undefined,
  };
}

export function collectionProducts(
  collection: Collection,
  products: Product[],
) {
  const available = new Map(
    products
      .filter((p) => !p.discontinued)
      .flatMap((p): [string, Product][] => [
        [p.id, p],
        ...(p.skuId ? [[p.skuId, p] as [string, Product]] : []),
      ]),
  );
  const selected = collection.productIds.flatMap((id) => {
    const product = available.get(id);
    return product ? [product] : [];
  });
  const ids = new Set(selected.map((p) => p.id));
  return [
    ...selected,
    ...products.filter(
      (p) =>
        !p.discontinued &&
        p.shopId &&
        collection.shopIds?.includes(p.shopId) &&
        !ids.has(p.id),
    ),
  ];
}
