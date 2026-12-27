import { useTranslation } from "@/features/language/LanguageProvider";
import { VerificationCenter } from "@/features/verification/PublicVerification";
const labels = [
  [
    "seller",
    "Người bán đã xác minh",
    "Kiểm tra danh tính, tư cách tham gia và quyền bán của người bán hoặc người đại diện. Nhãn này không bảo đảm chất lượng sản phẩm.",
    "/stores",
  ],
  [
    "made",
    "NKT sản xuất",
    "Người khuyết tật tham gia làm ra sản phẩm cụ thể. Phạm vi chỉ gồm mã sản phẩm được xác minh, không bao gồm mọi mặt hàng của gian hàng.",
    "/products?made=1",
  ],
  [
    "owned",
    "NKT làm chủ",
    "Người khuyết tật sở hữu và điều hành hoạt động kinh doanh. Hàng hóa có thể được phân phối từ nguồn khác.",
    "/inclusive/owned",
  ],
  [
    "benefiting",
    "Doanh nghiệp Vì NKT",
    "Doanh nghiệp có cơ chế tạo lợi ích kinh tế cho người khuyết tật. Nhãn không xác nhận khoản đóng góp trên từng đơn hàng.",
    "/inclusive/benefiting",
  ],
  [
    "inclusive",
    "Doanh nghiệp hòa nhập",
    "Có ít nhất một hồ sơ về quyền sở hữu hoặc lợi ích kinh tế đã được xem xét. Việc công khai thông tin cần có sự đồng thuận.",
    "/inclusive",
  ],
];
const policies = [
  [
    "buy",
    "Mua hàng",
    "Kiểm tra người bán, phân loại, số lượng, giá và thông tin nhận hàng trước khi xác nhận. Đơn trong bản trải nghiệm không phát sinh thanh toán thật.",
    "/cart",
  ],
  [
    "shipping",
    "Vận chuyển",
    "Xem tiến độ tại Đơn hàng của tôi. Khi giao hàng gặp sự cố, ghi lại mã đơn và liên hệ hỗ trợ để kiểm tra.",
    "/orders",
  ],
  [
    "returns",
    "Đổi trả và hoàn tiền",
    "Mở chi tiết đơn hàng, chọn sản phẩm cần trả và mô tả lý do. Theo dõi yêu cầu trong tài khoản. Không có khoản hoàn tiền thật trong bản mẫu.",
    "/account?view=returns",
  ],
  [
    "protection",
    "Bảo vệ người mua",
    "Giữ thông tin trao đổi trong tin nhắn. Không chia sẻ mật khẩu hay mã xác thực. Báo cáo khi sản phẩm hoặc thông tin khác mô tả.",
    "/help?view=new",
  ],
  [
    "terms",
    "Điều khoản sử dụng",
    "Sử dụng thông tin minh họa khi thử nghiệm. Không đăng dữ liệu riêng tư của người khác. Các yêu cầu và quyết định trên bản mẫu không tạo cam kết giao dịch.",
    "/help",
  ],
  [
    "privacy",
    "Quyền riêng tư",
    "Dữ liệu trải nghiệm được lưu trong trình duyệt trên thiết bị này. Không nhập thông tin nhạy cảm. Bạn có thể xóa dữ liệu trang web trong cài đặt trình duyệt.",
    "/account?view=privacy",
  ],
  [
    "accessibility",
    "Khả năng tiếp cận",
    "Dùng phím Tab để di chuyển và Enter để chọn. Trong mục Trợ năng, bạn có thể phóng to chữ, tăng tương phản hoặc giảm chuyển động. Hãy báo cho chúng tôi nếu bạn gặp khó khăn.",
    "/help?view=new",
  ],
];
export default function Information({
  path,
  id,
}: {
  path: string;
  id: string;
}) {
  const ui = useTranslation();
  if (path === "/trust")
    return <VerificationCenter params={new URLSearchParams({ id })} />;
  const trust = path === "/trust",
    entries = trust ? labels : policies;
  const title = (
    {
      "/trust": "Trung tâm xác minh",
      "/policy": "Chính sách mua hàng",
      "/about": "Về enab.",
      "/contact": "Liên hệ và hợp tác",
      "/impact": "Tác động xã hội",
    } as Record<string, string>
  )[path];
  const current = entries.find((x) => x[0] === id);
  return (
    <div className="shell browse">
      <nav className="crumb" aria-label={ui("Đường dẫn")}>
        <a href="/">{ui("Trang chủ")}</a> / {ui(title)}
      </nav>
      <h1>{ui(title)}</h1>
      {trust || path === "/policy" ? (
        <>
          <p>
            {trust
              ? ui("NKT là người khuyết tật. Các nhãn dưới đây là ví dụ minh họa. Việc công khai thông tin là tự nguyện.")
              : ui("Hướng dẫn dành cho người dùng bản trải nghiệm.")}
          </p>
          <nav className="ds-rail" aria-label={ui(title)}>
            {entries.map(([key, name]) => (
              <a
                key={key}
                href={path + "?id=" + key}
                aria-current={id === key ? "page" : undefined}
              >
                {ui(name)}
              </a>
            ))}
          </nav>
          {(current ? [current] : entries).map(([key, name, body, href]) => (
            <section key={key} className="ds-review">
              <h2>{ui(name)}</h2>
              <p>{ui(body)}</p>
              <a className="ds-link" href={href}>
                {trust ? ui("Khám phá trên Marketplace") : ui("Mở mục liên quan")}
              </a>
            </section>
          ))}
          {trust && (
            <div className="ds-review">
              <h2>{ui("Thông tin chưa chính xác?")}</h2>
              <p>
                {ui("Cho biết tên gian hàng hoặc mã sản phẩm và nhãn cần kiểm tra. Không gửi giấy tờ cá nhân.")}
              </p>
              <a className="cta" href="/help?view=new&topic=verification">
                {ui("Báo cáo thông tin xác minh sai")}
              </a>
            </div>
          )}
        </>
      ) : path === "/impact" ? (
        <section className="ds-article">
          <h2>{ui("Phương pháp đo lường")}</h2>
          <p>
            {ui("Chưa có dữ liệu tác động đã kiểm chứng để công bố. Các chỉ số dưới đây mô tả cách dự kiến đo lường khi có giao dịch thực.")}
          </p>
          <h2>{ui("Cơ hội kinh doanh")}</h2>
          <p>
            {ui("Đếm người bán có giao dịch hoàn tất trong kỳ. Mỗi người chỉ được tính một lần, kể cả khi có nhiều đơn hàng.")}
          </p>
          <h2>{ui("Sản phẩm được bán")}</h2>
          <p>
            {ui("Đối chiếu sản phẩm đã giao với số lượng hoàn trả. Chỉ phân loại sản phẩm NKT sản xuất khi có hồ sơ xác minh cho đúng mã hàng.")}
          </p>
          <h2>{ui("Thu nhập người bán")}</h2>
          <p>
            {ui("Đối chiếu tiền thực nhận sau phí, hoàn tiền và các khoản khấu trừ. Cần biết chi phí sản xuất trước khi ước tính thu nhập. Dữ liệu cá nhân chỉ được sử dụng khi có sự đồng thuận.")}
          </p>
          <a href="/trust" className="cta">
            {ui("Tìm hiểu các nhãn xác minh")}
          </a>
        </section>
      ) : (
        <section className="ds-article">
          {path === "/contact" ? (
            <>
              <h2>{ui("Đề xuất hợp tác")}</h2>
              <p>
                {ui("Giới thiệu tổ chức và nhu cầu đào tạo, cung ứng hoặc hỗ trợ người bán trong biểu mẫu. Yêu cầu mẫu chỉ lưu trên thiết bị này.")}
              </p>
              <div className="ds-row">
                <a href="/help?view=new" className="cta">
                  {ui("Gửi yêu cầu hỗ trợ")}
                </a>
                <a href="/business?view=new" className="cta outline">
                  {ui("Yêu cầu báo giá")}
                </a>
              </div>
            </>
          ) : (
            <>
              <h2>{ui("Học tập, kết nối và kinh doanh")}</h2>
              <p>
                {ui("enab. kết nối người bán khuyết tật với người mua và doanh nghiệp. Người bán có thể học kỹ năng tại Academy, tìm cố vấn ở Community và giới thiệu sản phẩm trên Marketplace.")}
              </p>
              <div className="ds-row">
                <a className="ds-link" href="/impact">
                  {ui("Cách đo tác động xã hội")}
                </a>
                <a className="ds-link" href="/contact">
                  {ui("Liên hệ và hợp tác")}
                </a>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
