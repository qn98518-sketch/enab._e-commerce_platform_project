import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { english } from "./english";
import { hasVietnameseDiacritics, translateText } from "./translate";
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

test("translateText handles whitespace, dynamic durations, counts, prefixes and compound phrases", () => {
  assert.equal(translateText("45 phút", english), "45 min");
  assert.equal(translateText("1 giờ 05 phút", english), "1 hr 05 min");
  assert.equal(translateText("12 sản phẩm", english), "12 products");
  assert.equal(translateText("1 gian hàng", english), "1 store");
  assert.equal(translateText("1 mã ưu đãi", english), "1 offer");
  assert.equal(translateText("3 mã ưu đãi", english), "3 offers");
  assert.equal(translateText("NKT", english), "PwD");
  assert.equal(translateText("DN hòa nhập", english), "Inclusive business");
  assert.equal(translateText("Trang 2 / 5", english), "Page 2 / 5");
  assert.equal(
    translateText("Tham gia nhóm Người bán mới trên enab", english),
    "Join group New sellers on enab",
  );
  assert.equal(
    translateText("Báo cáo bài viết", english),
    "Report post",
  );
  assert.equal(
    translateText("  Tất cả nhãn  ", english),
    "  All badges  ",
  );
  assert.equal(
    translateText("Cơ bản · Miễn phí", english),
    "Beginner · Free",
  );
  assert.equal(
    translateText("enab. Marketplace | Mua sắm hòa nhập", english),
    "enab. Marketplace | Inclusive shopping",
  );
});

test("every static ui()/t() Vietnamese literal across apps/web/features has an English translation", () => {
  const featuresRoot = path.resolve(import.meta.dirname, "..");
  const missing: string[] = [];

  function walk(dir: string) {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      const stat = fs.statSync(full);
      if (stat.isDirectory()) {
        walk(full);
      } else if (
        /\.(tsx|ts)$/.test(name) &&
        !/\.test\.ts$/.test(name) &&
        !name.startsWith("english")
      ) {
        const src = fs.readFileSync(full, "utf8");
        const sf = ts.createSourceFile(
          full,
          src,
          ts.ScriptTarget.Latest,
          true,
          full.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
        );
        const visit = (node: ts.Node) => {
          if (
            ts.isCallExpression(node) &&
            ts.isIdentifier(node.expression) &&
            (node.expression.text === "ui" || node.expression.text === "t") &&
            node.arguments.length > 0 &&
            ts.isStringLiteralLike(node.arguments[0])
          ) {
            const key = node.arguments[0].text;
            if (
              hasVietnameseDiacritics(key) &&
              translateText(key, english) === key
            ) {
              missing.push(`${path.relative(featuresRoot, full)}: ${key}`);
            }
          }
          ts.forEachChild(node, visit);
        };
        visit(sf);
      }
    }
  }

  walk(featuresRoot);
  assert.deepEqual(missing, []);
});
