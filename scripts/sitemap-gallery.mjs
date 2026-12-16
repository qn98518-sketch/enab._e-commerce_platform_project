import { readFile, writeFile, access } from "node:fs/promises";
const root = "screenshots/sitemap/";
const pages = JSON.parse(await readFile(root + "pages.json", "utf8"));
const samples = {
  featured: "Danh mục và sản phẩm NKT sản xuất",
  "buy-now": "Mua ngay · Một sản phẩm",
  basket: "Giỏ hàng có sản phẩm",
  paymentForm: "Điền thông tin thanh toán",
  order: "Chi tiết đơn hàng",
  tracking: "Theo dõi vận chuyển",
  rate: "Viết đánh giá",
  rated: "Đánh giá của tôi",
  requestReturn: "Tạo yêu cầu trả hàng",
  returnDetail: "Chi tiết yêu cầu trả hàng",
  compare: "So sánh báo giá và phiếu đặt hàng",
};
for (const [name, title] of Object.entries(samples))
  pages.push({ name, title });
const titles = {
  home: "Trang chủ Marketplace",
  made: "Sản phẩm NKT sản xuất",
  store: "Gian hàng · Giới thiệu",
  reviews: "Gian hàng · Đánh giá",
  business: "Trang chủ Business",
  courses: "Danh mục học liệu",
  checkout: "Thanh toán · Giỏ trống",
  sellerShop: "Thiết lập gian hàng",
  sellerProducts: "Quản lý sản phẩm",
  sellerOrders: "Xử lý đơn hàng",
};
const sections = [
  [
    "02",
    "Khám phá và mua sắm",
    "home featured categories industry headphones search inclusive made owned benefit stories story collections collection offers stores store reviews product",
    "Đối chiếu mẫu Marketplace và ảnh yêu cầu. Bổ sung danh mục ba cấp, nhãn theo phạm vi, câu chuyện có nguồn, bộ sưu tập, ưu đãi và giới thiệu gian hàng.",
  ],
  [
    "03",
    "Tài khoản và đơn hàng",
    "account auth register recover addresses payment privacy preferences cart basket checkout buy-now paymentForm shared orders order tracking rate rated returns requestReturn returnDetail saved following viewed vouchers messages",
    "Đơn hàng, vận chuyển và đổi trả dùng dữ liệu trên trình duyệt. Ảnh chụp từ phiên mới có thể hiển thị trạng thái trống.",
  ],
  [
    "04",
    "Xác minh, hỗ trợ và tác động",
    "trust policy about impact contact help article report tickets",
    "Trung tâm xác minh nêu phạm vi từng nhãn. Báo cáo chuyển đến hàng đợi quản trị trên cùng trình duyệt. Chưa công bố số liệu tác động.",
  ],
  [
    "05–06",
    "Seller Hub",
    "seller onboarding claims sellerShop sellerProducts sellerOrders service finance helper",
    "Hồ sơ, phạm vi đồng thuận, xem trước gian hàng, giao nhận, tài chính và hỗ trợ đều là thao tác thử.",
  ],
  [
    "07",
    "Business",
    "business catalogue rfq compare",
    "Trang Business giữ đầu trang dùng chung. Xem thêm trong bộ ảnh hành trình báo giá để kiểm tra hồ sơ, phản hồi và theo dõi.",
  ],
  [
    "08",
    "Academy và Community",
    "academy courses lesson sessions community board resources",
    "Bài học dạng văn bản, thực hành, đăng ký buổi học, diễn đàn và yêu cầu cố vấn.",
  ],
  [
    "09–10",
    "Quản trị",
    "adminLogin admin adminOrders " +
      pages
        .filter((p) => p.name.startsWith("admin-"))
        .map((p) => p.name)
        .join(" "),
    "Vai trò và quyết định xử lý chỉ mô phỏng trên thiết bị. Mỗi hàng đợi dùng hồ sơ mẫu hoặc yêu cầu tạo trong trình duyệt.",
  ],
];
const esc = (str) =>
  str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const seen = new Set();
const content = sections
  .map(
    ([id, label, items, detail]) =>
      `<section id="s${id}"><h2>${id} · ${label}</h2><p>${detail}</p>${id === "07" ? '<a href="../index.html#business">Xem hành trình báo giá →</a>' : ""}<div class="grid">${items
        .split(" ")
        .map((name) => {
          const p = pages.find((p) => p.name === name);
          if (!p || seen.has(name)) throw Error(name);
          seen.add(name);
          return `<article><a class="screen" href="${name}-1440.jpg"><img loading="lazy" src="${name}-1440.jpg" alt="${esc(titles[name] || p.title)}"></a><h3>${esc(titles[name] || p.title)}</h3><div><a href="${name}-1440.jpg">Máy tính</a><a href="${name}-390.jpg">Điện thoại</a>${p.path ? '<a href="http://127.0.0.1:3000' + esc(p.path) + '">Mở trang ↗</a>' : "<span>Dữ liệu mẫu</span>"}</div></article>`;
        })
        .join("")}</div></section>`,
  )
  .join("");
if (seen.size !== pages.length) throw Error("Thiếu ảnh");
for (const name of seen)
  for (const width of [1440, 390])
    await access(root + name + "-" + width + ".jpg");
await writeFile(
  root + "index.html",
  `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>enab. · Đối chiếu sitemap</title><style>*{box-sizing:border-box}body{margin:0;background:#f5f8f7;color:#102c2a;font:16px/1.55 system-ui,sans-serif}header{background:#00574f;color:white;padding:34px 0}main,header>div{width:min(92%,1250px);margin:auto}h1,h2,h3,p{margin:0 0 12px}h1{font-size:clamp(28px,4vw,42px);letter-spacing:-.03em}h2{font-size:24px}p{max-width:76ch}a{color:#00574f;font-weight:600;text-underline-offset:4px}nav,article div{display:flex;gap:8px 18px;flex-wrap:wrap}nav a{color:white}section{margin:40px 0}.grid,.pair{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));margin-top:18px}article{border:1px solid #c5dad6;background:white;border-radius:12px;overflow:hidden}article h3,article div{margin:14px 16px}article div{font-size:.9rem}img{width:100%;display:block}.screen img{aspect-ratio:1.6;object-fit:cover;object-position:top;border-bottom:1px solid #d8e5e1}figure{margin:0}figcaption{font-weight:600;margin-bottom:10px}a:focus-visible{outline:3px solid #ec9513;outline-offset:3px}</style><header><div><h1>enab. · Đối chiếu sitemap</h1><p>${pages.length} màn hình trên máy tính và điện thoại. Chọn ảnh để xem đầy đủ. Liên kết “Mở trang” dùng máy chủ cục bộ ở cổng 3000.</p><nav>${sections.map(([id, label]) => '<a href="#s' + id + '">' + label + "</a>").join("")}</nav></div></header><main><section><h2>Trang chủ · Giá trị xã hội và enab. Business</h2><div class="pair"><figure><figcaption>Mẫu Marketplace</figcaption><a href="reference.jpg"><img src="reference.jpg" alt="Hai phần trong mẫu"></a></figure><figure><figcaption>Giao diện đã triển khai · <a href="homepage-panels-390.jpg">Điện thoại</a></figcaption><a href="homepage-panels-1440.jpg"><img src="homepage-panels-1440.jpg" alt="Hai phần trên trang chủ"></a></figure></div></section>${content}</main></html>`,
);
