import { ConflictException, Inject, Injectable } from "@nestjs/common";
import { instant } from "../common/commerce";
import {
  SharedDb,
  AuthRequest,
  Page,
  Tx,
  log,
  one,
  rows,
  operator,
  shop,
  sql,
  z,
} from "./base";

const fee = z.int().min(0).max(1e12);
export const offer = z
  .strictObject({
    partner: z.string().trim().min(1).max(120),
    service: z.enum(["listing", "packing"]),
    startsAt: instant,
    endsAt: instant,
    feeVnd: fee,
    capacity: z.int().min(1).max(10000),
  })
  .refine(
    (b) =>
      Date.parse(b.startsAt) > Date.now() &&
      Date.parse(b.endsAt) > Date.parse(b.startsAt),
    { message: "Choose a future start and a later end.", path: ["startsAt"] },
  );
export type Offer = z.infer<typeof offer>;
export const booking = z.strictObject({
  requestKey: z.uuid(),
  slotId: z.uuid(),
  expectedFeeVnd: fee,
});
export type Booking = z.infer<typeof booking>;

const schedule = sql`s.partner,s.service,s.starts_at "startsAt",s.ends_at "endsAt",s.fee_vnd::float8 "feeVnd"`;
const details = sql`select r.id,r.slot_id "slotId",r.created_at "requestedAt",
 case when r.cancelled_at is null then 'reserved' else 'cancelled' end status,${schedule}
 from cuog.assistance_request r join cuog.assistance_slot s on s.id=r.slot_id`;
function conflict(field: string, reason: string): never {
  throw new ConflictException({ fields: { [field]: [reason] } });
}
function requestById(tx: Tx, store: string, id: string) {
  return one(tx, sql`${details} where r.shop_id=${store} and r.id=${id}`);
}

@Injectable()
export class AssistanceService {
  constructor(@Inject(SharedDb) private readonly db: SharedDb) {}
  publish(c: AuthRequest, b: Offer) {
    return this.db.run(c, async (tx) => {
      await operator(tx, c, "operations");
      const slot = await one<{ id: string }>(
        tx,
        sql`insert into cuog.assistance_slot(partner,service,starts_at,ends_at,fee_vnd,capacity,created_by)
 values(${b.partner},${b.service},${b.startsAt},${b.endsAt},${b.feeVnd},${b.capacity},actor()) returning id`,
      );
      await log(tx, c, "assistance_slot", slot.id, "assistance.published");
      return slot;
    });
  }
  slots(c: AuthRequest, p: Page) {
    return this.db.run(c, async (tx) => {
      await shop(tx, c, "shop.edit");
      const items = await rows(
        tx,
        sql`select s.id,${schedule},s.capacity-s.reserved remaining,
 case when s.reserved<s.capacity then 'available' else 'full' end status
 from cuog.assistance_slot s where s.starts_at>statement_timestamp()
 order by s.starts_at,s.id limit ${p.limit} offset ${p.offset}`,
      );
      return { items };
    });
  }
  reserve(c: AuthRequest, b: Booking) {
    return this.db.run(c, async (tx) => {
      const store = await shop(tx, c, "shop.edit");
      // Serialize retries before checking inventory, even if the first request took the last place.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${store + ":" + b.requestKey},0))`,
      );
      const [prior] = await rows<{ id: string; slot_id: string; fee: string }>(
        tx,
        sql`select r.id,r.slot_id,s.fee_vnd fee
 from cuog.assistance_request r join cuog.assistance_slot s on s.id=r.slot_id
 where r.shop_id=${store} and r.request_key=${b.requestKey}`,
      );
      if (prior) {
        if (
          prior.slot_id !== b.slotId.toLowerCase() ||
          Number(prior.fee) !== b.expectedFeeVnd
        )
          conflict("requestKey", "This key was used for another request.");
        return requestById(tx, store, prior.id);
      }
      // Recheck the quote and capacity under the slot lock. Rollback also releases any reservation.
      const [slot] = await rows(
        tx,
        sql`select fee_vnd,reserved,capacity from cuog.assistance_slot where id=${b.slotId} for update`,
      );
      if (!slot) conflict("slotId", "This partner slot is unavailable.");
      if (Number(slot.fee_vnd) !== b.expectedFeeVnd)
        conflict("expectedFeeVnd", "Check the displayed fee before booking.");
      const [held] = await rows(
        tx,
        sql`update cuog.assistance_slot set reserved=reserved+1
 where id=${b.slotId} and reserved<capacity and starts_at>clock_timestamp() returning id`,
      );
      if (!held)
        conflict(
          "slotId",
          "No capacity remains or the slot has started. Choose another time.",
        );
      const [created] = await rows<{ id: string }>(
        tx,
        sql`insert into cuog.assistance_request(shop_id,requester_id,slot_id,request_key)
 values(${store},actor(),${b.slotId},${b.requestKey}) on conflict do nothing returning id`,
      );
      if (!created)
        conflict("slotId", "Your shop has already reserved this slot.");
      await log(tx, c, "assistance_request", created.id, "assistance.reserved");
      return requestById(tx, store, created.id);
    });
  }
  history(c: AuthRequest, p: Page) {
    return this.db.run(c, async (tx) => ({
      items: await rows(
        tx,
        sql`${details} where r.shop_id=${await shop(tx, c, "shop.edit")}
 order by r.created_at desc,r.id limit ${p.limit} offset ${p.offset}`,
      ),
    }));
  }
  cancel(c: AuthRequest, id: string) {
    return this.db.run(c, async (tx) => {
      const store = await shop(tx, c, "shop.edit");
      const r = await one<{ slot_id: string; cancelled_at: Date | null }>(
        tx,
        sql`select slot_id,cancelled_at from cuog.assistance_request where id=${id} and shop_id=${store} for update`,
      );
      if (!r.cancelled_at) {
        const [released] = await rows(
          tx,
          sql`update cuog.assistance_slot set reserved=reserved-1 where id=${r.slot_id} and starts_at>clock_timestamp() returning id`,
        );
        if (!released) conflict("id", "This slot has started.");
        await tx.execute(
          sql`update cuog.assistance_request set cancelled_at=now() where id=${id}`,
        );
        await log(tx, c, "assistance_request", id, "assistance.cancelled");
      }
      return requestById(tx, store, id);
    });
  }
}
