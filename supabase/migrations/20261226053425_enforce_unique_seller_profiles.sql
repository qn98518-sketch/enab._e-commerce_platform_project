create unique index if not exists seller_current_profile on enab.application(applicant_id) where retired_at is null;
create unique index if not exists seller_current_shop on enab.shop(owner_id) where status<>'closed';
