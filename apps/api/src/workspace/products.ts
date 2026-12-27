// Product draft/publication workflow adapted from vu-lam; enab listing/SKU snapshots.
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import { z } from "zod";
import { productFields, revision } from "@enab/shared/workspace";
import { validate } from "../account";
import { WorkspaceContext, type Client } from "./context";
import { WorkspaceFiles } from "./files";
import {listingReviewScope} from "./review-scope";
const defaults = {
  name: "",
  category: "",
  businessNeeds: [],
  description: "",
  image: "",
  alt: "",
  sku: "",
  price: 0,
  stock: 0,
  madeToOrderCapacity: 0,
  origin: "",
  attributes: {},
  originEvidenceIds: [],
};
export class WorkspaceProducts {
  private files: WorkspaceFiles;
  constructor(private ctx: WorkspaceContext) {
    this.files = new WorkspaceFiles(ctx);
  }
  async locked(c: Client, actor: string, id: unknown, review = false) {
    const p = (
      await c.query(
        "SELECT p.*,s.owner_id,s.status AS shop_status FROM enab.product p JOIN enab.shop s ON s.id=p.shop_id WHERE p.id=$1 FOR UPDATE OF p",
        [this.ctx.id(id)],
      )
    ).rows[0];
    if (
      !p ||
      !(
        (await this.ctx.permission(c, actor, "catalog.edit", p.shop_id)) ||
        (review && (await this.ctx.permission(c, actor, "listing.review")))
      )
    )
      throw new NotFoundException("Không tìm thấy sản phẩm được phép xem.");
    if (!review) await this.ctx.shop(c, actor, p.shop_id, "catalog.edit");
    return p;
  }
  async latest(c: Client, id: string) {
    const l = (
      await c.query(
        "SELECT * FROM enab.listing WHERE product_id=$1 ORDER BY version DESC LIMIT 1 FOR UPDATE",
        [id],
      )
    ).rows[0];
    if (!l) throw new NotFoundException("Không tìm thấy bản nháp.");
    return l;
  }
  async data(c: Client, p: Record<string, any>, l: Record<string, any>) {
    // Older approved listings may store only businessNeeds. Keep explicitly
    // saved values (including empty strings and zero) over the listing and SKU.
    if (productFields.safeParse(l.draft_data).success && (l.status!=="approved" || l.draft_data.gallery)) return l.draft_data;
    const partial = Object.fromEntries(
      Object.entries(l.draft_data ?? {}).filter(([, value]) => value != null),
    );
    const k = (
        await c.query(
          "SELECT * FROM enab.sku WHERE product_id=$1 ORDER BY id LIMIT 1",
          [p.id],
        )
      ).rows[0],
      g = (
        await c.query("SELECT name FROM enab.category WHERE id=$1", [
          p.category_id,
        ])
      ).rows[0],
      image = (
        await c.query(
          "SELECT object_key,alt FROM enab.listing_image WHERE listing_id=$1 ORDER BY position LIMIT 12",
          [l.id],
        )
      ).rows;
    return {
      ...defaults,
      name: l.title ?? "",
      description: l.description ?? "",
      origin: l.origin ?? "",
      category: g?.name ?? "",
      sku: k?.code ?? "",
      price: Number(k?.price ?? 0),
      stock: k?.stock ?? 0,
      madeToOrderCapacity: k?.capacity ?? 0,
      image: k?.image_key ?? image[0]?.object_key ?? "",
      alt: k?.image_alt ?? image[0]?.alt ?? "",
      ...(k?.variant ? {variant:k.variant}:{}),
      ...(image.length>1?{gallery:image.slice(1).map(row=>({image:row.object_key,alt:row.alt}))}:{}),
      attributes: l.attributes ?? {},
      ...partial,
    };
  }
  async dto(c: Client, p: Record<string, any>, l: Record<string, any>) {
    return {
      id: p.id,
      listing_id: l.id,
      status: l.status,
      version: l.version,
      assistance_pending:
        l.assistance_revision !== l.assistance_reviewed_revision,
      revision: p.workspace_revision,
      editor_step: l.step + 1,
      updated_at: l.updated_at,
      data: await this.data(c, p, l),
    };
  }
  list(actor: string, shopId: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const s = await this.ctx.shop(c, actor, shopId, "catalog.edit");
      return (
        await c.query(
          `SELECT p.id,l.version,l.status,l.reason,
 (SELECT jsonb_agg(jsonb_build_object('sku',sk.code,'stock',sk.stock,'held',sk.held,'price',sk.price,
 'variant',sk.variant,'active',sk.active,'capacity',sk.capacity,'productId',coalesce(sk.legacy_id,sk.id::text),
 'offer',(SELECT jsonb_build_object('status',o.status,'price',o.price,'moq',o.moq,'enabled',g.status IN ('active','pilot') AND g.expires_at>now() AND pol.status='active')
 FROM enab.b2b_offer o JOIN enab.b2b_grant g ON g.id=o.grant_id JOIN enab.b2b_policy pol ON pol.id=g.policy_id
 WHERE o.sku_id=sk.id AND o.shop_id=p.shop_id ORDER BY (o.status='approved') DESC,o.updated_at DESC LIMIT 1))
 ORDER BY sk.code) FROM enab.sku sk WHERE sk.product_id=p.id) AS skus,
 (l.assistance_revision<>l.assistance_reviewed_revision) AS assistance_pending,l.id AS listing_id,p.workspace_revision AS revision,l.step+1 AS editor_step,l.updated_at,jsonb_build_object('name',coalesce(l.title,''),'description',coalesce(l.description,''),'origin',coalesce(l.origin,''),'category',g.name,'sku',coalesce(k.code,''),'price',coalesce(k.price,0),'stock',coalesce(k.stock,0),'madeToOrderCapacity',coalesce(k.capacity,0),'image',coalesce(k.image_key,i.object_key,''),'alt',coalesce(k.image_alt,i.alt,''),'variant',coalesce(k.variant,''),'gallery',coalesce((SELECT jsonb_agg(jsonb_build_object('image',ii.object_key,'alt',ii.alt) ORDER BY ii.position) FROM enab.listing_image ii WHERE ii.listing_id=l.id AND ii.position>0),'[]'::jsonb),'attributes',l.attributes,'originEvidenceIds','[]'::jsonb) || coalesce(jsonb_strip_nulls(l.draft_data),'{}'::jsonb) AS data FROM enab.product p JOIN LATERAL(SELECT * FROM enab.listing WHERE product_id=p.id ORDER BY version DESC LIMIT 1)l ON true JOIN enab.category g ON g.id=p.category_id LEFT JOIN LATERAL(SELECT * FROM enab.sku WHERE product_id=p.id ORDER BY id LIMIT 1)k ON true LEFT JOIN enab.listing_image i ON i.listing_id=l.id AND i.position=0 WHERE p.shop_id=$1 ORDER BY l.updated_at DESC,p.id LIMIT 200`,
          [s.id],
        )
      ).rows;
    });
  }
  create(actor: string, shopId: unknown, raw: unknown) {
    const payload = validate(
        z.object({ requestKey: z.uuid(), data: productFields }).strict(),
        raw,
      ),
      d = payload.data;
    const hash = createHash("sha256").update(JSON.stringify(d)).digest("hex");
    return this.ctx.tx(actor, async (c) => {
      const s = await this.ctx.shop(c, actor, shopId, "catalog.edit");
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        s.id + payload.requestKey,
      ]);
      const previous = (
        await c.query(
          "SELECT * FROM enab.product WHERE shop_id=$1 AND workspace_request_key=$2",
          [s.id, payload.requestKey],
        )
      ).rows[0];
      if (previous) {
        if (previous.workspace_request_hash !== hash)
          throw new ConflictException("Mã tạo nháp đã dùng cho nội dung khác.");
        return this.dto(c, previous, await this.latest(c, previous.id));
      }

      const category = (
        await c.query(
          "SELECT id FROM enab.category WHERE active=true ORDER BY id LIMIT 1",
        )
      ).rows[0];
      if (!category) throw new ConflictException("Chưa cấu hình danh mục.");
      const p = (
        await c.query(
          "INSERT INTO enab.product(shop_id,category_id,workspace_request_key,workspace_request_hash) VALUES($1,$2,$3,$4) RETURNING *",
          [s.id, category.id, payload.requestKey, hash],
        )
      ).rows[0];
      const l = (
        await c.query(
          "INSERT INTO enab.listing(product_id,version,title,description,origin,draft_data,created_by,updated_by) VALUES($1,1,$2,$3,$4,$5,$6,$6) RETURNING *",
          [p.id, d.name, d.description, d.origin, JSON.stringify(d), actor],
        )
      ).rows[0];
      await this.ctx.audit(
        c,
        actor,
        "product",
        p.id,
        "workspace.draft.create",
        { listing: l.id },
        s.id,
      );
      return this.dto(c, p, l);
    });
  }
  async editable(
    c: Client,
    actor: string,
    p: Record<string, any>,
    expected: number,
  ) {
    if (p.workspace_revision !== expected)
      throw new ConflictException("draft changed: bản nháp đã đổi ở nơi khác.");
    let l = await this.latest(c, p.id);
    if (l.status === "submitted")
      throw new ConflictException(
        "Bản đã gửi duyệt; chờ kết quả trước khi chỉnh sửa.",
      );
    if (["approved", "archived"].includes(l.status)) {
      l = (
        await c.query(
          "INSERT INTO enab.listing(product_id,version,title,description,origin,attributes,draft_data,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$8) RETURNING *",
          [
            p.id,
            l.version + 1,
            l.title,
            l.description,
            l.origin,
            JSON.stringify(l.attributes),
            JSON.stringify(await this.data(c, p, l)),
            actor,
          ],
        )
      ).rows[0];
    }
    return l;
  }
  save(actor: string, id: unknown, raw: unknown, onlyStep = false) {
    const d = validate(
      onlyStep
        ? z.object({ revision, step: z.number().int().min(1).max(4) }).strict()
        : z
            .object({
              revision,
              step: z.number().int().min(1).max(4),
              data: productFields,
            })
            .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      const p = await this.locked(c, actor, id);
      const l = await this.editable(c, actor, p, d.revision),
        data = "data" in d ? d.data : await this.data(c, p, l);
      if (
        data.category &&
        !(
          await c.query(
            "SELECT id FROM enab.category WHERE name=$1 AND active=true",
            [data.category],
          )
        ).rowCount
      )
        throw new BadRequestException("Chọn danh mục đang hoạt động.");
      const saved = (
        await c.query(
          "UPDATE enab.listing SET title=$2,description=$3,origin=$4,attributes=$5,draft_data=$6,step=$7,status='draft',updated_by=$8 WHERE id=$1 RETURNING *",
          [
            l.id,
            data.name,
            data.description,
            data.origin,
            JSON.stringify(data.attributes),
            JSON.stringify(data),
            d.step - 1,
            actor,
          ],
        )
      ).rows[0];
      const pp = (
        await c.query(
          "UPDATE enab.product SET workspace_revision=workspace_revision+1 WHERE id=$1 RETURNING *",
          [p.id],
        )
      ).rows[0];
      await this.ctx.audit(
        c,
        actor,
        "product",
        p.id,
        "workspace.draft.save",
        { listing: l.id, revision: pp.workspace_revision, step: d.step },
        p.shop_id,
      );
      return this.dto(c, pp, saved);
    });
  }
  async validateSubmission(
    c: Client,
    p: Record<string, any>,
    l: Record<string, any>,
  ) {
    const d = validate(productFields, await this.data(c, p, l));
    if (
      !d.name ||
      !d.category ||
      !d.description ||
      !d.alt ||
      !d.image ||
      !d.sku ||
      d.price < 1000
    )
      throw new ConflictException(
        "Cần tên, danh mục, mô tả, ảnh/mô tả ảnh, SKU và giá từ1.000đ.",
      );
    const g = (
      await c.query(
        "SELECT id,rules FROM enab.category WHERE name=$1 AND active=true",
        [d.category],
      )
    ).rows[0];
    if (!g) throw new ConflictException("Danh mục không còn hoạt động.");
    for (const a of g.rules.attributes ?? [])
      if (a.required && !d.attributes[a.key]?.trim())
        throw new ConflictException("Bổ sung thuộc tính " + a.label);
    if (g.rules.origin_evidence_required && !d.originEvidenceIds.length)
      throw new ConflictException("Danh mục yêu cầu chứng từ nguồn gốc.");
    for (const id of d.originEvidenceIds)
      if (
        !(
          await c.query(
            "SELECT id FROM enab.workspace_file WHERE id=$1 AND purpose='origin' AND target_id=$2",
            [id, p.id],
          )
        ).rowCount
      )
        throw new ConflictException("Chứng từ không thuộc bản nháp này.");
    const published = (
      await c.query(
        "SELECT l.*,i.object_key,i.alt AS image_alt FROM enab.listing l LEFT JOIN enab.listing_image i ON i.listing_id=l.id AND i.position=0 WHERE l.product_id=$1 AND l.status='approved' ORDER BY l.version DESC LIMIT 1",
        [p.id],
      )
    ).rows[0];
    const photos = [{image:d.image,alt:d.alt},...(d.gallery??[])];
    if(new Set(photos.map(x=>x.image)).size!==photos.length || photos.some(x=>!x.alt.trim()))
      throw new ConflictException("Ảnh không được trùng và cần có mô tả.");
    const paths:string[]=[];
    for(const photo of photos){
      if(photo.image.startsWith("image:")){
        const fid=this.ctx.id(photo.image.slice(6));
        if(!(await c.query("SELECT id FROM enab.workspace_file WHERE id=$1 AND target_id=$2 AND purpose='product_image'",[fid,p.id])).rowCount)
          throw new ConflictException("Ảnh không thuộc sản phẩm.");
        paths.push("/api/backend/workspace/media/"+fid);
      }else{
        if(!published || !(await c.query("SELECT 1 FROM enab.listing_image WHERE listing_id=$1 AND object_key=$2 UNION ALL SELECT 1 FROM enab.sku WHERE product_id=$3 AND image_key=$2",[published.id,photo.image,p.id])).rowCount)
          throw new ConflictException("Ảnh chưa được tải lên cho sản phẩm này.");
        paths.push(photo.image);
      }
    }
    const codes=[d.sku,...(d.variants??[]).map(v=>v.sku)];
    if(new Set(codes).size!==codes.length || d.variants?.some(v=>!v.sku || !v.variant || v.price<1000))
      throw new ConflictException("Mỗi biến thể cần tên, SKU riêng và giá từ 1.000 ₫.");
    const current=(await c.query("SELECT code,product_id FROM enab.sku WHERE shop_id=$1 AND (product_id=$2 OR code=ANY($3::text[]))",[p.shop_id,p.id,codes])).rows;
    if(current.some(k=>k.product_id!==p.id))
      throw new ConflictException("SKU đã tồn tại trong gian hàng.");
    const primary=published?.draft_data?.sku || current[0]?.code;
    if((primary && d.sku!==primary) || current.some(k=>!codes.includes(k.code)))
      throw new ConflictException("Không được thay đổi hoặc bỏ mã SKU đã cấp.");
    return {data:d,category:g.id,image:paths[0],paths};
  }
  submit(actor: string, id: unknown, raw: unknown) {
    const d = validate(z.object({ revision }).strict(), raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(
        c,
        actor,
        "listing.submit",
        (await this.locked(c, actor, id)).shop_id,
      );
      const p = await this.locked(c, actor, id);
      if (p.workspace_revision !== d.revision)
        throw new ConflictException("draft changed");
      const l = await this.latest(c, p.id);
      if (!["draft", "needs_info", "rejected"].includes(l.status))
        throw new ConflictException("Phiên bản không được gửi duyệt.");
      if (l.assistance_revision !== l.assistance_reviewed_revision)
        throw new ConflictException(
          "Chủ shop cần rà soát thay đổi của người hỗ trợ trước khi gửi duyệt.",
        );
      const v = await this.validateSubmission(c, p, l);
      await c.query(
        "INSERT INTO enab.listing_image(listing_id,position,object_key,alt) VALUES($1,0,$2,$3) ON CONFLICT(listing_id,position) DO UPDATE SET object_key=EXCLUDED.object_key,alt=EXCLUDED.alt",
        [l.id, v.image, v.data.alt],
      );
      await c.query(
        "UPDATE enab.listing SET status='submitted',draft_data=$2,category_snapshot=(SELECT rules FROM enab.category WHERE name=$4 AND active=true),submitted_at=clock_timestamp(),updated_by=$3 WHERE id=$1",
        [l.id, JSON.stringify(v.data), actor, v.data.category],
      );
      await c.query(
        "UPDATE enab.product SET workspace_revision=workspace_revision+1 WHERE id=$1",
        [p.id],
      );
      await this.ctx.audit(
        c,
        actor,
        "product",
        p.id,
        "workspace.draft.submit",
        { listing: l.id },
        p.shop_id,
      );
      return { ok: true };
    });
  }
  submissions(actor: string, shopId: unknown, reviewOnly = false) {
    return this.ctx.tx(actor, async (c) => {
      const review = await this.ctx.permission(c, actor, "listing.review");
      return (
        await c.query(
          `SELECT s.owner_id,l.created_by,l.updated_by,l.id,l.version,l.updated_at,l.product_id AS draft_id,p.workspace_revision AS draft_revision,l.status,(jsonb_build_object('name',l.title,'description',l.description,'origin',l.origin,'attributes',l.attributes)||coalesce(l.draft_data,'{}'::jsonb)||jsonb_build_object('categoryRule',l.category_snapshot)) AS snapshot,l.reason AS decision_reason FROM enab.listing l JOIN enab.product p ON p.id=l.product_id JOIN enab.shop s ON s.id=p.shop_id WHERE l.status<>'draft' AND ((NOT $4::boolean AND enab.has_permission($1,'catalog.edit',p.shop_id)) OR ($2 AND ${listingReviewScope})) AND ($3::uuid IS NULL OR p.shop_id=$3) ORDER BY l.updated_at DESC,l.id LIMIT 200`,
          [actor, review, shopId ? this.ctx.id(shopId) : null,reviewOnly],
        )
      ).rows.map((r) => ({
        ...r,
        status: r.status === "submitted" ? "pending" : r.status,
      }));
    });
  }
  decide(actor: string, id: unknown, raw: unknown) {
    const d = validate(
      z
        .object({
          revision,
          action: z.enum(["approved", "needs_info", "rejected"]),
          reason: z.string().trim().max(2000).default(""),
        })
        .strict()
        .refine((x) => x.action === "approved" || x.reason.length >= 3),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, "listing.review");
      const target = (
        await c.query("SELECT product_id FROM enab.listing WHERE id=$1", [
          this.ctx.id(id),
        ])
      ).rows[0];
      if (!target) throw new NotFoundException();
      const p = await this.locked(c, actor, target.product_id, true),
        l = await this.latest(c, p.id);
      if (
        l.id !== this.ctx.id(id) ||
        l.status !== "submitted" ||
        p.workspace_revision !== d.revision
      )
        throw new ConflictException("Phiên bản chờ duyệt đã thay đổi.");
      if (
        p.owner_id === actor ||
        l.created_by === actor ||
        l.updated_by === actor ||
        (
          await c.query(
            "SELECT 1 FROM enab.shop_role WHERE shop_id=$1 AND user_id=$2 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp()) LIMIT 1",
            [p.shop_id, actor],
          )
        ).rowCount ||
        (
          await c.query(
            "SELECT dg.id FROM enab.draft_grant dg JOIN enab.listing dl ON dl.id=dg.listing_id WHERE dl.product_id=$1 AND dg.helper_id=$2 AND dg.accepted_at IS NOT NULL LIMIT 1",
            [p.id, actor],
          )
        ).rowCount
      )
        throw new ForbiddenException("Cần người duyệt độc lập.");
      if (d.action === "approved") {
        const s = await this.ctx.shop(
          c,
          p.owner_id,
          p.shop_id,
          "listing.submit",
        );
        const v = await this.validateSubmission(c, p, l);
        const rules = (
          await c.query("SELECT rules FROM enab.category WHERE id=$1", [
            v.category,
          ])
        ).rows[0].rules;
        if (JSON.stringify(rules) !== JSON.stringify(l.category_snapshot))
          throw new ConflictException(
            "Quy tắc danh mục đã đổi; yêu cầu người bán gửi lại.",
          );
        await c.query(
          "UPDATE enab.listing SET status='archived' WHERE product_id=$1 AND status='approved'",
          [p.id],
        );
        await c.query(
          "UPDATE enab.listing SET status='approved',reason=$2,reviewed_by=$3 WHERE id=$1",
          [l.id, d.reason, actor],
        );
        for(const [index,photo] of (v.data.gallery??[]).entries()){
          await c.query("INSERT INTO enab.listing_image(listing_id,position,object_key,alt) VALUES($1,$2,$3,$4)",[l.id,index+1,v.paths[index+1],photo.alt]);
          if(photo.image.startsWith("image:"))
            await c.query("UPDATE enab.workspace_file SET published_at=coalesce(published_at,clock_timestamp()) WHERE id=$1 AND target_id=$2 AND purpose='product_image'",[photo.image.slice(6),p.id]);
        }
        for(const item of [v.data,...(v.data.variants??[])]){
          const k=(await c.query("SELECT id FROM enab.sku WHERE product_id=$1 AND code=$2 FOR UPDATE",[p.id,item.sku])).rows[0];
          if(k){
            await c.query("UPDATE enab.sku SET price=$2,capacity=$3,image_key=$4,image_alt=$5,variant=coalesce($6,variant) WHERE id=$1",[k.id,item.price,item.madeToOrderCapacity,v.image,v.data.alt,item.variant]);
          }else{
            const inserted=(await c.query("INSERT INTO enab.sku(product_id,shop_id,code,price,stock,capacity,image_key,image_alt,variant) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id",[p.id,p.shop_id,item.sku,item.price,item.stock,item.madeToOrderCapacity,v.image,v.data.alt,item.variant])).rows[0];
            if(item.stock) await c.query("INSERT INTO enab.inventory_event(sku_id,actor_id,event_key,action,stock_delta,held_delta,reason) VALUES($1,$2,gen_random_uuid()::text,'adjust',$3,0,'Duyệt phiên bản sản phẩm')",[inserted.id,actor,item.stock]);
          }
        }
        await c.query(
          "UPDATE enab.product SET category_id=$2,status='live',published_at=coalesce(published_at,clock_timestamp()) WHERE id=$1",
          [p.id, v.category],
        );
        if (v.data.image.startsWith("image:"))
          await c.query(
            "UPDATE enab.workspace_file SET published_at=coalesce(published_at,clock_timestamp()) WHERE id=$1",
            [v.data.image.slice(6)],
          );
      } else
        await c.query(
          "UPDATE enab.listing SET status=$2,reason=$3,reviewed_by=$4 WHERE id=$1",
          [l.id, d.action, d.reason, actor],
        );
      await c.query(
        "UPDATE enab.product SET workspace_revision=workspace_revision+1 WHERE id=$1",
        [p.id],
      );
      await this.ctx.audit(
        c,
        actor,
        "product",
        p.id,
        "workspace.draft.decision",
        { listing: l.id, action: d.action, reason: d.reason },
        p.shop_id,
      );
      return { ok: true };
    });
  }
  availability(actor: string, id: unknown, raw: unknown) {
    const d = validate(z.object({ active: z.boolean() }).strict(), raw);
    return this.ctx.tx(actor, async (c) => {
      const p = await this.locked(c, actor, id);
      if (
        d.active &&
        !(
          await c.query(
            "SELECT id FROM enab.listing WHERE product_id=$1 AND status='approved'",
            [p.id],
          )
        ).rowCount
      )
        throw new ConflictException("Chưa có phiên bản được duyệt.");
      await c.query("UPDATE enab.product SET status=$2 WHERE id=$1", [
        p.id,
        d.active ? "live" : "stopped",
      ]);
      await this.ctx.audit(
        c,
        actor,
        "product",
        p.id,
        "workspace.product.availability",
        { active: d.active },
        p.shop_id,
      );
      return { ok: true };
    });
  }
  published(actor: string, shopId: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const s = await this.ctx.shop(c, actor, shopId, "catalog.edit");
      return (
        await c.query(
          `SELECT p.id AS draft_id,(p.status='live') AS active,jsonb_build_object('name',coalesce(l.title,''),'sku',coalesce(k.code,''),'price',coalesce(k.price,0)) || coalesce(jsonb_strip_nulls(l.draft_data),'{}'::jsonb) AS product FROM enab.product p JOIN enab.listing l ON l.product_id=p.id AND l.status='approved' LEFT JOIN LATERAL(SELECT * FROM enab.sku WHERE product_id=p.id ORDER BY id LIMIT 1)k ON true WHERE p.shop_id=$1 ORDER BY p.id LIMIT 200`,
          [s.id],
        )
      ).rows;
    });
  }
  stock(actor: string, id: unknown, raw: unknown) {
    const d = validate(
      z.object({ sku:z.string().trim().min(1).max(80).optional(),stock: z.number().int().min(0).max(1000000) }).strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      const p = await this.locked(c, actor, id);
      await this.ctx.require(c, actor, "stock.manage", p.shop_id);
      const k = (
        await c.query(
          "SELECT * FROM enab.sku WHERE product_id=$1 AND (code=$2 OR ($2::text IS NULL AND (SELECT count(*) FROM enab.sku WHERE product_id=$1)=1)) FOR UPDATE",
          [p.id,d.sku??null],
        )
      ).rows[0];
      if (!k || d.stock < k.held)
        throw new ConflictException(
          "Tồn không hợp lệ hoặc nhỏ hơn phần đã giữ.",
        );
      if (k.stock !== d.stock) {
        await c.query("UPDATE enab.sku SET stock=$2 WHERE id=$1", [
          k.id,
          d.stock,
        ]);
        await c.query(
          "INSERT INTO enab.inventory_event(sku_id,actor_id,event_key,action,stock_delta,held_delta,reason) VALUES($1,$2,gen_random_uuid()::text,'adjust',$3,0,'Người bán cập nhật tồn')",
          [k.id, actor, d.stock - k.stock],
        );
      }
      return { ok: true };
    });
  }
}
