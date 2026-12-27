import {
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { evidenceFile } from "@enab/shared/workspace";
import { validate } from "../account";
import { WorkspaceContext, type Client } from "./context";
export const dateOnly = (v: unknown) =>
  v instanceof Date
    ? `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`
    : typeof v === "string"
      ? v.slice(0, 10)
      : "";
export const applicationBinding = (r: Record<string, any>) =>
  createHash("sha256")
    .update(
      JSON.stringify([
        r.applicant_id,
        r.subject_type,
        r.legal_name,
        r.details?.representative,
        r.registration_ref,
        r.details?.scope,
        dateOnly(r.authority_until),
        ...(r.details?.contact?.fullName ||
        r.details?.contact?.birthDate ||
        r.details?.representedEmail ||
        r.details?.representedType === "organization"
          ? [
              r.details.contact?.fullName ?? "",
              r.details.contact?.birthDate ?? "",
              r.details.representedType ?? "individual",
              r.details.representedEmail ?? "",
            ]
          : []),
      ]),
    )
    .digest("hex");
export class WorkspaceFiles {
  constructor(private ctx: WorkspaceContext) {}
  async normalize(raw: unknown, imagesOnly = false) {
    const f = validate(evidenceFile, raw),
      match =
        /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/]+={0,2})$/.exec(
          f.content,
        );
    if (!match)
      throw new BadRequestException("Chọn ảnh JPG, PNG, WebP hoặc PDF.");
    let bytes = Buffer.from(match[2], "base64"),
      mime = match[1];
    if (!bytes.length || bytes.length > 2097152)
      throw new BadRequestException("Tệp tối đa 2 MB.");
    if (mime === "application/pdf") {
      if (imagesOnly || bytes.subarray(0, 5).toString() !== "%PDF-")
        throw new BadRequestException("Tệp PDF không hợp lệ.");
    } else {
      try {
        const image = sharp(bytes, { limitInputPixels: 16000000 });
        const meta = await image.metadata();
        if (!["jpeg", "png", "webp"].includes(meta.format ?? "")) throw Error();
        bytes = await image
          .rotate()
          .resize({
            width: 1600,
            height: 1600,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: 80 })
          .toBuffer();
        if (bytes.length > 1048576) throw Error();
        mime = "image/webp";
      } catch {
        throw new BadRequestException(
          "Ảnh không hợp lệ hoặc vượt giới hạn xử lý.",
        );
      }
    }
    return {
      name: f.filename.replace(/[\x00-\x1f\x7f/\\]/g, "_").slice(0, 180),
      mime,
      bytes,
    };
  }
  async insert(
    c: Client,
    actor: string,
    purpose: string,
    target: string,
    raw: unknown,
    binding?: string,
  ) {
    await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      "workspace-file:" + actor,
    ]);
    const usage = (
      await c.query(
        `SELECT coalesce(sum(bytes),0)::text AS bytes FROM (
           SELECT octet_length(body) AS bytes FROM enab.workspace_file WHERE owner_id=$1
           UNION ALL SELECT octet_length(body) FROM enab.manual_finance_proof WHERE submitted_by=$1
           UNION ALL SELECT octet_length(body) FROM enab.manual_shipment_proof WHERE submitted_by=$1
         ) q`,
        [actor],
      )
    ).rows[0];
    if (Number(usage.bytes) >= 52428800)
      throw new BadRequestException(
        "Đã đạt giới hạn lưu tệp 50 MB. Liên hệ hỗ trợ để kiểm tra các tệp cũ.",
      );
    const f = await this.normalize(
      raw,
      purpose === "product_image" || purpose === "shop_image",
    );
    if (Number(usage.bytes) + f.bytes.length > 52428800)
      throw new BadRequestException("Đã đạt giới hạn lưu tệp 50 MB.");
    if (
      Number(
        (
          await c.query(
            "SELECT count(*) AS n FROM enab.workspace_file WHERE owner_id=$1 AND target_id=$2",
            [actor, target],
          )
        ).rows[0].n,
      ) >= 30
    )
      throw new BadRequestException("Tối đa 30 tệp mỗi hồ sơ.");
    return (
      await c.query(
        "INSERT INTO enab.workspace_file(owner_id,purpose,target_id,binding,file_name,mime_type,body) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,file_name AS filename,created_at,purpose",
        [actor, purpose, target, binding ?? null, f.name, f.mime, f.bytes],
      )
    ).rows[0];
  }
  async authorize(
    c: Client,
    actor: string,
    purpose: string,
    target: string,
    write = false,
  ) {
    if (
      purpose === "product_image" &&
      !write &&
      (
        await c.query(
          "SELECT l.id FROM enab.listing l WHERE l.product_id=$1 AND enab.can_assist_draft($2,l.id,false) ORDER BY l.version DESC LIMIT 1",
          [target, actor],
        )
      ).rowCount
    )
      return { shop_id: null };
    if (purpose === "application") {
      const a = (
        await c.query("SELECT * FROM enab.application WHERE id=$1 AND retired_at IS NULL", [target])
      ).rows[0];
      if (
        a &&
        (!write || ["draft", "needs_info", "rejected"].includes(a.status)) &&
        (a.applicant_id === actor ||
          (!write &&
            a.status !== "draft" &&
            (await this.ctx.permission(c, actor, "application.review"))))
      )
        return a;
    }
    if (["origin", "product_image", "shop_image"].includes(purpose)) {
      const row =
        purpose === "shop_image"
          ? (
              await c.query(
                "SELECT id AS shop_id,owner_id,pending_status AS status FROM enab.shop WHERE id=$1",
                [target],
              )
            ).rows[0]
          : (
              await c.query(
                "SELECT p.shop_id,s.owner_id,l.id AS listing_id,l.status FROM enab.listing l JOIN enab.product p ON p.id=l.product_id JOIN enab.shop s ON s.id=p.shop_id WHERE p.id=$1 ORDER BY l.version DESC LIMIT 1",
                [target],
              )
            ).rows[0];
      if (
        row &&
        row.owner_id !== actor &&
        purpose !== "shop_image" &&
        (
          await c.query(
            "SELECT dg.id FROM enab.draft_grant dg JOIN enab.listing dl ON dl.id=dg.listing_id WHERE dl.product_id=$1 AND dg.helper_id=$2 AND dg.accepted_at IS NOT NULL LIMIT 1",
            [target, actor],
          )
        ).rowCount
      )
        throw new NotFoundException(
          "Tài liệu riêng tư không thuộc phạm vi hỗ trợ.",
        );
      const activeShopRole =
        row && row.owner_id !== actor && !write
          ? Boolean(
              (
                await c.query(
                  "SELECT 1 FROM enab.shop_role WHERE shop_id=$1 AND user_id=$2 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp()) LIMIT 1",
                  [row.shop_id, actor],
                )
              ).rowCount,
            )
          : false;
      if (
        row &&
        (!write ||
          purpose === "shop_image" ||
          ["draft", "needs_info", "rejected"].includes(row.status)) &&
        ((purpose !== "shop_image" &&
          (await this.ctx.permission(c, actor, "catalog.edit", row.shop_id))) ||
          (await this.ctx.permission(c, actor, "shop.edit", row.shop_id)) ||
          (!write &&
            row.owner_id !== actor &&
            !activeShopRole &&
            ["submitted", "approved"].includes(row.status) &&
            (await this.ctx.permission(
              c,
              actor,
              purpose === "shop_image"
                ? "application.review"
                : "listing.review",
            ))))
      )
        return row;
    }
    if (purpose === "ticket") {
      const t = (
        await c.query("SELECT * FROM enab.ticket WHERE id=$1", [target])
      ).rows[0];
      if (
        t &&
        (t.requester_id === actor ||
          (!write &&
            (!t.assigned_to || t.assigned_to === actor) &&
            (await this.ctx.permission(c, actor, "support.manage"))))
      )
        return t;
    }
    throw new NotFoundException("Không tìm thấy tệp hoặc hồ sơ được phép xem.");
  }
  read(actor: string, id: unknown, expectedPurpose?: string) {
    return this.ctx.tx(actor, async (c) => {
      const f = (
        await c.query("SELECT * FROM enab.workspace_file WHERE id=$1", [
          this.ctx.id(id),
        ])
      ).rows[0];
      if (!f || (expectedPurpose && f.purpose !== expectedPurpose))
        throw new NotFoundException("Không tìm thấy tệp.");
      await this.authorize(c, actor, f.purpose, f.target_id);
      return { body: f.body as Buffer, mime: f.mime_type as string };
    });
  }
  async media(id: unknown) {
    const fileId = this.ctx.id(id);
    const mediaPath = "/api/backend/workspace/media/" + fileId;
    const visible = await this.ctx.pool.query(
      `SELECT 1 WHERE
        EXISTS(SELECT 1 FROM enab.catalog c WHERE c.object_key=$1)
        OR EXISTS(
          SELECT 1 FROM enab.listing_image i
          JOIN enab.listing l ON l.id=i.listing_id AND l.status='approved'
          JOIN enab.catalog c ON c.product_id=l.product_id
          WHERE i.object_key=$1
        )
        OR EXISTS(
          SELECT 1 FROM enab.shop s
          JOIN enab.application a ON a.id=s.application_id
          JOIN enab.account u ON u.id=s.owner_id
          WHERE s.status='active' AND s.published_at<=clock_timestamp()
            AND a.status='approved' AND u.status='active' AND u.closed_at IS NULL
            AND (a.subject_type='individual' OR (a.authority_until>=current_date AND a.details->>'scope'='sell'))
            AND (s.logo_key=$1 OR s.cover_key=$1)
        )`,
      [mediaPath],
    );
    if (!visible.rowCount)
      throw new NotFoundException("Ảnh không còn công khai.");
    const r = await this.ctx.pool.query(
      "SELECT * FROM enab.workspace_public_media($1)",
      [fileId],
    );
    if (!r.rowCount) throw new NotFoundException("Ảnh không còn công khai.");
    return r.rows[0];
  }
  async metadata(c: Client, actor: string, purpose: string, target: string) {
    await this.authorize(c, actor, purpose, target);
    return (
      await c.query(
        "SELECT id,file_name AS filename,created_at,purpose,binding FROM enab.workspace_file WHERE target_id=$1 AND purpose=$2 ORDER BY created_at,id",
        [target, purpose],
      )
    ).rows;
  }
}
