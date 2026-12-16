import { remote, type Product } from "@/features/catalog/model";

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
    "Quà tặng",
    "Hộp giấy kraft gồm cốc, sổ và phụ kiện. Có thể yêu cầu thiệp riêng theo từng người nhận.",
    "gift event",
  ],
  [
    "paper",
    "Sổ tay bìa vải",
    "Mộc Studio",
    "Văn phòng phẩm",
    "Sổ ghi chép dùng trong hội thảo hoặc bộ quà nhân viên. Ghi rõ khổ giấy, số trang và yêu cầu in bìa.",
    "office event gift",
  ],
  [
    "bags",
    "Túi vải canvas",
    "Nhà Mây",
    "Thời trang",
    "Túi hai quai bằng vải mộc. Gửi kích thước túi, màu vải và vị trí in để nhà cung cấp kiểm tra mẫu.",
    "event gift wholesale",
  ],
  [
    "basket",
    "Giỏ đan thủ công",
    "Nhà Mây",
    "Thủ công",
    "Giỏ đan có quai dùng để đóng quà hoặc trưng bày. Kích thước và màu sợi có thể thay đổi theo lô.",
    "gift wholesale",
  ],
  [
    "supplies",
    "Khay đựng văn phòng phẩm",
    "Mộc Studio",
    "Văn phòng phẩm",
    "Khay chia ngăn để bút, sổ và giấy ghi chú. Trao đổi kích thước, số ngăn và chất liệu trước khi đặt.",
    "office equipment",
  ],
];
// The reference products are available only in the local procurement demo.
const examples: Product[] = samples.map(
  ([photo, name, shop, category, description]) => ({
    id: "biz-" + photo,
    image: "/business/" + photo + ".webp",
    name,
    shop,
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
    ? sample[5].split(" ").includes(key)
    : need.categories.includes(product.category);
}

export function businessProducts(products: Product[]) {
  return remote ? products : [...examples, ...products];
}
