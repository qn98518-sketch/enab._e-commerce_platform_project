import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import {
  adminCatalogState,
  adminStockInput,
  adminCategoryInput,
} from "@enab/shared/admin";
import { validate } from "../account";
import { WorkspaceContext, type Client } from "../workspace/context";
import { portalCommand } from "./command";
const manage = "admin.catalog.manage";
export class AdminCatalog {
  constructor(readonly ctx: WorkspaceContext) {}
  async independent(c: Client, actor: string, shop: string) {
    if (
      (
        await c.query(`SELECT id FROM enab.shop WHERE id=$1 AND owner_id=$2`, [
          shop,
          actor,
        ])
      ).rowCount ||
      (
        await c.query(
          `SELECT 1 FROM enab.shop_role WHERE shop_id=$1 AND user_id=$2 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp())`,
          [shop, actor],
        )
      ).rowCount
    )
      throw new ForbiddenException("Cần người xử lý độc lập với gian hàng.");
  }
  state(actor: string, kind: string, id: string, raw: unknown) {
    if (!["products", "skus", "reviews", "categories"].includes(kind))
      throw new NotFoundException("Không có loại quản lý này.");
    const b = validate(adminCatalogState, raw),
      target = this.ctx.id(id);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      return portalCommand(
        c,
        "admin_command",
        actor,
        b.requestKey,
        { method: "catalog-state", kind, id: target, ...b },
        async () => {
          if (kind === "reviews") {
            const r = (
              await c.query(
                `SELECT v.*,i.shop_id,o.status AS order_status FROM enab.review v JOIN enab.order_item i ON i.id=v.item_id JOIN enab.sales_order o ON o.id=v.order_id WHERE v.item_id=$1 FOR UPDATE OF v`,
                [target],
              )
            ).rows[0];
            if (!r) throw new NotFoundException("Không có đánh giá.");
            await this.independent(c, actor, r.shop_id);
            if (r.buyer_id === actor)
              throw new ForbiddenException(
                "Không tự kiểm duyệt đánh giá của mình.",
              );
            if (r.version !== b.revision)
              throw new ConflictException("Đánh giá đã thay đổi.");
            const visibility =
              b.action === "hide"
                ? "hidden"
                : b.action === "restore"
                  ? "public"
                  : null;
            if (
              !visibility ||
              r.visibility === visibility ||
              (visibility === "public" &&
                !["delivered", "completed"].includes(r.order_status))
            )
              throw new ConflictException(
                "Đánh giá hoặc đơn mua không đủ điều kiện.",
              );
            await c.query(
              `UPDATE enab.review SET visibility=$2,version=version+1 WHERE item_id=$1`,
              [target, visibility],
            );
            await this.ctx.audit(
              c,
              actor,
              "review",
              target,
              "admin.review." + visibility,
              { before: r.visibility, after: visibility, reason: b.reason },
            );
            return { id: target, status: visibility };
          }
          if (kind === "categories") {
            const r = (
              await c.query(
                `SELECT * FROM enab.category WHERE id=$1 FOR UPDATE`,
                [target],
              )
            ).rows[0];
            if (!r) throw new NotFoundException("Không có danh mục.");
            if (Number(r.rules?.revision ?? 0) !== b.revision)
              throw new ConflictException("Quy tắc danh mục đã thay đổi.");
            const active =
              b.action === "activate"
                ? true
                : b.action === "lock"
                  ? false
                  : null;
            if (active === null || active === r.active)
              throw new ConflictException("Trạng thái không phù hợp.");
            await c.query(
              `UPDATE enab.category SET active=$2,rules=jsonb_set(rules,'{revision}',to_jsonb($3::int),true) WHERE id=$1`,
              [target, active, Number(r.rules?.revision ?? 0) + 1],
            );
            await this.ctx.audit(
              c,
              actor,
              "category",
              target,
              "admin.category." + (active ? "activate" : "lock"),
              { reason: b.reason },
            );
            return { id: target, active };
          }
          if (kind === "products") {
            const r = (
              await c.query(
                `SELECT * FROM enab.product WHERE id=$1 FOR UPDATE`,
                [target],
              )
            ).rows[0];
            if (!r) throw new NotFoundException("Không có sản phẩm.");
            await this.independent(c, actor, r.shop_id);
            if (r.workspace_revision !== b.revision)
              throw new ConflictException("Sản phẩm đã đổi.");
            const status =
              b.action === "activate"
                ? "live"
                : b.action === "lock"
                  ? "stopped"
                  : null;
            if (!status || r.status === status || r.status === "draft")
              throw new ConflictException(
                "Không kích hoạt sản phẩm chưa từng được duyệt.",
              );
            if (status === "live") {
              const valid = await c.query(
                `SELECT s.id FROM enab.shop s JOIN enab.application a ON a.id=s.application_id JOIN enab.account u ON u.id=s.owner_id WHERE s.id=$1 AND s.status='active' AND a.status='approved' AND u.status='active' AND u.closed_at IS NULL AND (a.subject_type='individual' OR (a.authority_until>=current_date AND a.details->>'scope'='sell')) AND EXISTS(SELECT FROM enab.listing l WHERE l.product_id=$2 AND l.status='approved')`,
                [r.shop_id, r.id],
              );
              if (!valid.rowCount)
                throw new ConflictException(
                  "Gian hàng hoặc bản nội dung chưa đủ điều kiện.",
                );
            }
            await c.query(
              `UPDATE enab.product SET status=$2,workspace_revision=workspace_revision+1 WHERE id=$1`,
              [r.id, status],
            );
            await this.ctx.audit(
              c,
              actor,
              "product",
              r.id,
              "admin.product." + status,
              { reason: b.reason },
            );
            return { id: r.id, status };
          }
          const r = (
            await c.query(`SELECT * FROM enab.sku WHERE id=$1 FOR UPDATE`, [
              target,
            ])
          ).rows[0];
          if (!r) throw new NotFoundException("Không có SKU.");
          await this.independent(c, actor, r.shop_id);
          if (r.active !== b.expectedActive)
            throw new ConflictException("SKU đã thay đổi.");
          const active =
            b.action === "activate" ? true : b.action === "lock" ? false : null;
          if (active === null || active === r.active)
            throw new ConflictException("Thao tác không phù hợp SKU.");
          if (
            active &&
            !(
              await c.query(
                `SELECT p.id FROM enab.product p JOIN enab.shop s ON s.id=p.shop_id WHERE p.id=$1 AND p.status='live' AND s.status='active'`,
                [r.product_id],
              )
            ).rowCount
          )
            throw new ConflictException(
              "Sản phẩm hoặc gian hàng chưa hoạt động.",
            );
          await c.query(
            `UPDATE enab.sku SET active=$2,updated_at=clock_timestamp() WHERE id=$1`,
            [r.id, active],
          );
          await this.ctx.audit(
            c,
            actor,
            "sku",
            r.id,
            "admin.sku." + (active ? "activate" : "lock"),
            { reason: b.reason },
          );
          return { id: r.id, active };
        },
      );
    });
  }
  stock(actor: string, id: string, raw: unknown) {
    const b = validate(adminStockInput, raw),
      target = this.ctx.id(id);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      return portalCommand(
        c,
        "admin_command",
        actor,
        b.requestKey,
        { method: "stock", id: target, ...b },
        async () => {
          const k = (
            await c.query(`SELECT * FROM enab.sku WHERE id=$1 FOR UPDATE`, [
              target,
            ])
          ).rows[0];
          if (!k) throw new NotFoundException("Không có SKU.");
          if (k.stock !== b.expectedStock || k.held !== b.expectedHeld)
            throw new ConflictException(
              "Tồn hoặc lượng giữ chỗ đã đổi, tải lại trước khi chỉnh.",
            );
          if (b.stock < k.held)
            throw new ConflictException("Không giảm tồn dưới lượng đã giữ.");
          if (b.stock === k.stock)
            throw new ConflictException("Tồn mới không thay đổi.");
          await c.query(
            `UPDATE enab.sku SET stock=$2,updated_at=clock_timestamp() WHERE id=$1`,
            [k.id, b.stock],
          );
          await c.query(
            `INSERT INTO enab.inventory_event(sku_id,actor_id,event_key,action,stock_delta,held_delta,reason) VALUES($1,$2,$3,'adjust',$4,0,$5)`,
            [
              k.id,
              actor,
              "admin-stock:" + b.requestKey,
              b.stock - k.stock,
              b.reason,
            ],
          );
          await this.ctx.audit(
            c,
            actor,
            "sku",
            k.id,
            "admin.inventory.adjust",
            { before: k.stock, after: b.stock, held: k.held, reason: b.reason },
          );
          return { id: k.id, stock: b.stock, held: k.held };
        },
      );
    });
  }
  category(actor: string, raw: unknown, id?: string) {
    const b = validate(adminCategoryInput, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      return portalCommand(
        c,
        "admin_command",
        actor,
        b.requestKey,
        { method: "category", id: id ?? null, ...b },
        async () => {
          await c.query(
            `SELECT pg_advisory_xact_lock(hashtextextended('enab-category-tree',0))`,
          );
          const target = id ? this.ctx.id(id) : null,
            old = target
              ? (
                  await c.query(
                    `SELECT * FROM enab.category WHERE id=$1 FOR UPDATE`,
                    [target],
                  )
                ).rows[0]
              : null;
          if (target && !old) throw new NotFoundException("Không có danh mục.");
          if (old && Number(old.rules?.revision ?? 0) !== b.revision)
            throw new ConflictException("Danh mục đã thay đổi.");
          if (b.parentId === target && target)
            throw new ConflictException("Danh mục không tự làm cha.");
          if (b.parentId) {
            if (
              !(
                await c.query(`SELECT id FROM enab.category WHERE id=$1`, [
                  b.parentId,
                ])
              ).rowCount
            )
              throw new NotFoundException("Không có danh mục cha.");
            if (
              target &&
              (
                await c.query(
                  `WITH RECURSIVE ancestors AS(SELECT id,parent_id FROM enab.category WHERE id=$1 UNION SELECT c.id,c.parent_id FROM enab.category c JOIN ancestors a ON c.id=a.parent_id) SELECT 1 FROM ancestors WHERE id=$2`,
                  [b.parentId, target],
                )
              ).rowCount
            )
              throw new ConflictException(
                "Không tạo vòng lặp trong cây danh mục.",
              );
          }
          await c.query(
            `SELECT pg_advisory_xact_lock(hashtextextended($1,0))`,
            ["category:" + String(b.parentId) + ":" + b.name.toLowerCase()],
          );
          if (
            (
              await c.query(
                `SELECT id FROM enab.category WHERE lower(name)=lower($1) AND parent_id IS NOT DISTINCT FROM $2::uuid AND ($3::uuid IS NULL OR id<>$3)`,
                [b.name, b.parentId, target],
              )
            ).rowCount
          )
            throw new ConflictException("Đã có danh mục cùng tên ở cấp này.");
          const rules = {
            revision: Number(old?.rules?.revision ?? 0) + 1,
            origin_evidence_required: b.originEvidenceRequired,
            attributes: b.attributes,
          };
          const r = (
            old
              ? await c.query(
                  `UPDATE enab.category SET name=$2,parent_id=$3,rules=rules||$4::jsonb WHERE id=$1 RETURNING *`,
                  [target, b.name, b.parentId, JSON.stringify(rules)],
                )
              : await c.query(
                  `INSERT INTO enab.category(name,parent_id,active,rules) VALUES($1,$2,false,$3) RETURNING *`,
                  [b.name, b.parentId, JSON.stringify(rules)],
                )
          ).rows[0];
          await this.ctx.audit(
            c,
            actor,
            "category",
            r.id,
            "admin.category.save",
            { reason: b.reason, revision: rules.revision },
          );
          return r;
        },
      );
    });
  }
}
