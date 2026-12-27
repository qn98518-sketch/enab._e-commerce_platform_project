import assert from "node:assert/strict";
import test from "node:test";
import { english } from "./english";
import { cell, selectedPanel, sellerTabs } from "../seller/operationsModel";

test("Marketplace and Business navigation and Seller Hub settings have English labels", () => {
  for (const label of [
    "Danh mục",
    "Mua sắm hòa nhập",
    "Câu chuyện",
    "Ưu đãi",
    "Bộ sưu tập",
    "Gian hàng",
    "Danh mục B2B",
    "Nhà cung cấp",
    "Yêu cầu báo giá",
    "Cài đặt",
    ...Object.values(sellerTabs.settings),
  ])
    assert.ok(english.get(label), label);
  assert.equal(english.get("Ngôn ngữ"), "Language");
  const params = new URLSearchParams("shopId=store-A&panel=language");
  assert.equal(selectedPanel("settings", params), "language");
  assert.equal(selectedPanel("settings", new URLSearchParams()), "account");
});

test("translate system values in seller tables and preserve user text", () => {
  const t = (s: string) => english.get(s) ?? s;
  assert.equal(cell("status", "pending", t), t("Chờ xác nhận"));
  assert.equal(cell("enabled", true, t), "Yes");
  assert.equal(cell("title", "Câu chuyện", t), "Câu chuyện");
  assert.equal(cell("status", "pending"), "Chờ xác nhận");
});
test("translate the published story, shopping needs and sample listings", () => {
  for (const label of [
    "Trà hoa cúc mật ong sấy lạnh hộp thiếc 100g",
    "Gian hàng mẫu enab.",
    "Móc khóa Nazarbattu",
    "Đế kê điện thoại & máy tính bảng gỗ sồi tự nhiên",
    "Dây buộc tóc scrunchie nhiều màu",
    "Cành hoa hồng trang trí",
    "Chậu hoa hướng dương trang trí",
    "Kẹp tóc nơ màu hồng",
    "Túi rút Potli họa tiết hoa hồng",
    "Từng sợi cói, một sinh kế",
    "Giữ lửa gốm bằng đôi tay",
    "Mảnh lụa nhỏ, giá trị lớn",
    "Tự chủ, từ một buổi livestream",
    "Anh Đỗ Xuân Hào chọn thử sức với bán hàng trực tuyến để linh hoạt thời gian làm việc và chăm lo cho gia đình.",
    "Làm việc và học tập",
    "Âm thanh và giải trí",
    "Mang theo khi di chuyển",
    "Trang trí nhà cửa",
    "Chăm sóc bản thân",
    "Chọn quà tặng",
  ]) {
    assert.ok(english.get(label), label);
    assert.notEqual(english.get(label), label);
  }
});
