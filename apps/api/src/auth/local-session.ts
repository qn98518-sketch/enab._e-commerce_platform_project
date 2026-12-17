import { saveCredentials } from "../security/local-credentials";
import { randomBytes, randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/node-postgres";
import { localPool } from "../database/database";
import {
  users,
  stores,
  memberships,
  sessions,
  audits,
} from "../database/schema";
import { hashToken } from "./session.service";

// Only this local operator command can issue a fixture identity.
async function create(): Promise<void> {
  const pool = localPool(true);
  try {
    const userId = randomUUID(),
      storeId = randomUUID(),
      token = randomBytes(32).toString("hex");
    await drizzle(pool).transaction(async (tx) => {
      await tx.insert(users).values({
        id: userId,
        verifiedEmail: userId + "@example.test",
        supportAgent: process.argv.includes("--agent"),
      });
      await tx.insert(stores).values({ id: storeId, name: "Demo store" });
      await tx.insert(memberships).values({ userId, storeId, role: "owner" });
      await tx.insert(sessions).values({
        userId,
        digest: hashToken(token),
        expiresAt: new Date(Date.now() + 3600000),
      });
      await tx.insert(audits).values({
        actorId: userId,
        action: "session.created",
        requestId: randomUUID(),
      });
    });
    saveCredentials({
      userId,
      storeId,
      email: userId + "@example.test",
      token,
    });
  } finally {
    await pool.end();
  }
}
void create();
