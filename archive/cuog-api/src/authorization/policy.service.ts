import { ForbiddenException, Inject, Injectable } from "@nestjs/common";
import { eq, and, sql } from "drizzle-orm";
import { memberships } from "../database/schema";
import { Database } from "../database/database";

type Role = typeof memberships.$inferSelect.role;
@Injectable()
export class PolicyService {
  constructor(@Inject(Database) private readonly database: Database) {}
  async requireMembership(
    userId: string,
    storeId: string,
    allowed: readonly Role[],
    db: Pick<Database["db"], "select"> = this.database.db,
  ): Promise<Role> {
    if (process.env.ENAB_DATABASE === "shared") {
      const result = await this.database.db.execute(
        sql`select case when owner_id=${userId} then 'owner' else 'staff' end role from enab.shop s where s.id=${storeId} and exists(select from enab.permissions p where enab.has_permission(${userId},p.code,s.id) and p.scope in ('shop','owner'))`,
      );
      const role = result.rows[0]?.role as Role;
      if (!role || !allowed.includes(role)) throw new ForbiddenException();
      return role;
    }
    const [member] = await db
      .select({ role: memberships.role })
      .from(memberships)
      .where(
        and(eq(memberships.userId, userId), eq(memberships.storeId, storeId)),
      );
    if (!member || !allowed.includes(member.role))
      throw new ForbiddenException();
    return member.role;
  }
}
