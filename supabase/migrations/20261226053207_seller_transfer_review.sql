-- A transfer is a new registration with fresh evidence. Only a database
-- operator can record a transfer; the web/API roles have no access.
create table enab.seller_profile_transfer(
  source_id uuid primary key references enab.application(id),
  destination_id uuid unique not null references enab.application(id),
  shop_id uuid references enab.shop(id),
  created_at timestamptz not null default clock_timestamp(),
  check (source_id<>destination_id)
);
alter table enab.seller_profile_transfer enable row level security;
revoke all on enab.seller_profile_transfer from public,anon,authenticated,enab_app;

create or replace function enab.guard_seller_profile() returns trigger language plpgsql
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
      if has_table_privilege(current_user,'enab.seller_profile_transfer','INSERT') then
        if exists(select from enab.seller_profile_transfer t
          join enab.application dest on dest.id=t.destination_id
          where t.source_id=old.id and dest.subject_type=old.subject_type
          and dest.applicant_id<>old.applicant_id and dest.status in ('draft','needs_info')
          and not exists(select from enab.shop where application_id=old.id)
          and (t.shop_id is null or exists(select from enab.shop s where s.id=t.shop_id
            and s.status='pending' and s.application_id=dest.id and s.owner_id=dest.applicant_id))) then
          return new;
        end if;
      end if;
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
create or replace function enab.guard_single_shop() returns trigger language plpgsql
set search_path=pg_catalog,enab as $$
begin
  if tg_op='UPDATE' then
    if old.owner_deleted_at is null and old.status='active' and new.status='pending'
       and new.owner_deleted_at is null and new.owner_id<>old.owner_id
       and has_table_privilege(current_user,'enab.seller_profile_transfer','INSERT') then
      if exists(select from enab.seller_profile_transfer t
        join enab.application dest on dest.id=t.destination_id
        join enab.application src on src.id=t.source_id
        where t.shop_id=old.id and new.id=old.id and src.id=old.application_id
        and dest.id=new.application_id and dest.status='needs_info' and dest.retired_at is null
        and src.status='approved' and src.subject_type=dest.subject_type
        and dest.applicant_id=new.owner_id and src.applicant_id=old.owner_id
        and not exists(select from enab.shop where owner_id=new.owner_id and status<>'closed')) then
        return new;
      end if;
    end if;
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
