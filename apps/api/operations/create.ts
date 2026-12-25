import { BadRequestException } from "@nestjs/common";
import type { PoolClient } from "pg";
import { z } from "zod";
export const createFields: Record<string, string[]> = {
  products: ["Tên sản phẩm", "Mã gian hàng", "Mã danh mục", "Mô tả"],
  variants: [
    "Mã sản phẩm",
    "Mã SKU",
    "Biến thể",
    "Đơn vị",
    "Giá lẻ",
    "Tồn thực",
  ],
  taxonomy: ["Tên danh mục", "Mã danh mục cha (nhập - nếu không có)"],
  tickets: ["Mã người gửi", "Chủ đề", "Nội dung"],
  vouchers: [
    "Tên chương trình",
    "Mã voucher",
    "Giảm giá (%)",
    "Giảm tối đa (VND)",
    "Ngày bắt đầu (YYYY-MM-DD)",
    "Ngày kết thúc (YYYY-MM-DD)",
  ],
};
export async function create(
  client: PoolClient,
  screen: string,
  id: string,
  f: string[],
) {
  const uuid = z.string().uuid(),
    text = z.string().trim().min(1).max(500);
  const amount = z.string().regex(/^\d{1,12}$/);
  if (f.length !== createFields[screen].length) throw new BadRequestException();
  switch (screen) {
    case "products": {
      const [title, shop, category, description] = z
        .tuple([text, uuid, uuid, text])
        .parse(f);
      const row = await client.query(
        "insert into enab.product(id,shop_id,category_id) select $1,s.id,c.id from enab.shop s cross join enab.category c where s.id=$2 and c.id=$3 and c.active and s.status='active'",
        [id, shop, category],
      );
      if (!row.rowCount) throw new BadRequestException();
      await client.query(
        "insert into enab.listing(product_id,version,title,description) values($1,1,$2,$3)",
        [id, title, description],
      );
      return "Bản nháp";
    }
    case "variants": {
      const args = z
        .tuple([uuid, text, text, text, amount, z.string().regex(/^\d{1,8}$/)])
        .parse(f);
      const row = await client.query(
        "insert into enab.sku(id,product_id,shop_id,code,variant,unit,price,stock,active) select $1,id,shop_id,$3,$4,$5,$6,$7,false from enab.product where id=$2",
        [id, ...args],
      );
      if (!row.rowCount) throw new BadRequestException();
      return "Tạm khóa";
    }
    case "taxonomy": {
      const [name, parent] = z
        .tuple([text, z.union([uuid, z.literal("-")])])
        .parse(f);
      await client.query(
        "insert into enab.category(id,name,parent_id,active) values($1,$2,$3,false)",
        [id, name, parent === "-" ? null : parent],
      );
      return "Tạm khóa";
    }
    case "tickets": {
      const args = z.tuple([uuid, text, text]).parse(f);
      await client.query(
        "insert into enab.ticket(id,requester_id,topic,detail,status) values($1,$2,$3,$4,'open')",
        [id, ...args],
      );
      return "Chờ xử lý";
    }
    case "vouchers": {
      const args = z
        .tuple([
          text,
          z.string().regex(/^[A-Z0-9_-]{2,40}$/),
          z.coerce.number().int().min(1).max(100),
          amount,
          z.iso.date(),
          z.iso.date(),
        ])
        .parse(f);
      if (args[4] >= args[5]) throw new BadRequestException();
      await client.query(
        "insert into enab.voucher(id,title,code,percent_off,max_discount,starts_at,ends_at) values($1,$2,$3,$4,$5,$6,$7)",
        [id, ...args],
      );
      return "Bản nháp";
    }
    default:
      throw new BadRequestException();
  }
}
