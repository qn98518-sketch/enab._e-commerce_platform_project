import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { prepareAvatar, saveAvatar } from "./account-avatar";
import {
  profileSchema,
  addressSchema,
  preferencesSchema,
  notificationSchema,
  consentSchema,
  paymentChoiceSchema,
  emailChangeSchema,
  passwordChangeSchema,
  idSchema,
  accessibilityDefaults,
} from "@enab/shared/account";
import {
  createAuthGuard,
  providerClient,
  type AuthContext,
  type AuthRequest,
} from "./auth-context";
export function validate<T extends z.ZodType>(
  schema: T,
  input: unknown,
): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success)
    throw new BadRequestException({
      message: "Dữ liệu không hợp lệ.",
      fields: result.error.issues.map((i) => ({
        field: i.path.join("."),
        message: i.message,
      })),
    });
  return result.data;
}
export function accountController(pool: Pool) {
  const available = () =>
    process.env.PAYMENT_ONLINE_ENABLED === "true" ? ["cod", "online"] : ["cod"];
  async function transaction<T>(
    actor: string,
    work: (c: PoolClient) => Promise<T>,
  ) {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("SET LOCAL lock_timeout='5s'");
      await c.query("SET LOCAL statement_timeout='15s'");
      const owner = await c.query(
        "SELECT id FROM enab.account WHERE id=$1 AND status='active' FOR UPDATE",
        [actor],
      );
      if (!owner.rowCount)
        throw new NotFoundException("Không tìm thấy tài khoản.");
      const value = await work(c);
      await c.query("COMMIT");
      return value;
    } catch (e) {
      await c.query("ROLLBACK").catch(() => undefined);
      if ((e as { code?: string }).code === "23505")
        throw new ConflictException("Dữ liệu bị trùng. Vui lòng tải lại.");
      throw e;
    } finally {
      c.release();
    }
  }
  async function policy(c: Pool | PoolClient) {
    return (
      (
        await c.query(
          "SELECT id,version,title,body FROM enab.content WHERE kind='policy' AND slug='account-marketing-consent' AND published_at<=now() AND (ends_at IS NULL OR ends_at>now()) ORDER BY version DESC LIMIT 1",
        )
      ).rows[0] ?? null
    );
  }
  async function recordConsent(
    c: PoolClient,
    id: string,
    contentId: string,
    accepted: boolean,
  ) {
    const current = await policy(c);
    if (!current || current.id !== contentId)
      throw new ConflictException(
        "Nội dung đồng thuận đã thay đổi. Vui lòng tải lại.",
      );
    await c.query(
      "INSERT INTO enab.consent(user_id,content_id,accepted,recorded_at) VALUES($1,$2,$3,clock_timestamp())",
      [id, contentId, accepted],
    );
  }
  async function audit(c: PoolClient, id: string, action: string) {
    await c.query(
      "INSERT INTO enab.audit_event(actor_id,action,entity_type,entity_id,correlation_id,result) VALUES($1,$2,'account',$1,gen_random_uuid(),'ok')",
      [id, action],
    );
  }
  function isTransientAuthError(error: { status?: number } | null | undefined) {
    return (
      !!error && (!error.status || error.status >= 500 || error.status === 429)
    );
  }
  async function reauthenticate(user: AuthContext, password: string) {
    const client = providerClient();
    let result;
    try {
      result = await client.auth.signInWithPassword({
        email: user.user.email!,
        password,
      });
    } catch {
      throw new ServiceUnavailableException(
        "Dịch vụ xác thực đang gián đoạn. Vui lòng thử lại.",
      );
    }
    if (isTransientAuthError(result.error))
      throw new ServiceUnavailableException(
        "Dịch vụ xác thực đang gián đoạn. Vui lòng thử lại.",
      );
    if (result.error || result.data.user?.id !== user.user.id)
      throw new BadRequestException({
        message: "Mật khẩu hiện tại không đúng.",
        fields: [
          {
            field: "currentPassword",
            message: "Mật khẩu hiện tại không đúng.",
          },
        ],
      });
    return client;
  }
  @Controller("account")
  @UseGuards(createAuthGuard(pool))
  class AccountController {
    @Get() async get(@Req() r: AuthRequest) {
      const id = r.auth.id;
      const [addresses, methods, notifications, consents, account] =
        await Promise.all([
          pool.query(
            'SELECT id,recipient,phone,city,coalesce(ward_name,\'\') AS ward,detail,label,delivery_note AS "deliveryNote",is_default AS "isDefault" FROM enab.address WHERE account_id=$1 ORDER BY is_default DESC,updated_at DESC,id',
            [id],
          ),
          pool.query(
            'SELECT id,provider,masked_label AS label,is_default AS "isDefault" FROM enab.payment_method WHERE account_id=$1 AND removed_at IS NULL ORDER BY is_default DESC,id',
            [id],
          ),
          pool.query(
            "SELECT topic,channel,enabled FROM enab.notification_preference WHERE user_id=$1",
            [id],
          ),
          pool.query(
            'SELECT c.accepted,c.content_id AS "contentId",c.recorded_at AS "recordedAt",p.version FROM enab.consent c JOIN enab.content p ON p.id=c.content_id WHERE c.user_id=$1 AND p.slug=\'account-marketing-consent\' ORDER BY recorded_at DESC,c.id DESC LIMIT 1',
            [id],
          ),
          pool.query(
            `SELECT id,display_name AS "displayName",email,phone_e164 AS phone,email_verified_at AS "emailVerifiedAt",phone_verified_at AS "phoneVerifiedAt",status,locale,time_zone AS "timeZone",created_at AS "createdAt",updated_at AS "updatedAt",last_login_at AS "lastLoginAt" FROM enab.account WHERE id=$1 AND status='active'`,
            [id],
          ),
        ]);
      const profile = account.rows[0];
      if (!profile) throw new NotFoundException("Không tìm thấy tài khoản.");
      const choices = available();
      return {
        profile: {
          ...profile,
          avatarUrl: r.auth.avatarUrl ?? null,
          emailVerifiedAt:
            r.auth.user.email_confirmed_at ?? profile.emailVerifiedAt,
          lastLoginAt: r.auth.user.last_sign_in_at ?? profile.lastLoginAt,
          pendingEmail: r.auth.user.new_email ?? null,
        },
        addresses: addresses.rows,
        paymentMethods: choices.includes("online") ? methods.rows : [],
        availablePayments: choices,
        paymentChoice: choices.includes(
          String(r.auth.preferences.checkoutMethod),
        )
          ? r.auth.preferences.checkoutMethod
          : "cod",
        accessibility:
          r.auth.preferences.accessibility ?? accessibilityDefaults,
        notifications: notifications.rows,
        consent: consents.rows[0] ?? null,
        policy: await policy(pool),
      };
    }
    @Post("avatar") async avatar(@Req() r: AuthRequest, @Body() raw: unknown) {
      const image = await prepareAvatar(raw);
      return transaction(r.auth.id, (c) => saveAvatar(c, r.auth, image));
    }
    @Delete("avatar") async removeAvatar(@Req() r: AuthRequest) {
      return transaction(r.auth.id, (c) => saveAvatar(c, r.auth, null));
    }
    @Patch("profile") async profile(
      @Req() r: AuthRequest,
      @Body() raw: unknown,
    ) {
      const value = validate(profileSchema, raw);
      return transaction(r.auth.id, async (c) => {
        await c.query(
          "UPDATE enab.account SET display_name=$2,updated_at=now() WHERE id=$1",
          [r.auth.id, value.displayName],
        );
        await audit(c, r.auth.id, "profile.update");
        return value;
      });
    }
    @Post("email") async email(@Req() r: AuthRequest, @Body() raw: unknown) {
      const value = validate(emailChangeSchema, raw);
      const client = await reauthenticate(r.auth, value.currentPassword);
      try {
        const origin = (process.env.WEB_ORIGIN ?? "http://localhost:3000")
          .split(",")[0]
          .trim();
        let result;
        try {
          result = await client.auth.updateUser(
            { email: value.email },
            { emailRedirectTo: origin + "/account?view=signin" },
          );
        } catch {
          throw new ServiceUnavailableException(
            "Dịch vụ xác thực đang gián đoạn. Vui lòng thử lại.",
          );
        }
        if (isTransientAuthError(result.error))
          throw new ServiceUnavailableException(
            "Dịch vụ xác thực đang gián đoạn. Vui lòng thử lại.",
          );
        if (result.error)
          throw new BadRequestException(
            "Không thể yêu cầu đổi email. Kiểm tra email mới hoặc thử lại sau.",
          );
        return {
          message:
            "Kiểm tra email hiện tại và email mới để xác nhận. Email cũ được giữ cho đến khi hoàn tất.",
        };
      } finally {
        try {
          await client.auth.signOut({ scope: "local" });
        } catch {
          /* Best-effort local cleanup; never overwrite the update outcome. */
        }
      }
    }
    @Post("password") async password(
      @Req() r: AuthRequest,
      @Body() raw: unknown,
    ) {
      const value = validate(passwordChangeSchema, raw);
      const client = await reauthenticate(r.auth, value.currentPassword);
      let changed = false;
      try {
        let result;
        try {
          result = await client.auth.updateUser({
            password: value.password,
            current_password: value.currentPassword,
          });
        } catch {
          throw new ServiceUnavailableException(
            "Dịch vụ xác thực đang gián đoạn. Vui lòng thử lại.",
          );
        }
        if (isTransientAuthError(result.error))
          throw new ServiceUnavailableException(
            "Dịch vụ xác thực đang gián đoạn. Vui lòng thử lại.",
          );
        if (result.error)
          throw new BadRequestException(
            "Không thể đổi mật khẩu. Mật khẩu cần đạt chính sách bảo mật.",
          );
        changed = true;
        return { message: "Đã đổi mật khẩu. Vui lòng đăng nhập lại." };
      } finally {
        try {
          await client.auth.signOut({ scope: changed ? "global" : "local" });
        } catch {
          /* Best-effort cleanup; never turn a completed password change into 500. */
        }
      }
    }
    @Post("addresses") async add(@Req() r: AuthRequest, @Body() raw: unknown) {
      const v = validate(addressSchema, raw);
      return transaction(r.auth.id, async (c) => {
        const count = (
          await c.query(
            "SELECT count(*)::int AS n FROM enab.address WHERE account_id=$1",
            [r.auth.id],
          )
        ).rows[0].n;
        if (count >= 50) throw new BadRequestException("Tối đa 50 địa chỉ.");
        if (v.isDefault)
          await c.query(
            "UPDATE enab.address SET is_default=false WHERE account_id=$1",
            [r.auth.id],
          );
        const row = await c.query(
          "INSERT INTO enab.address(account_id,recipient,phone,city,detail,label,delivery_note,is_default,ward_name) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id",
          [
            r.auth.id,
            v.recipient,
            v.phone,
            v.city,
            v.detail,
            v.label,
            v.deliveryNote,
            v.isDefault,
            v.ward,
          ],
        );
        await audit(c, r.auth.id, "address.create");
        return row.rows[0];
      });
    }
    @Patch("addresses/:id") async updateAddress(
      @Req() r: AuthRequest,
      @Param("id") rawId: string,
      @Body() raw: unknown,
    ) {
      const id = validate(idSchema, rawId),
        v = validate(addressSchema, raw);
      return transaction(r.auth.id, async (c) => {
        if (
          !(
            await c.query(
              "SELECT id FROM enab.address WHERE id=$1 AND account_id=$2",
              [id, r.auth.id],
            )
          ).rowCount
        )
          throw new NotFoundException("Không tìm thấy địa chỉ.");
        if (v.isDefault)
          await c.query(
            "UPDATE enab.address SET is_default=false WHERE account_id=$1",
            [r.auth.id],
          );
        await c.query(
          "UPDATE enab.address SET recipient=$3,phone=$4,city=$5,detail=$6,label=$7,delivery_note=$8,is_default=$9,ward_name=$10,updated_at=now() WHERE id=$1 AND account_id=$2",
          [
            id,
            r.auth.id,
            v.recipient,
            v.phone,
            v.city,
            v.detail,
            v.label,
            v.deliveryNote,
            v.isDefault,
            v.ward,
          ],
        );
        await audit(c, r.auth.id, "address.update");
        return { id };
      });
    }
    @Delete("addresses/:id") async removeAddress(
      @Req() r: AuthRequest,
      @Param("id") rawId: string,
    ) {
      const id = validate(idSchema, rawId);
      return transaction(r.auth.id, async (c) => {
        if (
          !(
            await c.query(
              "DELETE FROM enab.address WHERE id=$1 AND account_id=$2 RETURNING id",
              [id, r.auth.id],
            )
          ).rowCount
        )
          throw new NotFoundException("Không tìm thấy địa chỉ.");
        await audit(c, r.auth.id, "address.remove");
        return { id };
      });
    }
    @Patch("payment") async payment(
      @Req() r: AuthRequest,
      @Body() raw: unknown,
    ) {
      const v = validate(paymentChoiceSchema, raw);
      if (!available().includes(v.method))
        throw new BadRequestException("Phương thức thanh toán chưa khả dụng.");
      return transaction(r.auth.id, async (c) => {
        await c.query(
          "UPDATE enab.account SET preferences=jsonb_set(preferences,'{checkoutMethod}',to_jsonb($2::text)),updated_at=now() WHERE id=$1",
          [r.auth.id, v.method],
        );
        return v;
      });
    }
    @Patch("payment/:id") async defaultMethod(
      @Req() r: AuthRequest,
      @Param("id") rawId: string,
    ) {
      const id = validate(idSchema, rawId);
      if (!available().includes("online"))
        throw new BadRequestException("Phương thức thanh toán chưa khả dụng.");
      return transaction(r.auth.id, async (c) => {
        if (
          !(
            await c.query(
              "SELECT id FROM enab.payment_method WHERE account_id=$1 AND id=$2 AND removed_at IS NULL",
              [r.auth.id, id],
            )
          ).rowCount
        )
          throw new NotFoundException("Không tìm thấy phương thức.");
        await c.query(
          "UPDATE enab.payment_method SET is_default=false WHERE account_id=$1",
          [r.auth.id],
        );
        await c.query(
          "UPDATE enab.payment_method SET is_default=true WHERE id=$1 AND account_id=$2",
          [id, r.auth.id],
        );
        return { id };
      });
    }
    @Delete("payment/:id") async removeMethod(
      @Req() r: AuthRequest,
      @Param("id") rawId: string,
    ) {
      const id = validate(idSchema, rawId);
      return transaction(r.auth.id, async (c) => {
        if (
          !(
            await c.query(
              "UPDATE enab.payment_method SET removed_at=now(),is_default=false WHERE id=$1 AND account_id=$2 AND removed_at IS NULL RETURNING id",
              [id, r.auth.id],
            )
          ).rowCount
        )
          throw new NotFoundException("Không tìm thấy phương thức.");
        await audit(c, r.auth.id, "payment.remove");
        return { id };
      });
    }
    @Patch("preferences") async preferences(
      @Req() r: AuthRequest,
      @Body() raw: unknown,
    ) {
      const v = validate(preferencesSchema, raw);
      return transaction(r.auth.id, async (c) => {
        await c.query(
          "UPDATE enab.account SET preferences=jsonb_set(preferences,'{accessibility}',$2::jsonb),updated_at=now() WHERE id=$1",
          [r.auth.id, JSON.stringify(v.accessibility)],
        );
        return v;
      });
    }
    @Post("consent") async consent(
      @Req() r: AuthRequest,
      @Body() raw: unknown,
    ) {
      const v = validate(consentSchema, raw);
      return transaction(r.auth.id, async (c) => {
        await recordConsent(c, r.auth.id, v.contentId, v.accepted);
        if (!v.accepted)
          await c.query(
            "UPDATE enab.notification_preference SET enabled=false,updated_at=now() WHERE user_id=$1 AND topic='marketing'",
            [r.auth.id],
          );
        await audit(c, r.auth.id, "consent.update");
        return { accepted: v.accepted };
      });
    }
    @Patch("notifications") async notifications(
      @Req() r: AuthRequest,
      @Body() raw: unknown,
    ) {
      const v = validate(notificationSchema, raw);
      return transaction(r.auth.id, async (c) => {
        for (const p of v.preferences)
          await c.query(
            "INSERT INTO enab.notification_preference(user_id,topic,channel,enabled) VALUES($1,$2,$3,$4) ON CONFLICT(user_id,topic,channel) DO UPDATE SET enabled=excluded.enabled,updated_at=now()",
            [r.auth.id, p.topic, p.channel, p.enabled],
          );
        await recordConsent(
          c,
          r.auth.id,
          v.contentId,
          v.preferences.some((p) => p.topic === "marketing" && p.enabled),
        );
        return { saved: true };
      });
    }
  }
  return AccountController;
}
