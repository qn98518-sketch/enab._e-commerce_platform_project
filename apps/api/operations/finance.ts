import type { Source } from "./sources";
// Settlement and bank outcomes are owned by the existing payment handlers.
export const finance: Record<string, Source> = {
  payments: {
    sql: "select id,order_id,currency,amount,provider,status from enab.payment",
  },
  refunds: {
    sql: `select id,payment_id,case_id,amount,case when case_id is null then 'Hủy đơn' else 'Trả hàng' end,case when status='pending' and approved_at is null then 'Chờ duyệt' when status='pending' then 'Đã duyệt' when status='succeeded' then 'Đã hoàn tiền' else status end,xmin::text as rev from enab.refund`,
    commands: {
      approve:
        "update enab.refund set approved_by=$4,approved_at=now() where id=$1 and xmin::text=$2 and status='pending' and approved_at is null and length($3)>0",
      reject:
        "update enab.refund set status='failed',failure_code='rejected' where id=$1 and xmin::text=$2 and status='pending' and approved_at is null",
    },
  },
  payouts: {
    sql: "select id,shop_id,settlement_id,amount,provider,status from enab.payout",
  },
  "bank-accounts": {
    sql: "select id,shop_id,null,masked_label,case when verified_at is null then 'Chờ duyệt' else 'Đã xác minh' end from enab.payout_account",
  },
  "payment-callbacks": {
    sql: "select e.event_key,e.provider,e.correlation_id,p.amount,e.received_at,case when e.processed_at is not null then 'Đã xử lý' else coalesce(e.last_error_code,'Chờ xử lý') end from enab.external_event e left join enab.payment p on p.id=e.correlation_id",
  },
  "settlement-batches": {
    sql: "select id,'Marketplace',shop_id,starts_on||' – '||ends_on,net_vnd,status from enab.settlement_total",
  },
  "settlement-sources": {
    sql: "select l.id,l.kind,l.source_key,l.amount,t.net_vnd,t.status from enab.ledger_entry l left join enab.settlement_total t on t.id=l.settlement_id",
  },
  "payment-exceptions": {
    sql: "select id,external_ref,order_id,failure_code,amount,status from enab.payment where status='failed' or failure_code is not null",
  },
  reconcile: {
    sql: "select p.id,p.order_id,o.total,p.amount,p.amount-o.total,case when p.amount<>o.total then 'Cần xử lý' else p.status end from enab.payment p join enab.sales_order o on o.id=p.order_id",
  },
  "finance-report": {
    sql: "select min(id::text),date_trunc('month',created_at),provider,sum(amount),currency,status from enab.payment group by 2,3,5,6",
  },
};
