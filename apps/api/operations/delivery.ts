import { ConflictException } from "@nestjs/common";
import type { PoolClient } from "pg";
export async function dispatch(
  client: PoolClient,
  action: string,
  id: string,
  revision: number,
  reason: string,
) {
  const shipment = (
    await client.query(
      "select order_id,status from enab.shipment where id=$1 and xmin::text=$2 for update",
      [id, String(revision)],
    )
  ).rows[0];
  if (!shipment) throw new ConflictException();
  const order = shipment.order_id;
  await client.query("SET LOCAL enab.event_source='backend'");
  if (action === "handover" && shipment.status === "packed") {
    await client.query("update enab.shipment set handover_ref=$1 where id=$2", [
      reason,
      id,
    ]);
    await client.query("select enab.order_transition($1,'shipping',$2)", [
      order,
      reason,
    ]);
  } else if (
    shipment.status === "shipping" &&
    (action === "delivered" || action === "failed")
  ) {
    await client.query(
      "update enab.shipment set status=$1,delivered_at=case when $1='delivered' then now() end,failure_reason=case when $1='failed' then $2 end where id=$3",
      [action, reason, id],
    );
    if (action === "failed")
      await client.query(
        "select enab.order_transition($1,'failed_delivery',$2)",
        [order, reason],
      );
    else if (
      !(
        await client.query(
          "select id from enab.shipment where order_id=$1 and status<>'delivered'",
          [order],
        )
      ).rowCount
    )
      await client.query("select enab.order_transition($1,'delivered',$2)", [
        order,
        reason,
      ]);
  } else throw new ConflictException();
  await client.query(
    "insert into enab.shipment_event(shipment_id,event_key,status,reason,occurred_at) select id,gen_random_uuid()::text,status,$2,now() from enab.shipment where id=$1",
    [id, reason],
  );
}
export async function release(
  client: PoolClient,
  id: string,
  revision: number,
  reject: boolean,
) {
  const result = await client.query(
    `select r.slot_id,w.status,coalesce(w.version,0) as version from cuog.assistance_request r left join admin_ops.assistance w on w.id=r.id where r.id=$1 and cancelled_at is null for update of r`,
    [id],
  );
  const row = result.rows[0];
  if (
    !row ||
    row.version !== revision ||
    !(
      reject ? [null, "Đã phân công"] : ["Đã phân công", "Đã hẹn", "Đang xử lý"]
    ).includes(row.status)
  )
    throw new ConflictException();
  await client.query(
    "update cuog.assistance_request set cancelled_at=now() where id=$1",
    [id],
  );
  if (
    !(
      await client.query(
        "update cuog.assistance_slot set reserved=reserved-1 where id=$1 and reserved>0",
        [row.slot_id],
      )
    ).rowCount
  )
    throw new ConflictException();
  await client.query(
    "insert into admin_ops.assistance(id,status,version) values($1,$2,1) on conflict(id) do update set status=excluded.status,version=admin_ops.assistance.version+1",
    [id, reject ? "Từ chối" : "Hủy"],
  );
}
