"use client";

import type { DemoRole } from "./demoSession";

export default function DemoSignIn({
  signIn,
  destination,
}: {
  signIn: (role: DemoRole) => void;
  destination: string;
}) {
  if (process.env.NODE_ENV !== "development") {
    return (
      <section className="shell surface blank" role="status">
        <h1>Đăng nhập chưa khả dụng</h1>
        <p>Chức năng tài khoản đang được phát triển.</p>
        <a className="cta" href="/">Tiếp tục xem sản phẩm</a>
      </section>
    );
  }
  return (
    <section className="shell surface blank">
      <h1>Đăng nhập thử nghiệm</h1>
      <p>
        Chọn một vai trò để dùng bản thử nghiệm trên thiết bị này. Đây không
        phải tài khoản thật; vui lòng chỉ dùng dữ liệu giả lập.
      </p>
      {destination && <p>Sau khi đăng nhập, bạn sẽ trở lại trang vừa xem.</p>}
      <div className="demo-signin-actions">
        <button className="cta" onClick={() => signIn("buyer")}>Người mua thử nghiệm</button>
        <button className="cta" onClick={() => signIn("seller")}>Người bán thử nghiệm</button>
        <button className="cta" onClick={() => signIn("reviewer")}>Người duyệt thử nghiệm</button>
        <button className="cta" onClick={() => signIn("policy-owner")}>Người quản lý chính sách thử nghiệm</button>
      </div>
    </section>
  );
}
