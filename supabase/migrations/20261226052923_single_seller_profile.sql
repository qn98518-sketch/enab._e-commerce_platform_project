-- Historical registrations keep their immutable IDs, documents, orders and audit trail.
alter table enab.application add column retired_at timestamptz;
alter table enab.shop add column owner_deleted_at timestamptz,
  add constraint shop_owner_deleted_state check (owner_deleted_at is null or status='closed');

-- A previously closed shop alongside a newer active shop is history only.
update enab.application a set retired_at=s.updated_at
from enab.shop s where a.id=s.application_id and s.status='closed'
and exists(select 1 from enab.shop newer where newer.owner_id=s.owner_id
  and newer.status='active' and newer.published_at>s.published_at)
and not exists(select 1 from enab.shop other where other.application_id=a.id and other.status<>'closed');

create function enab.guard_seller_profile() returns trigger language plpgsql
set search_path=pg_catalog,enab as $$
begin
  if tg_op='UPDATE' then
    if old.retired_at is not null or new.subject_type is distinct from old.subject_type
       or new.applicant_id is distinct from old.applicant_id then
      raise exception 'Hồ sơ đã lưu trữ hoặc không được đổi tài khoản, vai trò' using errcode='23514';
    end if;
    if new.retired_at is not null and
      (new.applicant_id is distinct from enab.api_actor() or
       not exists(select 1 from enab.shop where application_id=new.id and owner_deleted_at is not null)
       or exists(select 1 from enab.shop where application_id=new.id and status<>'closed')) then
      raise exception 'Chỉ lưu trữ hồ sơ sau khi chủ sở hữu xóa shop' using errcode='23514';
    end if;
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('seller-admission:'||new.applicant_id::text,0));
  if new.retired_at is not null or exists(select from enab.application where applicant_id=new.applicant_id and retired_at is null) then
    raise exception 'Tài khoản đã có hồ sơ bán hàng' using errcode='23505';
  end if;
  return new;
end $$;
revoke all on function enab.guard_seller_profile() from public,anon,authenticated;
create trigger seller_profile_guard before insert or update on enab.application
for each row execute function enab.guard_seller_profile();

create function enab.guard_single_shop() returns trigger language plpgsql
set search_path=pg_catalog,enab as $$
begin
  if tg_op='UPDATE' then
    if old.owner_deleted_at is not null or new.owner_id is distinct from old.owner_id or new.application_id is distinct from old.application_id then
      raise exception 'Không thể mở lại shop đã xóa hoặc thay đổi chủ sở hữu trực tiếp' using errcode='23514';
    end if;
    if old.status='closed' and new.status<>'closed' and exists(
      select from enab.shop where owner_id=new.owner_id and id<>new.id and status<>'closed'
    ) then
      raise exception 'Tài khoản đã có gian hàng' using errcode='23505';
    end if;
    if new.owner_deleted_at is not null and (new.owner_id is distinct from enab.api_actor()
       or old.status<>'active' or new.status<>'closed') then
      raise exception 'Chỉ chủ shop đang hoạt động được xóa shop' using errcode='23514';
    end if;
  else
    perform pg_advisory_xact_lock(hashtextextended('seller-admission:'||new.owner_id::text,0));
    if new.owner_deleted_at is not null or exists(select 1 from enab.shop where owner_id=new.owner_id and status<>'closed') then
      raise exception 'Tài khoản đã có gian hàng' using errcode='23505';
    end if;
  end if;
  if exists(select from enab.application where id=new.application_id and retired_at is not null) then
    raise exception 'Hồ sơ bán hàng đã lưu trữ' using errcode='23514';
  end if;
  return new;
end $$;
revoke all on function enab.guard_single_shop() from public,anon,authenticated;
create trigger seller_shop_guard before insert or update of application_id,owner_id,status,owner_deleted_at on enab.shop
for each row execute function enab.guard_single_shop();
create unique index seller_application_shop on enab.shop(application_id);

-- Do not silently reassign existing registrations. The admission lock and
-- guards protect new registrations while legacy ownership is reconciled.
do $$
begin
  if not exists(select applicant_id from enab.application where retired_at is null group by applicant_id having count(*)>1) then
    create unique index seller_current_profile on enab.application(applicant_id) where retired_at is null;
  end if;
  if not exists(select owner_id from enab.shop where status<>'closed' group by owner_id having count(*)>1) then
    create unique index seller_current_shop on enab.shop(owner_id) where status<>'closed';
  end if;
end $$;
