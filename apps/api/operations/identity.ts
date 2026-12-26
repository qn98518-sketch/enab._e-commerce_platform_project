import type { Source } from "./sources";
const review =
  "case status when 'submitted' then 'Chờ duyệt' when 'appealed' then 'Chờ duyệt' when 'needs_info' then 'Cần bổ sung' when 'approved' then 'Đã duyệt' when 'rejected' then 'Từ chối' else status end";
const renew =
  "update enab.claim set valid_until=$5::date,reviewed_by=$4,reviewed_at=now(),decision_reason=$3 where id=$1 and xmin::text=$2 and status='approved' and valid_until is not null and $5::date>greatest(valid_until,now()) and consent_at is not null and submitted_by is distinct from $4";
export const identity: Record<string, Source> = {
  buyers: {
    sql: `select id,display_name,email,(select count(*) from enab.sales_order where buyer_id=a.id and completed_at is not null),created_at,case status when 'active' then 'Đang hoạt động' when 'locked' then 'Tạm khóa' else status end,xmin::text as rev from enab.account a where auth_subject not like 'local-admin:%'`,
    commands: {
      lock: "update enab.account set status='locked' where id=$1 and xmin::text=$2 and status='active'",
      activate:
        "update enab.account set status='active' where auth_subject not like 'local-admin:%' and id=$1 and xmin::text=$2 and status='locked'",
    },
  },
  "seller-app": {
    sql: `select id,legal_name,subject_type,applicant_id,submitted_at,${review},json_build_object('organization',organization_name,'authority',authority_basis,'until',authority_until,'previous',previous_id,'reason',reason,'evidence',case when evidence_ref is null then 'Chưa có minh chứng' else 'Đã nhận minh chứng – giới hạn truy cập' end) as record_details,xmin::text as rev from enab.application where status<>'draft'`,
    commands: Object.fromEntries(
      [
        ["approve", "approved"],
        ["reject", "rejected"],
        ["supplement", "needs_info"],
      ].map(([key, status]) => [
        key,
        `update enab.application set status='${status}',reason=$3,reviewed_at=now(),reviewed_by=$4 where id=$1 and xmin::text=$2 and status in ('submitted','appealed') and exists(select 1 from enab.account where id=applicant_id and status='active') and applicant_id<>$4 and legal_name<>'' returning applicant_id,legal_name`,
      ]),
    ),
  },
  representatives: {
    sql: `select id,legal_name,subject_type,authority_basis,authority_until,${review},xmin::text as rev from enab.application where subject_type='representative'`,
  },
  stores: {
    sql: `select id,name,owner_id,(select count(*) from enab.product where shop_id=s.id),'Marketplace',case status when 'active' then 'Đang hoạt động' when 'suspended' then 'Tạm khóa' else status end,xmin::text as rev from enab.shop s`,
    commands: {
      lock: "update enab.shop set status='suspended' where id=$1 and xmin::text=$2 and status='active'",
      activate:
        "update enab.shop set status='active' where id=$1 and xmin::text=$2 and status='suspended'",
    },
  },
  claims: {
    sql: `select id,shop_id,kind,sku_id,valid_until,${review},xmin::text as rev from enab.claim`,
    commands: Object.fromEntries(
      [
        ["approve", "approved"],
        ["reject", "rejected"],
        ["supplement", "needs_info"],
        ["revoke", "revoked"],
      ].map(([key, status]) => [
        key,
        `update enab.claim set status='${status}',decision_reason=$3,reviewed_at=now(),reviewed_by=$4 where id=$1 and xmin::text=$2 and submitted_by is distinct from $4 and ${key === "revoke" ? "status='approved'" : "status in ('submitted','appealed')"} ${key === "approve" ? "and consent_at is not null and (valid_until is null or valid_until>now())" : ""}`,
      ]),
    ),
  },
  "seller-evidence": {
    sql: `select id,legal_name,subject_type,case when evidence_ref is null then '—' else 'Đã nhận' end,reason,${review},xmin::text as rev from enab.application`,
  },
  "seller-versions": {
    sql: `select id,legal_name,previous_id,updated_at,reason,${review} from enab.application`,
  },
  "seller-diff": {
    sql: `select id,legal_name,previous_id,reason,updated_at,${review} from enab.application where previous_id is not null`,
  },
  "seller-master": {
    sql: `select a.id,a.legal_name,a.previous_id,s.name,a.subject_type,a.status from enab.application a left join enab.shop s on s.application_id=a.id`,
  },
  "buyer-history": {
    sql: "select id,buyer_id,order_no,source,created_at,status from enab.sales_order",
  },
  appeals: {
    sql: "select id,shop_id,kind,appeal_reason,updated_at,'Chờ xử lý',xmin::text as rev from enab.claim where appeal_reason is not null",
  },
  renewal: {
    sql: "select id,shop_id,kind,valid_until,reviewed_by,'Chờ xử lý',xmin::text as rev from enab.claim where valid_until is not null and status='approved'",
    commands: {
      renew,
      revoke:
        "update enab.claim set status='revoked',reviewed_by=$4,decision_reason=$3,reviewed_at=now() where id=$1 and xmin::text=$2 and status='approved' and submitted_by is distinct from $4",
    },
  },
};
identity.claims.commands!.renew = renew;
