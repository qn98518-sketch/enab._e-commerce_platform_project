import {
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { Database } from "../database/database";
import { actor } from "../auth/demo";

@Controller("notifications")
export class NotificationsController {
  constructor(@Inject(Database) private readonly database: Database) {}

  @Get()
  async list(@Req() req: Request) {
    const user = actor(req);
    return (
      await this.database.pool.query(
        "SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC",
        [user.id],
      )
    ).rows;
  }

  @Patch(":id/read")
  async read(@Req() req: Request, @Param("id") id: string) {
    const user = actor(req);
    const notice = await this.database.pool.query(
      "SELECT target FROM notifications WHERE id=$1 AND user_id=$2",
      [id, user.id],
    );
    if (!notice.rowCount) throw new NotFoundException();
    const target: string = notice.rows[0].target;
    const destinations = [
      [
        "/messages?thread=",
        "SELECT id FROM conversation_threads WHERE id=$1 AND (buyer_id=$2 OR seller_id=$2)",
      ],
      [
        "/support?ticket=",
        "SELECT id FROM support_tickets WHERE id=$1 AND (owner_id=$2 OR assignee_id=$2)",
      ],
      [
        "/review?focus=submission-",
        "SELECT id FROM product_submissions WHERE id=$1 AND seller_id=$2",
      ],
      [
        "/review?focus=application-",
        "SELECT id FROM seller_applications WHERE id=$1 AND seller_id=$2",
      ],
    ];
    const match = destinations.find(([prefix]) => target.startsWith(prefix));
    if (match) {
      const objectId = target.slice(match[0].length);
      if (
        !/^[a-zA-Z0-9_-]+$/.test(objectId) ||
        !(await this.database.pool.query(match[1], [objectId, user.id]))
          .rowCount
      )
        throw new NotFoundException();
    } else if (
      user.role === "seller" &&
      (target === "/review?focus=shop" || target === "/review?focus=payout")
    ) {
      const query = target.endsWith("shop")
        ? "SELECT seller_id FROM shop_profiles WHERE seller_id=$1"
        : "SELECT seller_id FROM seller_payout_settings WHERE seller_id=$1";
      if (!(await this.database.pool.query(query, [user.id])).rowCount)
        throw new NotFoundException();
    } else throw new NotFoundException();
    const result = await this.database.pool.query(
      "UPDATE notifications SET read_at=COALESCE(read_at,now()) WHERE id=$1 AND user_id=$2 RETURNING *",
      [id, user.id],
    );
    if (!result.rowCount) throw new NotFoundException();
    return result.rows[0];
  }
}
