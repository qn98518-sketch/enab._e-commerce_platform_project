import { ConflictException, ForbiddenException } from "@nestjs/common";
import { emptyTrial, simulate, trialEvent } from "@enab/shared/admin";
import { z } from "zod";
import { validate } from "../account";
import { WorkspaceContext } from "../workspace/context";
const input = z
  .object({ revision: z.number().int().nonnegative(), event: trialEvent })
  .strict();
export class AdminTrial {
  constructor(readonly ctx: WorkspaceContext) {}
  run(actor: string, raw?: unknown) {
    const b = raw === undefined ? null : validate(input, raw);
    return this.ctx.tx(actor, async (c) => {
      const allowed = await c.query(
        "SELECT 1 FROM unnest($2::text[]) code WHERE enab.has_permission($1,code,NULL) LIMIT 1",
        [
          actor,
          ["admin.community.read", "admin.finance.read", "admin.system.read"],
        ],
      );
      if (!allowed.rowCount) throw new ForbiddenException();
      if (b)
        await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
          "trial:" + actor,
        ]);
      const row = (
        await c.query(
          "SELECT revision,state FROM enab.admin_trial WHERE actor_id=$1",
          [actor],
        )
      ).rows[0] ?? { state: emptyTrial(), revision: 0 };
      if (!b) return row;
      if (b.revision !== row.revision)
        throw new ConflictException(
          "Phiên thử đã thay đổi. Tải lại trước khi tiếp tục.",
        );
      let state;
      try {
        state = simulate(row.state, b.event);
      } catch (e) {
        throw new ConflictException((e as Error).message);
      }
      return (
        await c.query(
          `INSERT INTO enab.admin_trial(actor_id,state,revision) VALUES($1,$2,1)
   ON CONFLICT(actor_id) DO UPDATE SET state=excluded.state,revision=admin_trial.revision+1,updated_at=now()
   RETURNING revision,state`,
          [actor, JSON.stringify(state)],
        )
      ).rows[0];
    });
  }
}
