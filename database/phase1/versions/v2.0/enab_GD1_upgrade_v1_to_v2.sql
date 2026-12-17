-- enab. 2.0 | Chỉ dùng để nâng cấp schema 1.0 (44 bảng).
-- Sao lưu trước khi chạy. Chạy toàn bộ tệp bằng tài khoản sở hữu schema.
-- DDL trong cùng một giao dịch. Không tự gán quyền quản trị cho tài khoản cũ.
BEGIN;
SET LOCAL search_path = enab, pg_catalog;
SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
    IF to_regclass('enab.account') IS NULL OR to_regclass('enab.shop_role') IS NULL
       OR to_regclass('enab.settlement_total') IS NULL THEN
        RAISE EXCEPTION 'Cần schema enab 1.0. Với CSDL trống, dùng bản cài mới.';
    END IF;
    IF to_regclass('enab.schema_version') IS NOT NULL THEN
        RAISE EXCEPTION 'Đã có lịch sử nâng cấp. Kiểm tra enab.schema_version.';
    END IF;
END $$;

CREATE TABLE schema_version (
    version text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
);

-- 1. Danh tính, thông tin liên hệ và hồ sơ pháp lý
ALTER TABLE account
    ADD COLUMN avatar_key text,
    ADD COLUMN phone_e164 text CHECK (phone_e164 ~ '^[+][1-9][0-9]{6,14}$'),
    ADD COLUMN email_verified_at timestamptz,
    ADD COLUMN phone_verified_at timestamptz,
    ADD COLUMN locale text NOT NULL DEFAULT 'vi-VN',
    ADD COLUMN time_zone text NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    ADD COLUMN last_login_at timestamptz,
    ADD COLUMN closed_at timestamptz,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
    ADD CONSTRAINT phone_verification CHECK (phone_verified_at IS NULL OR phone_e164 IS NOT NULL);

CREATE FUNCTION reset_contact_verification() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, enab AS $$
BEGIN
    IF lower(btrim(NEW.email)) IS DISTINCT FROM lower(btrim(OLD.email)) THEN
        NEW.email_verified_at := NULL;
    END IF;
    IF NEW.phone_e164 IS DISTINCT FROM OLD.phone_e164 THEN
        NEW.phone_verified_at := NULL;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER account_contact BEFORE UPDATE ON account
FOR EACH ROW EXECUTE FUNCTION reset_contact_verification();

CREATE TABLE account_identity (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id uuid NOT NULL REFERENCES account,
    issuer text NOT NULL CHECK (btrim(issuer) <> ''),
    subject text NOT NULL CHECK (issuer = 'legacy' OR btrim(subject) <> ''),
    linked_at timestamptz NOT NULL DEFAULT now(),
    disabled_at timestamptz,
    UNIQUE (issuer, subject)
);
CREATE INDEX identity_account ON account_identity(account_id);
-- auth_subject vẫn là định danh gốc cho ứng dụng cũ. Không suy diễn nhà cung cấp.
CREATE FUNCTION link_original_subject() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, enab AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF OLD.auth_subject IS DISTINCT FROM NEW.auth_subject THEN
            RAISE EXCEPTION 'Định danh gốc bất biến. Dùng account_identity để liên kết thêm.';
        END IF;
        RETURN NEW;
    END IF;
    INSERT INTO account_identity(account_id,issuer,subject)
    VALUES (NEW.id,'legacy',NEW.auth_subject);
    RETURN NEW;
END $$;
INSERT INTO account_identity(account_id,issuer,subject)
SELECT id,'legacy',auth_subject FROM account;
CREATE TRIGGER link_login AFTER INSERT OR UPDATE OF auth_subject ON account
FOR EACH ROW EXECUTE FUNCTION link_original_subject();

CREATE TABLE notification_preference (
    user_id uuid REFERENCES account,
    topic text CHECK (btrim(topic) <> ''),
    channel text CHECK (channel IN ('in_app','email','push','sms')),
    enabled boolean NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id,topic,channel)
);
ALTER TABLE address
    ADD COLUMN label text,
    ADD COLUMN country_code text NOT NULL DEFAULT 'VN' CHECK (country_code ~ '^[A-Z]{2}$'),
    ADD COLUMN province_code text,
    ADD COLUMN ward_code text,
    ADD COLUMN ward_name text,
    ADD COLUMN postal_code text,
    ADD COLUMN delivery_note text,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX address_owner ON address(account_id);
ALTER TABLE payment_method
    ADD COLUMN is_default boolean NOT NULL DEFAULT false,
    ADD COLUMN removed_at timestamptz,
    ADD COLUMN created_at timestamptz;
ALTER TABLE payment_method ALTER COLUMN created_at SET DEFAULT now();
CREATE UNIQUE INDEX payment_default ON payment_method(account_id) WHERE is_default AND removed_at IS NULL;
ALTER TABLE application
    ADD COLUMN authority_basis text,
    ADD COLUMN authority_until date,
    ADD COLUMN organization_name text,
    ADD COLUMN registration_ref text,
    ADD COLUMN submitted_at timestamptz,
    ADD COLUMN reviewed_by uuid REFERENCES account,
    ADD COLUMN reviewed_at timestamptz,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
    ADD CONSTRAINT application_previous_owner FOREIGN KEY (previous_id,applicant_id)
        REFERENCES application(id,applicant_id),
    ADD CONSTRAINT no_self_application_review CHECK (reviewed_by IS DISTINCT FROM applicant_id);
CREATE INDEX application_queue ON application(status,submitted_at);
ALTER TABLE shop
    ADD COLUMN slug text CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    ADD COLUMN support_email text,
    ADD COLUMN support_phone text,
    ADD COLUMN logo_key text,
    ADD COLUMN cover_key text,
    ADD COLUMN description text,
    ADD COLUMN published_at timestamptz,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
    ADD CONSTRAINT shop_slug UNIQUE (slug);

-- 2. RBAC. Vai trò theo tài nguyên không được gán qua account_roles.
CREATE TABLE roles (
    code text PRIMARY KEY CHECK (code ~ '^[a-z][a-z0-9_]*$'),
    scope text NOT NULL CHECK (scope IN ('system','shop','owner','self')),
    label text NOT NULL,
    enabled boolean NOT NULL DEFAULT true,
    UNIQUE (code,scope)
);
CREATE TABLE permissions (
    code text PRIMARY KEY CHECK (code ~ '^[a-z][a-z0-9_.]+$'),
    scope text NOT NULL CHECK (scope IN ('system','shop','owner','self')),
    label text NOT NULL,
    UNIQUE (code,scope)
);
CREATE TABLE role_permissions (
    role_code text,
    permission_code text,
    scope text NOT NULL,
    PRIMARY KEY (role_code,permission_code),
    FOREIGN KEY (role_code,scope) REFERENCES roles(code,scope),
    FOREIGN KEY (permission_code,scope) REFERENCES permissions(code,scope)
);
INSERT INTO roles(code,scope,label) VALUES
    ('buyer','self','Người mua'),
    ('seller_owner','owner','Chủ gian hàng'),
    ('catalog','shop','Nhân viên sản phẩm'),
    ('orders','shop','Nhân viên đơn hàng'),
    ('finance','shop','Nhân viên tài chính'),
    ('support','shop','Nhân viên chăm sóc khách hàng'),
    ('admin','system','Quản trị tài khoản'),
    ('verification_officer','system','Xét duyệt hồ sơ và nhãn'),
    ('moderator','system','Kiểm duyệt nội dung'),
    ('super_admin','system','Quản lý cấp quyền hệ thống');
INSERT INTO permissions(code,scope,label) VALUES
    ('profile.manage','self','Quản lý hồ sơ cá nhân'),
    ('cart.manage','self','Quản lý giỏ của mình'),
    ('order.place','self','Xác nhận đơn mua'),
    ('order.mine','self','Xem và yêu cầu hậu mãi cho đơn của mình'),
    ('shop.edit','owner','Sửa thông tin gian hàng'),
    ('staff.manage','owner','Quản lý nhân sự gian hàng'),
    ('draft.delegate','owner','Mời và thu hồi người hỗ trợ'),
    ('listing.submit','owner','Gửi sản phẩm để duyệt'),
    ('payout.destination','owner','Đổi nơi nhận tiền sau xác thực lại'),
    ('catalog.edit','shop','Soạn nội dung sản phẩm'),
    ('stock.manage','shop','Cập nhật tồn kho'),
    ('order.fulfill','shop','Xử lý đơn và bàn giao'),
    ('finance.read','shop','Đọc báo cáo và đối soát'),
    ('expense.manage','shop','Quản lý chi phí tự nhập'),
    ('inbox.reply','shop','Trả lời người mua'),
    ('return.respond','shop','Phản hồi yêu cầu trả hàng'),
    ('account.manage','system','Quản lý trạng thái tài khoản'),
    ('application.review','system','Xét hồ sơ bán hàng'),
    ('claim.review','system','Xét nhãn xác minh'),
    ('content.moderate','system','Kiểm duyệt nội dung'),
    ('listing.review','system','Xét nội dung sản phẩm'),
    ('system.grant','system','Quản lý gán vai trò hệ thống');
INSERT INTO role_permissions(role_code,permission_code,scope)
SELECT CASE scope WHEN 'self' THEN 'buyer' ELSE 'seller_owner' END,code,scope
FROM permissions WHERE scope IN ('owner','self');
INSERT INTO role_permissions(role_code,permission_code,scope) VALUES
    ('catalog','catalog.edit','shop'), ('catalog','stock.manage','shop'),
    ('orders','order.fulfill','shop'), ('finance','finance.read','shop'),
    ('finance','expense.manage','shop'), ('support','inbox.reply','shop'),
    ('support','return.respond','shop'), ('admin','account.manage','system'),
    ('verification_officer','application.review','system'),
    ('verification_officer','claim.review','system'),
    ('moderator','content.moderate','system'), ('moderator','listing.review','system'),
    ('super_admin','system.grant','system');
-- Chủ shop kế thừa đúng các quyền nhân viên nêu ở trên, không tự nhận quyền mới.
INSERT INTO roles(code,scope,label) VALUES ('owner_operations','shop','Nghiệp vụ của chủ shop');
INSERT INTO role_permissions(role_code,permission_code,scope)
SELECT 'owner_operations',code,scope FROM permissions WHERE scope='shop';

CREATE TABLE account_roles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES account,
    role_code text NOT NULL,
    scope text GENERATED ALWAYS AS ('system'::text) STORED,
    granted_by uuid NOT NULL REFERENCES account,
    granted_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz,
    revoked_by uuid REFERENCES account,
    revoked_at timestamptz,
    reason text NOT NULL CHECK (btrim(reason) <> ''),
    revoke_reason text,
    FOREIGN KEY (role_code,scope) REFERENCES roles(code,scope),
    CHECK (user_id <> granted_by),
    CHECK (expires_at IS NULL OR expires_at > granted_at),
    CHECK ((revoked_at IS NULL) = (revoked_by IS NULL)),
    CHECK (revoked_at IS NULL OR (revoked_at >= granted_at AND coalesce(btrim(revoke_reason),'') <> ''))
);


ALTER TABLE shop_role
    DROP CONSTRAINT shop_role_role_check,
    ADD COLUMN scope text GENERATED ALWAYS AS ('shop'::text) STORED,
    ADD COLUMN granted_by uuid REFERENCES account,
    ADD COLUMN granted_at timestamptz,
    ADD COLUMN expires_at timestamptz,
    ADD COLUMN revoked_by uuid REFERENCES account,
    ADD COLUMN reason text,
    ADD COLUMN revoke_reason text,
    ADD CONSTRAINT shop_role_scope FOREIGN KEY (role,scope) REFERENCES roles(code,scope),
    ADD CONSTRAINT shop_role_assignable CHECK (role <> 'owner_operations'),
    ADD CONSTRAINT shop_role_time CHECK (expires_at IS NULL OR expires_at > granted_at),
    ADD CONSTRAINT shop_role_revoked CHECK (revoked_at IS NULL OR granted_at IS NULL OR revoked_at >= granted_at);
ALTER TABLE shop_role ALTER COLUMN granted_at SET DEFAULT now();
CREATE INDEX shop_role_user ON shop_role(user_id,shop_id) WHERE revoked_at IS NULL;

-- Nhật ký tự động cho thay đổi vai trò. Thông tin cũ không có người cấp được để NULL.
CREATE TABLE role_history (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    scope text NOT NULL,
    user_id uuid NOT NULL REFERENCES account,
    shop_id uuid REFERENCES shop,
    role_code text NOT NULL REFERENCES roles,
    event text NOT NULL CHECK (event IN ('import','grant','change','revoke')),
    actor_id uuid REFERENCES account,
    happened_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz,
    reason text
);
INSERT INTO role_history(scope,user_id,shop_id,role_code,event,reason)
SELECT 'shop',user_id,shop_id,role,'import',
       CASE WHEN revoked_at IS NULL THEN 'v1' ELSE 'v1 revoked ' || revoked_at::text END
FROM shop_role;
CREATE INDEX role_history_user ON role_history(user_id,happened_at DESC);

-- Chỉ chủ shop đang hoạt động cấp vai trò nhân viên mới.
-- Dịch vụ phải gắn granted_by/revoked_by theo phiên, cấm client tự ghi.
CREATE FUNCTION log_grant() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, enab AS $$
DECLARE
    current_row jsonb := to_jsonb(NEW);
    previous_row jsonb := to_jsonb(OLD);
    action_name text;
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Thu hồi quyền bằng revoked_at thay cho xóa';
    END IF;
    IF TG_OP = 'UPDATE' AND
       (OLD.user_id <> NEW.user_id OR previous_row->>'shop_id' IS DISTINCT FROM current_row->>'shop_id'
        OR previous_row->>'role' IS DISTINCT FROM current_row->>'role'
        OR previous_row->>'role_code' IS DISTINCT FROM current_row->>'role_code') THEN
        RAISE EXCEPTION 'Không đổi chủ thể hay vai trò của lần cấp cũ';
    END IF;
    IF TG_OP='UPDATE' AND OLD.revoked_at IS NOT NULL AND TG_TABLE_NAME='account_roles' THEN
        RAISE EXCEPTION 'Tạo lần cấp mới cho quyền hệ thống đã thu hồi';
    END IF;
    IF NEW.revoked_at IS NOT NULL THEN
        IF NEW.revoked_by IS NULL OR coalesce(btrim(NEW.revoke_reason),'') = '' THEN
            RAISE EXCEPTION 'Thiếu người thu hồi hoặc lý do';
        END IF;
        action_name := 'revoke';
    ELSE
        IF NEW.revoked_by IS NOT NULL OR NEW.granted_by IS NULL OR NEW.granted_at IS NULL OR coalesce(btrim(NEW.reason),'') = '' THEN
            RAISE EXCEPTION 'Thiếu thông tin cấp quyền';
        END IF;
        action_name := CASE WHEN TG_OP='INSERT' OR OLD.revoked_at IS NOT NULL THEN 'grant' ELSE 'change' END;
    END IF;
    IF TG_TABLE_NAME='shop_role' AND action_name <> 'revoke' AND NOT EXISTS (
        SELECT 1 FROM shop s JOIN account a ON a.id=s.owner_id
        WHERE s.id=(current_row->>'shop_id')::uuid AND s.owner_id=NEW.granted_by
          AND s.status='active' AND a.status='active'
    ) THEN
        RAISE EXCEPTION 'Chỉ chủ gian hàng đang hoạt động được cấp quyền nhân viên';
    END IF;
    INSERT INTO role_history(scope,user_id,shop_id,role_code,event,actor_id,expires_at,reason)
    VALUES (NEW.scope,NEW.user_id,(current_row->>'shop_id')::uuid,
        coalesce(current_row->>'role_code',current_row->>'role'),action_name,
        CASE WHEN action_name='revoke' THEN NEW.revoked_by ELSE NEW.granted_by END,
        NEW.expires_at,CASE WHEN action_name='revoke' THEN NEW.revoke_reason ELSE NEW.reason END);
    RETURN NEW;
END $$;
CREATE TRIGGER system_grant_log AFTER INSERT OR UPDATE OR DELETE ON account_roles
FOR EACH ROW EXECUTE FUNCTION log_grant();
CREATE TRIGGER shop_grant_log AFTER INSERT OR UPDATE OR DELETE ON shop_role
FOR EACH ROW EXECUTE FUNCTION log_grant();

CREATE UNIQUE INDEX one_system_grant ON account_roles(user_id,role_code) WHERE revoked_at IS NULL;

-- p_target là mã tài khoản đối với self, mã shop đối với shop/owner, NULL đối với system.
-- Lấy p_actor từ phiên máy chủ. Không cho phía trình duyệt tự truyền danh tính.
CREATE FUNCTION has_permission(p_actor uuid, p_permission text, p_target uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog, enab AS $$
    SELECT EXISTS (
        SELECT 1
        FROM account a
        JOIN role_permissions rp ON rp.permission_code = p_permission
        JOIN roles r ON r.code = rp.role_code AND r.enabled
        WHERE a.id = p_actor AND a.status = 'active' AND (
            (r.scope = 'self' AND r.code = 'buyer' AND p_target = p_actor)
            OR (r.scope = 'system' AND p_target IS NULL AND EXISTS (
                SELECT 1 FROM account_roles ar
                WHERE ar.user_id = a.id AND ar.role_code = r.code
                  AND ar.granted_at <= statement_timestamp() AND ar.revoked_at IS NULL
                  AND (ar.expires_at IS NULL OR ar.expires_at > statement_timestamp())
            ))
            OR (r.scope IN ('owner','shop') AND EXISTS (
                SELECT 1 FROM shop s
                WHERE s.id = p_target AND s.status = 'active' AND (
                    (r.code IN ('seller_owner','owner_operations') AND s.owner_id = a.id)
                    OR (r.scope = 'shop' AND EXISTS (
                        SELECT 1 FROM shop_role sr
                        WHERE sr.user_id = a.id AND sr.shop_id = s.id AND sr.role = r.code
                          AND sr.revoked_at IS NULL
                          AND (sr.granted_at IS NULL OR sr.granted_at <= statement_timestamp())
                          AND (sr.expires_at IS NULL OR sr.expires_at > statement_timestamp())
                    ))
                )
            ))
        )
    );
$$;

-- 3. Duyệt hồ sơ, nhãn, bản nháp và dữ liệu sản phẩm
ALTER TABLE claim
    ADD COLUMN submitted_by uuid REFERENCES account,
    ADD COLUMN reviewed_by uuid REFERENCES account,
    ADD COLUMN reviewed_at timestamptz,
    ADD COLUMN decision_reason text,
    ADD COLUMN appeal_reason text,
    ADD COLUMN consent_by uuid REFERENCES account,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
    ADD CONSTRAINT independent_claim_review CHECK (submitted_by <> reviewed_by);
ALTER TABLE listing
    ADD COLUMN created_by uuid REFERENCES account,
    ADD COLUMN updated_by uuid REFERENCES account,
    ADD COLUMN submitted_at timestamptz,
    ADD COLUMN reviewed_by uuid REFERENCES account,
    ADD COLUMN reviewed_at timestamptz,
    ADD COLUMN created_at timestamptz,
    ADD CONSTRAINT independent_listing_review CHECK (created_by <> reviewed_by);
ALTER TABLE listing ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE listing_image
    ADD COLUMN mime_type text CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
    ADD COLUMN byte_size bigint CHECK (byte_size > 0);
ALTER TABLE sku
    ADD COLUMN barcode text,
    ADD COLUMN variant_options jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(variant_options) = 'object'),
    ADD COLUMN image_key text,
    ADD COLUMN image_alt text,
    ADD COLUMN unit text NOT NULL DEFAULT 'item',
    ADD COLUMN weight_g integer CHECK (weight_g > 0),
    ADD COLUMN lead_days integer CHECK (lead_days >= 0),
    ADD COLUMN capacity_period_days integer CHECK (capacity_period_days > 0),
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
    ADD CONSTRAINT variant_image_alt CHECK (image_key IS NULL OR coalesce(btrim(image_alt),'') <> '');
CREATE INDEX sku_shop_available ON sku(shop_id,price,id) WHERE active AND stock > held;

CREATE TABLE inventory_event (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sku_id uuid NOT NULL REFERENCES sku,
    item_id uuid REFERENCES order_item,
    actor_id uuid REFERENCES account,
    event_key text NOT NULL UNIQUE,
    action text NOT NULL CHECK (action IN ('opening','receipt','hold','release','ship','return','adjust')),
    stock_delta integer NOT NULL,
    held_delta integer NOT NULL,
    reason text,
    occurred_at timestamptz NOT NULL DEFAULT now(),
    CHECK (stock_delta <> 0 OR held_delta <> 0 OR action = 'opening'),
    CHECK (action <> 'adjust' OR coalesce(btrim(reason),'') <> '')
);
CREATE INDEX inventory_by_sku ON inventory_event(sku_id,occurred_at DESC,id DESC);
INSERT INTO inventory_event(sku_id,event_key,action,stock_delta,held_delta)
SELECT id,'opening:' || id,'opening',stock,held FROM sku;

ALTER TABLE draft_grant
    ADD COLUMN accepted_at timestamptz,
    ADD COLUMN revoked_at timestamptz,
    ADD COLUMN revoked_by uuid REFERENCES account,
    ADD COLUMN closed_reason text,
    ADD CONSTRAINT accepted_in_window CHECK (accepted_at IS NULL OR
        (helper_id IS NOT NULL AND accepted_at >= invited_at AND accepted_at < invite_until));
ALTER TABLE cart_invite
    ADD COLUMN revoked_by uuid REFERENCES account,
    ADD COLUMN closed_reason text;
CREATE INDEX invite_open ON cart_invite(cart_id,helper_id,expires_at) WHERE revoked_at IS NULL;
CREATE INDEX grants_by_listing ON draft_grant(listing_id,expires_at);

-- Phiên bản 1 không lưu thời điểm nhận quyền sửa. Yêu cầu xác nhận lại trước khi dùng.
CREATE FUNCTION can_assist_draft(p_actor uuid, p_listing uuid, p_edit boolean)
RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog, enab AS $$
    SELECT EXISTS (
        SELECT 1 FROM draft_grant g
        JOIN account a ON a.id=g.helper_id AND a.status='active'
        JOIN listing l ON l.id=g.listing_id
        JOIN product p ON p.id=l.product_id
        JOIN shop s ON s.id=p.shop_id AND s.owner_id=g.invited_by
        WHERE a.id=p_actor AND g.listing_id=p_listing AND p_edit IS NOT NULL
          AND l.status IN ('draft','needs_info') AND g.status='active'
          AND g.revoked_at IS NULL AND g.accepted_at >= g.invited_at
          AND g.accepted_at < g.invite_until AND g.accepted_at <= statement_timestamp()
          AND g.expires_at > statement_timestamp() AND (NOT p_edit OR g.can_edit)
          AND has_permission(g.invited_by,'draft.delegate',s.id)
    );
$$;
CREATE FUNCTION can_assist_cart(p_actor uuid, p_cart uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog, enab AS $$
    SELECT EXISTS (
        SELECT 1 FROM cart_invite i
        JOIN cart c ON c.id=i.cart_id AND c.status='open' AND c.kind='shared'
        JOIN account a ON a.id=i.helper_id AND a.status='active'
        WHERE a.id=p_actor AND c.id=p_cart AND i.revoked_at IS NULL
          AND i.accepted_at <= statement_timestamp() AND i.expires_at > statement_timestamp()
          AND has_permission(c.owner_id,'cart.manage',c.owner_id)
    );
$$;

-- 4. Ưu đãi và đơn mua
ALTER TABLE voucher
    ADD COLUMN budget_vnd bigint CHECK (budget_vnd >= 0),
    ADD COLUMN max_uses integer CHECK (max_uses > 0),
    ADD COLUMN per_user_limit integer CHECK (per_user_limit > 0),
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
CREATE TABLE voucher_sku (
    voucher_id uuid REFERENCES voucher,
    sku_id uuid REFERENCES sku,
    PRIMARY KEY (voucher_id,sku_id)
);
CREATE FUNCTION check_voucher_scope() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, enab AS $$
DECLARE
    owner_shop uuid;
BEGIN
    SELECT shop_id INTO owner_shop FROM voucher WHERE id=NEW.voucher_id FOR SHARE;
    IF owner_shop IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM sku WHERE id=NEW.sku_id AND shop_id=owner_shop
    ) THEN
        RAISE EXCEPTION 'SKU ngoài phạm vi ưu đãi';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER voucher_scope BEFORE INSERT OR UPDATE ON voucher_sku
FOR EACH ROW EXECUTE FUNCTION check_voucher_scope();

ALTER TABLE sales_order
    ADD COLUMN order_no bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
    ADD COLUMN request_hash text,
    ADD COLUMN currency text NOT NULL DEFAULT 'VND' CHECK (currency='VND'),
    ADD COLUMN shop_name_snapshot text,
    ADD COLUMN voucher_code_snapshot text,
    ADD COLUMN fee_breakdown jsonb CHECK (jsonb_typeof(fee_breakdown)='object'),
    ADD COLUMN buyer_note text,
    ADD COLUMN confirm_by timestamptz,
    ADD COLUMN handover_by timestamptz,
    ADD COLUMN cancelled_at timestamptz,
    ADD COLUMN cancel_reason text,
    ADD COLUMN completed_at timestamptz,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE order_item
    ADD COLUMN sku_code_snapshot text,
    ADD COLUMN allocated_discount bigint CHECK (allocated_discount BETWEEN 0 AND unit_price * quantity),
    ADD CONSTRAINT item_sku_pair UNIQUE (id,sku_id);
ALTER TABLE inventory_event ADD CONSTRAINT event_item_sku
    FOREIGN KEY (item_id,sku_id) REFERENCES order_item(id,sku_id);

CREATE TABLE voucher_use (
    order_id uuid PRIMARY KEY REFERENCES sales_order,
    voucher_id uuid NOT NULL REFERENCES voucher,
    buyer_id uuid NOT NULL REFERENCES account,
    amount bigint NOT NULL CHECK (amount > 0),
    status text NOT NULL CHECK (status IN ('held','redeemed','released')),
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (order_id,buyer_id) REFERENCES sales_order(id,buyer_id)
);
CREATE INDEX voucher_usage ON voucher_use(voucher_id,buyer_id) WHERE status IN ('held','redeemed');
ALTER TABLE sales_order ADD CONSTRAINT order_voucher_link UNIQUE (id,voucher_id);
ALTER TABLE voucher_use ADD CONSTRAINT same_order_voucher FOREIGN KEY (order_id,voucher_id)
    REFERENCES sales_order(id,voucher_id);
CREATE INDEX order_events_time ON order_event(order_id,occurred_at,id);
CREATE INDEX cart_item_sku ON cart_item(sku_id);
CREATE INDEX order_item_sku ON order_item(sku_id,order_id);

-- 5. Phân bổ theo kiện, theo dõi giao nhận và xử lý hậu mãi
ALTER TABLE shipment
    ADD COLUMN service_level text,
    ADD COLUMN pickup_address_ref text,
    ADD COLUMN handed_over_at timestamptz,
    ADD COLUMN estimated_at timestamptz,
    ADD COLUMN delivered_at timestamptz,
    ADD COLUMN failure_reason text,
    ADD CONSTRAINT shipment_order_pair UNIQUE (id,order_id);
CREATE INDEX shipment_order ON shipment(order_id);
CREATE TABLE shipment_item (
    shipment_id uuid,
    order_id uuid NOT NULL,
    item_id uuid,
    quantity integer NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (shipment_id,item_id),
    FOREIGN KEY (shipment_id,order_id) REFERENCES shipment(id,order_id),
    FOREIGN KEY (item_id,order_id) REFERENCES order_item(id,order_id)
);
CREATE INDEX shipment_item_line ON shipment_item(item_id);
CREATE TABLE shipment_event (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    shipment_id uuid NOT NULL REFERENCES shipment,
    event_key text NOT NULL,
    status text NOT NULL,
    reason text,
    occurred_at timestamptz NOT NULL,
    received_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (shipment_id,event_key)
);
CREATE INDEX tracking_history ON shipment_event(shipment_id,occurred_at DESC);
ALTER TABLE return_case
    ADD COLUMN detail text,
    ADD COLUMN requested_resolution text CHECK (requested_resolution IN ('return','refund','exchange')),
    ADD COLUMN decision_by uuid REFERENCES account,
    ADD COLUMN decision_at timestamptz,
    ADD COLUMN decision_reason text,
    ADD COLUMN received_at timestamptz,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX case_line ON return_case(item_id,status);
ALTER TABLE review
    ADD COLUMN reply_by uuid REFERENCES account,
    ADD COLUMN replied_at timestamptz,
    ADD COLUMN visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','hidden','pending'));
ALTER TABLE payment
    ADD COLUMN currency text NOT NULL DEFAULT 'VND' CHECK (currency='VND'),
    ADD COLUMN settled_at timestamptz,
    ADD COLUMN failure_code text,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE refund
    ADD COLUMN approved_by uuid REFERENCES account,
    ADD COLUMN approved_at timestamptz,
    ADD COLUMN request_hash text,
    ADD COLUMN settled_at timestamptz,
    ADD COLUMN failure_code text,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE settlement
    ADD COLUMN approved_by uuid REFERENCES account,
    ADD COLUMN approved_at timestamptz,
    ADD COLUMN closed_at timestamptz;
ALTER TABLE payout
    ADD COLUMN request_hash text,
    ADD COLUMN provider text,
    ADD COLUMN failure_code text,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
CREATE UNIQUE INDEX payout_reference ON payout(provider,external_ref)
    WHERE provider IS NOT NULL AND external_ref IS NOT NULL;

-- 6. Vận hành và xử lý bất đồng bộ
ALTER TABLE ticket
    ADD COLUMN assigned_to uuid REFERENCES account,
    ADD COLUMN priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal','high','urgent')),
    ADD COLUMN due_at timestamptz,
    ADD COLUMN resolved_at timestamptz,
    ADD COLUMN resolution text,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX ticket_queue ON ticket(assigned_to,status,due_at) WHERE status<>'closed';
CREATE INDEX ticket_owner ON ticket(requester_id,created_at DESC);
ALTER TABLE audit_event
    ADD COLUMN shop_id uuid REFERENCES shop,
    ADD COLUMN actor_kind text CHECK (actor_kind IN ('account','system','partner')),
    ADD COLUMN changed_fields text[];
CREATE INDEX audit_correlation ON audit_event(correlation_id);
ALTER TABLE external_event
    ADD COLUMN event_type text,
    ADD COLUMN correlation_id uuid,
    ADD COLUMN attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    ADD COLUMN last_error_code text;
CREATE TABLE outbox (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    event_key text NOT NULL UNIQUE,
    topic text NOT NULL,
    entity_id uuid NOT NULL,
    correlation_id uuid NOT NULL,
    payload jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(payload)='object'),
    created_at timestamptz NOT NULL DEFAULT now(),
    available_at timestamptz NOT NULL DEFAULT now(),
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    locked_until timestamptz,
    sent_at timestamptz,
    last_error_code text
);
CREATE INDEX outbox_due ON outbox(available_at,id) WHERE sent_at IS NULL;
CREATE INDEX incoming_pending ON external_event(received_at) WHERE processed_at IS NULL;
CREATE INDEX conversation_buyer ON conversation(buyer_id);
CREATE INDEX conversation_shop ON conversation(shop_id);
CREATE INDEX reply_time ON ticket_reply(ticket_id,created_at);

CREATE FUNCTION touch_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, enab AS $$
BEGIN
    NEW.updated_at := statement_timestamp();
    RETURN NEW;
END $$;
DO $$
DECLARE
    relation_name text;
BEGIN
    FOREACH relation_name IN ARRAY ARRAY['account','address','notification_preference','application',
        'shop','claim','listing','sku','voucher','sales_order','return_case','payment','refund','payout','ticket']
    LOOP
        EXECUTE format('CREATE TRIGGER touch_update BEFORE UPDATE ON enab.%I
            FOR EACH ROW EXECUTE FUNCTION enab.touch_updated_at()', relation_name);
    END LOOP;
END $$;

-- Chấp nhận lời mời bằng tài khoản đã xác minh. Chỉ dịch vụ tin cậy gọi với ID từ phiên.
CREATE FUNCTION accept_draft_invite(p_actor uuid, p_invite uuid)
RETURNS boolean LANGUAGE plpgsql SET search_path = pg_catalog, enab AS $$
BEGIN
    UPDATE draft_grant AS g
       SET accepted_at = statement_timestamp(), helper_id = p_actor, status = 'active'
      FROM account a, listing l, product p, shop s
     WHERE g.id=p_invite AND g.status='pending' AND g.accepted_at IS NULL
       AND g.revoked_at IS NULL AND g.invited_at <= statement_timestamp()
       AND statement_timestamp() < g.invite_until
       AND a.id=p_actor AND a.status='active' AND a.email_verified_at IS NOT NULL
       AND lower(btrim(a.email))=lower(btrim(g.invite_email)) AND a.id<>g.invited_by
       AND l.id=g.listing_id AND l.status IN ('draft','needs_info') AND l.product_id=p.id
       AND s.id=p.shop_id AND s.owner_id=g.invited_by AND has_permission(s.owner_id,'draft.delegate',s.id);
    RETURN FOUND;
END $$;

CREATE FUNCTION accept_cart_invite(p_actor uuid, p_invite uuid)
RETURNS boolean LANGUAGE plpgsql SET search_path = pg_catalog, enab AS $$
BEGIN
    UPDATE cart_invite AS i
       SET accepted_at = statement_timestamp(), helper_id=p_actor
      FROM account a, cart c
     WHERE i.id=p_invite AND i.accepted_at IS NULL AND i.revoked_at IS NULL
       AND i.invited_at <= statement_timestamp() AND statement_timestamp() < i.invite_until
       AND a.id=p_actor AND a.status='active' AND a.email_verified_at IS NOT NULL
       AND lower(btrim(a.email))=lower(btrim(i.email)) AND a.id<>i.owner_id
       AND c.id=i.cart_id AND c.status='open' AND has_permission(c.owner_id,'cart.manage',c.owner_id);
    RETURN FOUND;
END $$;

-- Khóa quyền cũ thiếu thời điểm chấp nhận. Giữ mã, phạm vi và người hỗ trợ để tra soát.
UPDATE draft_grant SET status='expired', closed_reason='v1_reinvite_required'
WHERE status='active' AND accepted_at IS NULL;

-- Giữ thông tin lúc mua cho đơn mới. Tên và mã lịch sử của đơn v1 không được đoán lại.
CREATE FUNCTION snapshot_sale() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, enab AS $$
BEGIN
    IF TG_TABLE_NAME = 'sales_order' THEN
        SELECT name INTO NEW.shop_name_snapshot FROM shop WHERE id=NEW.shop_id;
        IF NEW.voucher_id IS NOT NULL THEN
            SELECT code INTO NEW.voucher_code_snapshot FROM voucher
            WHERE id=NEW.voucher_id AND (shop_id IS NULL OR shop_id=NEW.shop_id);
            IF NOT FOUND THEN RAISE EXCEPTION 'Mã giảm giá ngoài shop'; END IF;
        ELSE
            NEW.voucher_code_snapshot := NULL;
        END IF;
    ELSE
        SELECT code INTO NEW.sku_code_snapshot FROM sku WHERE id=NEW.sku_id;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER snapshot_order BEFORE INSERT ON sales_order
FOR EACH ROW EXECUTE FUNCTION snapshot_sale();
CREATE TRIGGER snapshot_line BEFORE INSERT ON order_item
FOR EACH ROW EXECUTE FUNCTION snapshot_sale();

-- Khóa phạm vi của mã hàng và voucher sau khi tạo.
CREATE FUNCTION prevent_shop_change() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, enab AS $$
BEGIN
    IF OLD.shop_id IS DISTINCT FROM NEW.shop_id THEN
        RAISE EXCEPTION 'Không được chuyển mã sang shop khác';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER stable_sku_shop BEFORE UPDATE OF shop_id ON sku
FOR EACH ROW EXECUTE FUNCTION prevent_shop_change();
CREATE TRIGGER stable_voucher_shop BEFORE UPDATE OF shop_id ON voucher
FOR EACH ROW EXECUTE FUNCTION prevent_shop_change();


-- Giữ thứ tự cột cũ cho các ứng dụng đọc catalog.
CREATE OR REPLACE VIEW catalog AS
SELECT k.id, k.legacy_id, k.shop_id, s.name AS shop_name, k.product_id,
       l.title, l.description, k.variant, k.price, k.stock - k.held AS available,
       coalesce(k.image_key,i.object_key) AS object_key,
       CASE WHEN k.image_key IS NOT NULL THEN k.image_alt ELSE i.alt END AS alt, p.category_id,
       EXISTS (SELECT 1 FROM visible_claim c WHERE c.sku_id = k.id AND c.kind = 'made') AS made
FROM sku k
JOIN product p ON p.id = k.product_id
JOIN shop s ON s.id = k.shop_id
JOIN listing l ON l.product_id = p.id AND l.status = 'approved'
JOIN listing_image i ON i.listing_id = l.id AND i.position = 0
WHERE s.status = 'active' AND p.status = 'live' AND p.published_at <= now()
  AND k.active AND EXISTS (SELECT 1 FROM category g WHERE g.id = p.category_id AND g.active);

INSERT INTO schema_version(version) VALUES ('2.0');
REVOKE ALL ON ALL TABLES IN SCHEMA enab FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA enab FROM PUBLIC;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA enab FROM PUBLIC;
COMMIT;
