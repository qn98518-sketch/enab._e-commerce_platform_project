import {
  ForbiddenException,
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Req,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createCipheriv, hkdfSync, randomBytes, randomUUID } from "node:crypto";
import type { Request } from "express";
import { z } from "zod";
import { Database } from "../database/database";
import { actor } from "../auth/demo";
import { parse } from "../common/validation";

@Controller("payout-settings")
export class PayoutController {
  constructor(@Inject(Database) private readonly database: Database) {}

  private async allowed(id: string) {
    const access = await this.database.pool.query(
      "SELECT seller_id FROM demo_finance_access WHERE seller_id=$1 AND enabled=true",
      [id],
    );
    if (!access.rowCount)
      throw new ForbiddenException("Không có quyền tài chính.");
  }
  @Post("reauth")
  async reauth(@Req() req: Request, @Body() body: unknown) {
    const user = actor(req, ["seller"]);
    await this.allowed(user.id);
    parse(z.object({ confirmation: z.literal("XACNHAN") }), body);
    const token = randomUUID();
    await this.database.pool.query(
      "INSERT INTO demo_payout_challenge(seller_id,token,expires_at) VALUES ($1,$2,$3) ON CONFLICT(seller_id) DO UPDATE SET token=excluded.token,expires_at=excluded.expires_at",
      [user.id, token, new Date(Date.now() + 120000)],
    );
    return { token };
  }
  @Get()
  async get(@Req() req: Request) {
    const user = actor(req, ["seller"]);
    await this.allowed(user.id);
    const result = await this.database.pool.query(
      "SELECT bank_name,account_last_four,updated_at FROM seller_payout_settings WHERE seller_id=$1",
      [user.id],
    );
    return result.rows[0] || null;
  }

  @Post()
  async save(@Req() req: Request, @Body() body: unknown) {
    const user = actor(req, ["seller"]);
    const input = parse(
      z.object({
        bankName: z.string().trim().min(1).max(100),
        accountNumber: z
          .string()
          .trim()
          .regex(/^TEST-[0-9]{4,20}$/),
        token: z.string().uuid(),
      }),
      body,
    );
    const source = process.env.ENAB_DEMO_EVIDENCE_KEY
      ? Buffer.from(process.env.ENAB_DEMO_EVIDENCE_KEY, "base64")
      : Buffer.alloc(0);
    if (source.length !== 32)
      throw new ServiceUnavailableException(
        "A local encryption key must be configured",
      );
    const key = Buffer.from(
      hkdfSync(
        "sha256",
        source,
        Buffer.alloc(0),
        Buffer.from("enab-demo-payout"),
        32,
      ),
    );
    const nonce = randomBytes(12),
      cipher = createCipheriv("aes-256-gcm", key, nonce);
    const ciphertext = Buffer.concat([
      cipher.update(input.accountNumber, "utf8"),
      cipher.final(),
    ]);
    const client = await this.database.pool.connect();
    try {
      await client.query("BEGIN");
      const grant = await client.query(
        "SELECT seller_id FROM demo_finance_access WHERE seller_id=$1 AND enabled=true FOR UPDATE",
        [user.id],
      );
      if (!grant.rowCount) throw new ForbiddenException();
      const challenge = await client.query(
        "DELETE FROM demo_payout_challenge WHERE seller_id=$1 AND token=$2 AND expires_at>now() RETURNING seller_id",
        [user.id, input.token],
      );
      if (!challenge.rowCount)
        throw new ForbiddenException("Xác nhận đã hết hạn.");
      const result = await client.query(
        "INSERT INTO seller_payout_settings (seller_id,bank_name,account_ciphertext,nonce,auth_tag,account_last_four) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (seller_id) DO UPDATE SET bank_name=EXCLUDED.bank_name,account_ciphertext=EXCLUDED.account_ciphertext,nonce=EXCLUDED.nonce,auth_tag=EXCLUDED.auth_tag,account_last_four=EXCLUDED.account_last_four,updated_at=now() RETURNING bank_name,account_last_four,updated_at",
        [
          user.id,
          input.bankName,
          ciphertext,
          nonce,
          cipher.getAuthTag(),
          input.accountNumber.slice(-4),
        ],
      );
      await client.query(
        "INSERT INTO notifications (id,user_id,title,target) VALUES ($1,$2,$3,$4)",
        [
          randomUUID(),
          user.id,
          "Thông tin nhận tiền thử nghiệm đã được thay đổi",
          "/review?focus=payout",
        ],
      );
      await client.query("COMMIT");
      return result.rows[0];
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
