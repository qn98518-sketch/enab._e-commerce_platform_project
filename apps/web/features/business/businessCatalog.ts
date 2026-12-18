import { categoryPath, productCategoryId } from "@/features/catalog/categories";
import { remote, type Product } from "@/features/catalog/model";

const categoryLabels: Record<string, string> = {
  C02: "Làm đẹp",
  C03: "Gia dụng",
  C04: "Công nghệ",
  C05: "Thực phẩm",
  C06: "Văn phòng phẩm",
  "C07-01": "Quà tặng",
  "C07-02": "Thủ công",
  "C07-03": "Quà tặng",
  "C07-04": "Thủ công",
};

export function businessCategory(product: Product) {
  const path = categoryPath(productCategoryId(product));
  if (!path.length) return product.category;
  const [id, name] = path[0];
  return categoryLabels[path[1]?.[0]] || categoryLabels[id] || name;
}

export function supplierId(product: Product) {
  return product.shopId || "legacy-" + product.id;
}

export const needs = [
  {
    key: "gift",
    title: "Quà tặng",
    photo: "gifts.webp",
    categories: ["Quà tặng", "Thủ công", "Thực phẩm", "Làm đẹp"],
  },
  {
    key: "office",
    title: "Văn phòng phẩm",
    photo: "paper.webp",
    categories: ["Văn phòng phẩm"],
  },
  {
    key: "event",
    title: "Sự kiện & hội nghị",
    photo: "event.webp",
    categories: ["Văn phòng phẩm", "Thời trang", "Quà tặng"],
  },
  {
    key: "equipment",
    title: "Thiết bị & vật tư",
    photo: "equipment.jpg",
    categories: ["Công nghệ", "Gia dụng", "Văn phòng phẩm"],
  },
  {
    key: "wholesale",
    title: "Hàng bán lại",
    photo: "wholesale.webp",
    categories: ["Gia dụng", "Thủ công", "Thời trang", "Làm đẹp", "Thực phẩm"],
  },
];
const samples = [
  [
    "gifts",
    "Bộ quà tặng doanh nghiệp",
    "Góc Sống",
    "goc-song",
    "Quà tặng",
    "Hộp giấy kraft gồm cốc, sổ và phụ kiện. Có thể yêu cầu thiệp riêng theo từng người nhận.",
    "gift event",
  ],
  [
    "paper",
    "Sổ tay bìa vải",
    "Mộc Studio",
    "moc-studio",
    "Văn phòng phẩm",
    "Sổ ghi chép dùng trong hội thảo hoặc bộ quà nhân viên. Ghi rõ khổ giấy, số trang và yêu cầu in bìa.",
    "office event gift",
  ],
  [
    "bags",
    "Túi vải canvas",
    "Nhà Mây",
    "nha-may",
    "Thời trang",
    "Túi hai quai bằng vải mộc. Gửi kích thước túi, màu vải và vị trí in để nhà cung cấp kiểm tra mẫu.",
    "event gift wholesale",
  ],
  [
    "basket",
    "Giỏ đan thủ công",
    "Nhà Mây",
    "nha-may",
    "Thủ công",
    "Giỏ đan có quai dùng để đóng quà hoặc trưng bày. Kích thước và màu sợi có thể thay đổi theo lô.",
    "gift wholesale",
  ],
  [
    "supplies",
    "Khay đựng văn phòng phẩm",
    "Mộc Studio",
    "moc-studio",
    "Văn phòng phẩm",
    "Khay chia ngăn để bút, sổ và giấy ghi chú. Trao đổi kích thước, số ngăn và chất liệu trước khi đặt.",
    "office equipment",
  ],
];
// The reference products are available only in the local procurement demo.
const examples: Product[] = samples.map(
  ([photo, name, shop, shopId, category, description]) => ({
    id: "biz-" + photo,
    image: "/business/" + photo + ".webp",
    name,
    shop,
    shopId,
    category,
    description,
    price: 0,
    stock: 0,
    sold: 0,
    rating: 0,
    made: false,
  }),
);
export function matchesNeed(product: Product, key: string) {
  const need = needs.find((n) => n.key === key);
  if (!need) return true;
  const sample = samples.find(([photo]) => product.id === "biz-" + photo);
  return sample
    ? sample[6].split(" ").includes(key)
    : need.categories.includes(businessCategory(product));
}

export function businessProducts(products: Product[]) {
  if (remote) return products;
  const shops = new Map(
    products.map((product) => [supplierId(product), product]),
  );
  return [
    ...examples.map((example) => {
      const shop = shops.get(supplierId(example));
      return shop
        ? {
            ...example,
            shop: shop.shop,
            verified: shop.verified,
            shopStatus: shop.shopStatus,
          }
        : example;
    }),
    ...products,
  ];
}
