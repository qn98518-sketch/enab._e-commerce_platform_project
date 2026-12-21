-- Selective Cuog adaptation: no demo data/identities, no browser grants.
SET LOCAL lock_timeout='5s';
ALTER TABLE enab.draft_grant ADD COLUMN grant_days integer NOT NULL DEFAULT 30 CHECK(grant_days IN(1,7,30)), ADD COLUMN request_key uuid, ADD COLUMN request_hash text;
CREATE UNIQUE INDEX draft_grant_request ON enab.draft_grant(invited_by,request_key) WHERE request_key IS NOT NULL;
ALTER TABLE enab.listing ADD COLUMN assistance_revision integer NOT NULL DEFAULT 0, ADD COLUMN assistance_reviewed_revision integer NOT NULL DEFAULT 0, ADD COLUMN assistance_reviewed_by uuid REFERENCES enab.account(id), ADD COLUMN assistance_reviewed_at timestamptz;
ALTER TABLE enab.expense ADD COLUMN seller_revision integer NOT NULL DEFAULT 1;
ALTER TABLE enab.voucher ADD COLUMN seller_revision integer NOT NULL DEFAULT 1, ADD COLUMN seller_request_hash text;
ALTER TABLE enab.review ADD COLUMN reply_revision integer NOT NULL DEFAULT 0;
CREATE OR REPLACE FUNCTION enab.guard_voucher()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'enab'
AS $function$

DECLARE

    actor uuid := api_actor();

    manager boolean := has_permission(actor,'voucher.platform');

    action_name text;

BEGIN

    IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Dừng mã thay vì xóa lịch sử'; END IF;

    NEW.updated_at:=clock_timestamp();
    IF TG_OP='INSERT' THEN NEW.seller_revision:=1; ELSE NEW.seller_revision:=OLD.seller_revision+1; END IF;

    IF TG_OP='INSERT' THEN

        NEW.created_by := actor;

        NEW.published_at := NULL;

        IF NEW.enabled OR NEW.suspended_reason IS NOT NULL THEN

            RAISE EXCEPTION 'Tạo nháp, gắn SKU rồi mới bật';

        END IF;

        action_name := 'voucher.create';

    ELSE

        IF NEW.shop_id IS DISTINCT FROM OLD.shop_id OR NEW.id<>OLD.id OR NEW.created_by IS DISTINCT FROM OLD.created_by

           OR NEW.published_at IS DISTINCT FROM OLD.published_at THEN

            RAISE EXCEPTION 'Không sửa định danh, tác giả hoặc mốc công bố';

        END IF;

        IF OLD.suspended_reason IS DISTINCT FROM NEW.suspended_reason THEN

            IF NOT manager OR NEW.shop_id IS NULL OR NEW.enabled OR

               (to_jsonb(NEW)-ARRAY['enabled','updated_at','seller_revision','suspended_reason']) IS DISTINCT FROM

               (to_jsonb(OLD)-ARRAY['enabled','updated_at','seller_revision','suspended_reason']) THEN

                RAISE EXCEPTION 'Chỉ quản trị sàn được khóa hoặc gỡ khóa mã shop ở trạng thái tắt';

            END IF;

            action_name := CASE WHEN NEW.suspended_reason IS NULL THEN 'voucher.unlock' ELSE 'voucher.suspend' END;

        ELSIF OLD.published_at IS NOT NULL AND

              (to_jsonb(NEW)-ARRAY['enabled','updated_at','seller_revision']) IS DISTINCT FROM

              (to_jsonb(OLD)-ARRAY['enabled','updated_at','seller_revision']) THEN

            RAISE EXCEPTION 'Mã đã công bố chỉ được bật hoặc tắt. Dùng mã mới để đổi điều kiện';

        END IF;

    END IF;

    IF action_name IS NULL OR action_name='voucher.create' THEN

        IF (NEW.shop_id IS NULL AND NOT manager) OR

           (NEW.shop_id IS NOT NULL AND NOT has_permission(actor,'voucher.shop',NEW.shop_id)) THEN

            RAISE EXCEPTION 'Thiếu quyền quản lý mã ở phạm vi này';

        END IF;

        IF btrim(NEW.code)='' OR NEW.code<>btrim(NEW.code) THEN RAISE EXCEPTION 'Mã không hợp lệ'; END IF;

        IF NEW.enabled THEN

            IF NEW.suspended_reason IS NOT NULL OR NEW.max_discount=0 OR NEW.ends_at<=clock_timestamp()

               OR NEW.budget_vnd=0 THEN RAISE EXCEPTION 'Không đủ điều kiện bật mã'; END IF;

            NEW.published_at := coalesce(NEW.published_at,clock_timestamp());

        END IF;

        action_name := coalesce(action_name,CASE WHEN NEW.enabled THEN 'voucher.enable'

            WHEN OLD.enabled THEN 'voucher.pause' ELSE 'voucher.edit' END);

    END IF;

    INSERT INTO audit_event(actor_id,action,entity_type,entity_id,correlation_id,result,shop_id,reason)

    VALUES(actor,action_name,'voucher',NEW.id,gen_random_uuid(),'ok',NEW.shop_id,NEW.suspended_reason);

    RETURN NEW;

END $function$
;
CREATE FUNCTION enab.workspace_assistance_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $fn$
BEGIN
 IF NEW.status='submitted' AND OLD.status IS DISTINCT FROM 'submitted' AND NEW.assistance_revision<>NEW.assistance_reviewed_revision THEN RAISE EXCEPTION 'Owner must review helper changes'; END IF;
 IF NEW.status IN('approved','rejected','needs_info') AND OLD.status='submitted' AND EXISTS(SELECT FROM draft_grant g WHERE g.listing_id=NEW.id AND g.helper_id=api_actor() AND g.accepted_at IS NOT NULL) THEN RAISE EXCEPTION 'Helper cannot review own contribution' USING ERRCODE='42501'; END IF;
 IF OLD.status IN('draft','needs_info') AND NEW.status NOT IN('draft','needs_info') THEN
 UPDATE draft_grant SET status='completed',closed_reason='draft_closed' WHERE listing_id=NEW.id AND status IN('pending','active');
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION enab.workspace_assistance_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER workspace_assistance_guard BEFORE UPDATE ON enab.listing FOR EACH ROW EXECUTE FUNCTION enab.workspace_assistance_guard();

-- Only the selected image, not origin/KYC files, is visible to a live helper.
CREATE POLICY workspace_assisted_image ON enab.workspace_file FOR SELECT TO enab_app USING(
 purpose='product_image' AND EXISTS(SELECT FROM enab.product p JOIN enab.shop s ON s.id=p.shop_id JOIN enab.listing l ON l.product_id=p.id WHERE p.id=workspace_file.target_id AND (
 (s.owner_id=enab.api_actor() AND enab.has_permission(enab.api_actor(),'catalog.edit',s.id)) OR
 (enab.can_assist_draft(enab.api_actor(),l.id,false) AND l.draft_data->>'image'='image:'||workspace_file.id::text)
 )));
GRANT SELECT,INSERT,UPDATE ON enab.draft_grant TO enab_app;
GRANT EXECUTE ON FUNCTION enab.accept_draft_invite(uuid,uuid),enab.can_assist_draft(uuid,uuid,boolean) TO enab_app;
GRANT SELECT,INSERT,UPDATE ON enab.expense TO enab_app;
GRANT INSERT,UPDATE ON enab.voucher TO enab_app;
GRANT INSERT,DELETE ON enab.voucher_sku TO enab_app;
GRANT UPDATE(seller_reply,reply_by,replied_at,reply_revision) ON enab.review TO enab_app;
GRANT SELECT ON enab.refund TO enab_app;
