import { ForbiddenException, Inject, Injectable } from "@nestjs/common";
import { eq, and } from "drizzle-orm";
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
