-- enab. GĐ1 / 2.1. Chỉ chạy trên schema 2.0 sau khi sao lưu.
-- Giao dịch ghi của API dùng READ COMMITTED. Đặt enab.actor_id từ phiên đã xác thực:
-- BEGIN; SELECT set_config('enab.actor_id', $1, true); ... COMMIT;
-- Chỉ backend tin cậy được kết nối, không cấp DML cho tài khoản trình duyệt.
BEGIN;
SET LOCAL search_path = enab, pg_catalog;
SET LOCAL lock_timeout = '5s';
LOCK TABLE schema_version IN EXCLUSIVE MODE;
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM schema_version WHERE version='2.0')
       OR EXISTS (SELECT FROM schema_version WHERE version<>'2.0') THEN
        RAISE EXCEPTION 'Cần schema 2.0 chưa nâng cấp';
    END IF;
END $$;

-- 1. Một mã trên mỗi đơn. Nguồn tài trợ được xác định bởi shop_id.
INSERT INTO permissions(code,scope,label) VALUES
    ('voucher.shop','owner','Quản lý ưu đãi của shop mình'),
    ('voucher.platform','system','Quản lý mã sàn và tạm khóa mã vi phạm');
INSERT INTO role_permissions(role_code,permission_code,scope) VALUES
    ('seller_owner','voucher.shop','owner'),
    ('admin','voucher.platform','system');

ALTER TABLE voucher
    ADD COLUMN title text,
    ADD COLUMN created_by uuid REFERENCES account,
    ADD COLUMN published_at timestamptz,
    ADD COLUMN suspended_reason text CHECK (btrim(suspended_reason)<>'');
-- Tôn trọng trạng thái của bản 2.0. Không suy đoán tác giả các mã cũ.
UPDATE voucher SET title=code, published_at=CASE WHEN enabled OR EXISTS
    (SELECT FROM sales_order o WHERE o.voucher_id=voucher.id) THEN starts_at END;
ALTER TABLE voucher ALTER COLUMN enabled SET DEFAULT false;
ALTER TABLE voucher ALTER COLUMN title SET NOT NULL;
ALTER TABLE voucher ADD CONSTRAINT voucher_title_present CHECK (btrim(title)<>'') NOT VALID;

-- Đơn 2.0 có thể đã áp mã trước khi dịch vụ ghi lịch sử sử dụng.
-- Chỉ bổ sung lượt còn thiếu. Không thay đổi khoản thu hay số dư lịch sử.
INSERT INTO voucher_use(order_id,voucher_id,buyer_id,amount,status,created_at)
SELECT id,voucher_id,buyer_id,discount,
       CASE WHEN status='cancelled' THEN 'released'
            WHEN status IN ('pending','confirmed','processing') THEN 'held' ELSE 'redeemed' END,
       created_at
FROM sales_order WHERE voucher_id IS NOT NULL AND discount>0
ON CONFLICT (order_id) DO NOTHING;

CREATE FUNCTION api_actor() RETURNS uuid LANGUAGE sql STABLE SET search_path=pg_catalog,enab AS $$
    SELECT nullif(current_setting('enab.actor_id',true),'')::uuid
$$;

CREATE FUNCTION guard_verification() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE
    owner uuid;
BEGIN
    IF TG_TABLE_NAME='shop' THEN
        IF NEW.status='active' AND NOT EXISTS (SELECT FROM application WHERE id=NEW.application_id
            AND applicant_id=NEW.owner_id AND status='approved') THEN
            RAISE EXCEPTION 'Hồ sơ mở bán chưa được duyệt';
        END IF;
        RETURN NEW;
    END IF;
    IF TG_OP='UPDATE' AND OLD.status='approved' AND NEW.status='approved' THEN
        IF TG_TABLE_NAME='claim' THEN
            IF (NEW.shop_id,NEW.sku_id,NEW.kind,NEW.evidence_ref,NEW.valid_from,NEW.valid_until)
                IS DISTINCT FROM (OLD.shop_id,OLD.sku_id,OLD.kind,OLD.evidence_ref,OLD.valid_from,OLD.valid_until)
                OR (OLD.withdrawn_at IS NOT NULL AND NEW.withdrawn_at IS NULL) THEN
                RAISE EXCEPTION 'Gửi lại yêu cầu xác minh khi thay phạm vi hoặc bằng chứng';
            END IF;
        ELSIF (NEW.applicant_id,NEW.subject_type,NEW.legal_name,NEW.evidence_ref,NEW.registration_ref)
                IS DISTINCT FROM (OLD.applicant_id,OLD.subject_type,OLD.legal_name,OLD.evidence_ref,OLD.registration_ref) THEN
            RAISE EXCEPTION 'Gửi lại hồ sơ khi đổi chủ thể hoặc chứng từ';
        END IF;
    END IF;
    IF NEW.status IN ('approved','rejected') AND (TG_OP='INSERT' OR
        NEW.status<>OLD.status OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by) THEN
        IF TG_TABLE_NAME='application' THEN
            owner:=NEW.applicant_id;
        ELSE
            SELECT owner_id INTO STRICT owner FROM shop WHERE id=NEW.shop_id;
        END IF;
        IF NEW.reviewed_by IS DISTINCT FROM api_actor() OR NEW.reviewed_by=owner OR
            NOT has_permission(NEW.reviewed_by,TG_TABLE_NAME||'.review') THEN
            RAISE EXCEPTION 'Thiếu người xét duyệt độc lập';
        END IF;
        NEW.reviewed_at:=clock_timestamp();
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER application_guard BEFORE INSERT OR UPDATE ON application
FOR EACH ROW EXECUTE FUNCTION guard_verification();
CREATE TRIGGER claim_guard BEFORE INSERT OR UPDATE ON claim
FOR EACH ROW EXECUTE FUNCTION guard_verification();
CREATE TRIGGER active_shop_guard BEFORE INSERT OR UPDATE OF status,application_id,owner_id ON shop
FOR EACH ROW EXECUTE FUNCTION guard_verification();

-- Chỉ hiển thị khi chủ thể bán còn hợp lệ. Dùng lại định nghĩa view 2.0.
CREATE OR REPLACE VIEW visible_claim AS
SELECT c.id, c.shop_id, c.sku_id, c.kind
FROM claim c JOIN shop s ON s.id = c.shop_id
WHERE c.status = 'approved' AND s.status = 'active'
  AND EXISTS (SELECT FROM application a JOIN account u ON u.id=a.applicant_id
              WHERE a.id=s.application_id AND a.status='approved' AND u.status='active')
  AND c.consent_at <= now() AND c.withdrawn_at IS NULL
  AND c.valid_from <= now() AND (c.valid_until IS NULL OR now() < c.valid_until);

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
WHERE s.status = 'active'
  AND EXISTS (SELECT FROM application a JOIN account u ON u.id=a.applicant_id
              WHERE a.id=s.application_id AND a.status='approved' AND u.status='active') AND p.status = 'live' AND p.published_at <= now()
  AND k.active AND EXISTS (SELECT 1 FROM category g WHERE g.id = p.category_id AND g.active);

CREATE FUNCTION guard_voucher() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE
    actor uuid := api_actor();
    manager boolean := has_permission(actor,'voucher.platform');
    action_name text;
BEGIN
    IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Dừng mã thay vì xóa lịch sử'; END IF;
    NEW.updated_at:=clock_timestamp();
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
               (to_jsonb(NEW)-ARRAY['enabled','updated_at','suspended_reason']) IS DISTINCT FROM
               (to_jsonb(OLD)-ARRAY['enabled','updated_at','suspended_reason']) THEN
                RAISE EXCEPTION 'Chỉ quản trị sàn được khóa hoặc gỡ khóa mã shop ở trạng thái tắt';
            END IF;
            action_name := CASE WHEN NEW.suspended_reason IS NULL THEN 'voucher.unlock' ELSE 'voucher.suspend' END;
        ELSIF OLD.published_at IS NOT NULL AND
              (to_jsonb(NEW)-ARRAY['enabled','updated_at']) IS DISTINCT FROM
              (to_jsonb(OLD)-ARRAY['enabled','updated_at']) THEN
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
END $$;
CREATE TRIGGER guard_voucher BEFORE INSERT OR UPDATE OR DELETE ON voucher
FOR EACH ROW EXECUTE FUNCTION guard_voucher();

CREATE OR REPLACE FUNCTION check_voucher_scope() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE
    v voucher;
    target uuid;
BEGIN
    IF TG_OP='UPDATE' THEN RAISE EXCEPTION 'Gỡ rồi thêm SKU trong mã nháp'; END IF;
    target := CASE WHEN TG_OP='DELETE' THEN OLD.voucher_id ELSE NEW.voucher_id END;
    SELECT * INTO STRICT v FROM voucher WHERE id=target FOR UPDATE;
    IF v.published_at IS NOT NULL OR v.suspended_reason IS NOT NULL OR
       NOT (CASE WHEN v.shop_id IS NULL THEN has_permission(api_actor(),'voucher.platform')
                ELSE has_permission(api_actor(),'voucher.shop',v.shop_id) END) THEN
        RAISE EXCEPTION 'Không được thay đổi phạm vi mã';
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    IF v.shop_id IS NOT NULL AND NOT EXISTS
        (SELECT FROM sku WHERE id=NEW.sku_id AND shop_id=v.shop_id) THEN
        RAISE EXCEPTION 'SKU ngoài phạm vi ưu đãi';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER voucher_remove_sku BEFORE DELETE ON voucher_sku
FOR EACH ROW EXECUTE FUNCTION check_voucher_scope();

-- 2. Giỏ chia sẻ chỉ được sửa trước khi bàn giao. Chống sửa trên phiên bản cũ.
CREATE FUNCTION bump_cart_revision() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE
    target uuid;
BEGIN
    IF TG_OP='UPDATE' AND NEW.cart_id<>OLD.cart_id THEN RAISE EXCEPTION 'Không chuyển dòng giữa hai giỏ'; END IF;
    target := CASE WHEN TG_OP='DELETE' THEN OLD.cart_id ELSE NEW.cart_id END;
    IF TG_OP<>'DELETE' AND (TG_OP='INSERT' OR NEW.quantity<>OLD.quantity OR NEW.sku_id<>OLD.sku_id
        OR (NEW.selected AND NOT OLD.selected)) AND NOT EXISTS (
        SELECT FROM catalog WHERE id=NEW.sku_id AND available>=NEW.quantity
    ) THEN RAISE EXCEPTION 'Hàng trong giỏ vượt tồn khả dụng'; END IF;
    UPDATE cart SET revision=revision+1 WHERE id=target AND status='open'
        AND (has_permission(api_actor(),'cart.manage',owner_id) OR can_assist_cart(api_actor(),target));
    IF NOT FOUND THEN RAISE EXCEPTION 'Giỏ đã khóa'; END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER cart_revision AFTER INSERT OR UPDATE OR DELETE ON cart_item
FOR EACH ROW EXECUTE FUNCTION bump_cart_revision();

-- 3. Đặt một đơn từ báo giá API đã kiểm tra. $1 là khóa gửi lại, $2 là JSON theo tài liệu.
-- Lấy thông tin giao, phí và phương thức từ báo giá tin cậy. Tính lại toàn bộ giá hàng và ưu đãi.
CREATE FUNCTION place_order(p_key text, p_quote jsonb, p_hold_until timestamptz)
RETURNS uuid LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE
    buyer uuid := api_actor();
    target_shop uuid := (p_quote->>'shop_id')::uuid;
    source_type text := p_quote->>'source';
    cart_key uuid := (p_quote->>'cart_id')::uuid;
    cart_version integer := (p_quote->>'revision')::integer;
    promo text := nullif(upper(btrim(p_quote->>'code')),'');
    fingerprint text := encode(sha256(convert_to(p_quote::text,'UTF8')),'hex');
    previous sales_order;
    basket cart;
    v voucher;
    line record;
    amount_due bigint := 0;
    eligible bigint := 0;
    reduction bigint := 0;
    used_count bigint;
    buyer_count bigint;
    spent numeric;
    purchase_id uuid;
    limited boolean := false;
    n integer := 0;
BEGIN
    IF NOT has_permission(buyer,'order.place',buyer) THEN RAISE EXCEPTION 'Chủ tài khoản không hợp lệ'; END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended(buyer::text||':'||p_key,0));
    SELECT * INTO previous FROM sales_order WHERE buyer_id=buyer AND request_key=p_key;
    IF FOUND THEN
        IF previous.request_hash IS DISTINCT FROM fingerprint THEN RAISE EXCEPTION 'Khóa gửi lại khác nội dung'; END IF;
        RETURN previous.id;
    END IF;
    IF p_hold_until IS NULL OR p_hold_until<=clock_timestamp()
       OR jsonb_typeof(p_quote->'items') IS DISTINCT FROM 'array'
       OR jsonb_array_length(p_quote->'items')=0
       OR EXISTS (SELECT FROM unnest(ARRAY['name','phone','city','address']) AS f
                  WHERE jsonb_typeof(p_quote->'recipient'->f) IS DISTINCT FROM 'string'
                     OR btrim(p_quote->'recipient'->>f)='') THEN
        RAISE EXCEPTION 'Kiểm tra lại thời hạn, giỏ và người nhận';
    END IF;
    IF EXISTS (SELECT FROM jsonb_array_elements(p_quote->'items') j
                   WHERE jsonb_typeof(j->'qty') IS DISTINCT FROM 'number'
                      OR (j->>'qty') !~ '^[1-9][0-9]*$') OR
       (SELECT count(DISTINCT j->>'sku_id') FROM jsonb_array_elements(p_quote->'items') j)
        <>jsonb_array_length(p_quote->'items') THEN
        RAISE EXCEPTION 'SKU phải duy nhất và số lượng là số nguyên dương';
    END IF;
    IF source_type='buy_now' THEN
        IF jsonb_array_length(p_quote->'items')<>1 THEN RAISE EXCEPTION 'Mua ngay chỉ nhận một SKU'; END IF;
    ELSE
        SELECT * INTO STRICT basket FROM cart
        WHERE id=cart_key AND owner_id=buyer AND kind=source_type FOR UPDATE;
        IF basket.revision IS DISTINCT FROM cart_version OR
           basket.status <> (CASE WHEN source_type='shared' THEN 'review' ELSE 'open' END) THEN
            RAISE EXCEPTION 'Giỏ đã thay đổi hoặc chưa bàn giao';
        END IF;
        IF source_type='shared' THEN
            PERFORM 1 FROM cart_invite i JOIN account a ON a.id=i.helper_id
            WHERE i.cart_id=cart_key AND i.accepted_at<=clock_timestamp() AND a.status='active'
              AND i.revoked_at IS NULL AND i.expires_at>clock_timestamp() FOR SHARE OF i;
            IF NOT FOUND THEN RAISE EXCEPTION 'Quyền hỗ trợ đã hết'; END IF;
            IF EXISTS (SELECT FROM cart_item WHERE cart_id=cart_key AND NOT selected) THEN
                RAISE EXCEPTION 'Cần duyệt toàn bộ giỏ chia sẻ';
            END IF;
        END IF;
        IF (SELECT count(*) FROM cart_item ci JOIN sku k ON k.id=ci.sku_id
            WHERE ci.cart_id=cart_key AND ci.selected AND (source_type='shared' OR k.shop_id=target_shop))
            <>jsonb_array_length(p_quote->'items') THEN RAISE EXCEPTION 'Kiểm tra lại dòng đã chọn'; END IF;
    END IF;
    PERFORM 1 FROM shop s JOIN application a ON a.id=s.application_id
        JOIN account owner_account ON owner_account.id=s.owner_id
        WHERE s.id=target_shop AND s.status='active' AND a.status='approved'
          AND owner_account.status='active' FOR SHARE OF s,a,owner_account;
    IF NOT FOUND THEN RAISE EXCEPTION 'Shop chưa đủ quyền bán'; END IF;
    IF promo IS NOT NULL THEN
        SELECT * INTO v FROM voucher WHERE code=promo FOR UPDATE;
        IF NOT FOUND OR NOT v.enabled OR v.suspended_reason IS NOT NULL
           OR (v.shop_id IS NOT NULL AND v.shop_id<>target_shop)
           OR clock_timestamp()<v.starts_at OR clock_timestamp()>=v.ends_at THEN
            RAISE EXCEPTION 'Mã không áp dụng';
        END IF;
        limited := EXISTS (SELECT FROM voucher_sku WHERE voucher_id=v.id);
    END IF;
    -- Cố định thứ tự khóa. Mọi lỗi sau khi giữ tồn đều hoàn tác toàn bộ lệnh gọi.
    FOR line IN
        SELECT x.sku_id,x.qty,x.price,k.price AS actual_price
        FROM jsonb_to_recordset(p_quote->'items') AS x(sku_id uuid,qty integer,price bigint)
        JOIN sku k ON k.id=x.sku_id AND k.shop_id=target_shop AND k.active
        JOIN product p ON p.id=k.product_id AND p.status='live' AND p.published_at<=now()
        JOIN listing l ON l.product_id=p.id AND l.status='approved'
        JOIN listing_image img ON img.listing_id=l.id AND img.position=0
        JOIN category cat ON cat.id=p.category_id AND cat.active
        ORDER BY k.id FOR UPDATE OF k FOR SHARE OF p,l,img,cat
    LOOP
        n := n+1;
        IF line.qty IS NULL OR line.qty<1 OR line.price IS DISTINCT FROM line.actual_price THEN
            RAISE EXCEPTION 'Giá hoặc số lượng đã thay đổi';
        END IF;
        IF cart_key IS NOT NULL AND NOT EXISTS (SELECT FROM cart_item
            WHERE cart_id=cart_key AND sku_id=line.sku_id AND selected AND quantity=line.qty) THEN
            RAISE EXCEPTION 'Dòng hàng khác giỏ';
        END IF;
        UPDATE sku SET held=held+line.qty WHERE id=line.sku_id AND stock-held>=line.qty;
        IF NOT FOUND THEN RAISE EXCEPTION 'Không đủ tồn khả dụng'; END IF;
        amount_due := amount_due+line.qty*line.price;
        IF NOT limited OR EXISTS (SELECT FROM voucher_sku WHERE voucher_id=v.id AND sku_id=line.sku_id) THEN
            eligible := eligible+line.qty*line.price;
        END IF;
    END LOOP;
    IF n<>jsonb_array_length(p_quote->'items') THEN RAISE EXCEPTION 'Có SKU không còn được bán ở shop này'; END IF;
    IF promo IS NOT NULL THEN
        reduction := least(v.max_discount,round(eligible::numeric*v.percent_off/100)::bigint);
        IF reduction<=0 OR eligible<v.min_spend OR clock_timestamp()>=v.ends_at THEN
            RAISE EXCEPTION 'Không đạt điều kiện ưu đãi';
        END IF;
        SELECT count(*),count(*) FILTER (WHERE buyer_id=buyer),coalesce(sum(amount),0)
        INTO used_count,buyer_count,spent FROM voucher_use
        WHERE voucher_id=v.id AND status IN ('held','redeemed');
        IF used_count>=v.max_uses OR buyer_count>=v.per_user_limit OR spent+reduction>v.budget_vnd THEN
            RAISE EXCEPTION 'Mã đã hết lượt hoặc ngân sách';
        END IF;
    END IF;
    IF reduction IS DISTINCT FROM (p_quote->>'discount')::bigint OR
       amount_due-reduction+(p_quote->>'shipping')::bigint+coalesce((p_quote->>'extra_fees')::bigint,0)
            IS DISTINCT FROM (p_quote->>'total')::bigint THEN RAISE EXCEPTION 'Cần duyệt lại tổng tiền'; END IF;
    INSERT INTO sales_order(buyer_id,shop_id,request_key,request_hash,source,cart_id,cart_revision,
        voucher_id,policy_id,recipient,invoice,delivery,method,subtotal,shipping,discount,extra_fees,buyer_note)
    VALUES(buyer,target_shop,p_key,fingerprint,source_type,cart_key,cart_version,v.id,
        (p_quote->>'policy_id')::uuid,p_quote->'recipient',p_quote->'invoice',p_quote->>'delivery',
        p_quote->>'method',amount_due,(p_quote->>'shipping')::bigint,reduction,
        coalesce((p_quote->>'extra_fees')::bigint,0),p_quote->>'note') RETURNING id INTO purchase_id;

    -- Hiệu giữa hai tổng lũy kế làm tròn giúp phân bổ chính xác từng đồng.
    WITH lines AS (
        SELECT c.*,x.qty,CASE WHEN NOT limited OR EXISTS
            (SELECT FROM voucher_sku WHERE voucher_id=v.id AND sku_id=c.id)
            THEN c.price*x.qty ELSE 0 END AS base
        FROM jsonb_to_recordset(p_quote->'items') AS x(sku_id uuid,qty integer)
        JOIN catalog c ON c.id=x.sku_id
    ), running AS (
        SELECT *,sum(base) OVER (ORDER BY id) AS cumulative FROM lines
    )
    INSERT INTO order_item(order_id,shop_id,sku_id,item_name,variant,image_key,unit_price,quantity,allocated_discount)
    SELECT purchase_id,target_shop,id,title,variant,object_key,price,qty,
        CASE WHEN reduction=0 THEN 0 ELSE
        round(cumulative*reduction/eligible)-round((cumulative-base)*reduction/eligible) END
    FROM running;
    IF (SELECT count(*) FROM order_item WHERE order_id=purchase_id)<>n THEN
        RAISE EXCEPTION 'Danh mục đã thay đổi';
    END IF;
    INSERT INTO reservation(item_id,expires_at,status)
        SELECT id,p_hold_until,'held' FROM order_item WHERE order_id=purchase_id;
    INSERT INTO inventory_event(sku_id,item_id,actor_id,event_key,action,stock_delta,held_delta)
        SELECT sku_id,id,buyer,'hold:'||id,'hold',0,quantity FROM order_item WHERE order_id=purchase_id;
    IF v.id IS NOT NULL THEN
        INSERT INTO voucher_use(order_id,voucher_id,buyer_id,amount,status)
        VALUES(purchase_id,v.id,buyer,reduction,'held');
    END IF;
    IF source_type='personal' THEN
        DELETE FROM cart_item ci USING order_item oi WHERE ci.cart_id=cart_key
            AND oi.order_id=purchase_id AND oi.sku_id=ci.sku_id;
    ELSIF source_type='shared' THEN
        UPDATE cart SET status='completed' WHERE id=cart_key;
    END IF;
    INSERT INTO order_event(order_id,event_key,actor_id,status) VALUES(purchase_id,'created',buyer,'pending');
    INSERT INTO outbox(event_key,topic,entity_id,correlation_id)
    VALUES('order.created:'||purchase_id,'order.created',purchase_id,purchase_id);
    RETURN purchase_id;
END $$;

-- 4. Chuyển trạng thái đơn. Mọi kiện bàn giao cùng đợt ở giai đoạn 1.
CREATE FUNCTION guard_order_status() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE
    item record;
    cancelling boolean := NEW.status='cancelled';
BEGIN
    IF (NEW.id,NEW.buyer_id,NEW.shop_id,NEW.subtotal,NEW.discount,NEW.voucher_id,NEW.shipping,NEW.extra_fees,
        NEW.method,NEW.source,NEW.cart_id,NEW.cart_revision,NEW.request_hash,NEW.request_key)
        IS DISTINCT FROM (OLD.id,OLD.buyer_id,OLD.shop_id,OLD.subtotal,OLD.discount,OLD.voucher_id,OLD.shipping,OLD.extra_fees,
        OLD.method,OLD.source,OLD.cart_id,OLD.cart_revision,OLD.request_hash,OLD.request_key) THEN
        RAISE EXCEPTION 'Không sửa giá trị và định danh đơn đã đặt';
    END IF;
    NEW.updated_at:=clock_timestamp();
    IF NEW.status=OLD.status THEN RETURN NEW; END IF;
    IF NOT ((OLD.status='pending' AND NEW.status IN ('confirmed','cancelled'))
        OR (OLD.status='confirmed' AND NEW.status IN ('processing','cancelled'))
        OR (OLD.status='processing' AND NEW.status IN ('shipping','cancelled'))
        OR (OLD.status='shipping' AND NEW.status IN ('delivered','failed_delivery'))
        OR (OLD.status='failed_delivery' AND NEW.status IN ('shipping','cancelled'))
        OR (OLD.status='delivered' AND NEW.status='completed')) THEN
        RAISE EXCEPTION 'Sai bước chuyển trạng thái đơn';
    END IF;
    -- API sự kiện vận chuyển chạy trong giao dịch riêng, không gán người dùng.
    IF api_actor() IS NULL AND current_setting('enab.event_source',true) IS DISTINCT FROM 'backend' THEN
        RAISE EXCEPTION 'Thiếu nguồn chuyển đơn';
    END IF;
    IF api_actor() IS NOT NULL AND NOT (
        (cancelling AND OLD.status<>'failed_delivery' AND has_permission(api_actor(),'order.mine',OLD.buyer_id))
        OR (OLD.status IN ('pending','confirmed','processing') AND has_permission(api_actor(),'order.fulfill',OLD.shop_id))
    ) THEN RAISE EXCEPTION 'Không có quyền chuyển đơn'; END IF;
    IF OLD.status='failed_delivery' AND cancelling THEN
        IF NOT EXISTS (SELECT FROM shipment WHERE order_id=OLD.id) OR EXISTS (
            SELECT FROM shipment p WHERE p.order_id=OLD.id AND (p.status<>'returned' OR NOT EXISTS (
                SELECT FROM shipment_event e WHERE e.shipment_id=p.id AND e.status='returned'
            ))
        ) THEN RAISE EXCEPTION 'Cần chứng từ hoàn về của từng kiện'; END IF;
    END IF;
    IF NEW.status='delivered' AND (NOT EXISTS (SELECT FROM shipment WHERE order_id=OLD.id)
       OR EXISTS (SELECT FROM shipment WHERE order_id=OLD.id AND status<>'delivered')) THEN
        RAISE EXCEPTION 'Chưa giao đủ kiện';
    END IF;
    IF cancelling THEN
        IF coalesce(btrim(NEW.cancel_reason),'')='' THEN RAISE EXCEPTION 'Thiếu lý do hủy'; END IF;
        NEW.cancelled_at:=clock_timestamp();
    ELSIF NEW.status='completed' THEN
        NEW.completed_at:=clock_timestamp();
    END IF;
    IF NEW.status='shipping' AND OLD.status='processing' THEN
        IF OLD.method='online' AND OLD.total>0 AND NOT EXISTS
           (SELECT FROM payment WHERE order_id=OLD.id AND status='succeeded' AND amount=OLD.total) THEN
            RAISE EXCEPTION 'Chưa xác nhận thanh toán trực tuyến';
        END IF;
        IF NOT EXISTS(SELECT FROM order_item WHERE order_id=OLD.id) OR EXISTS (
            SELECT FROM order_item i WHERE i.order_id=OLD.id AND i.quantity <>
                (SELECT coalesce(sum(quantity),0) FROM shipment_item WHERE item_id=i.id)
        ) THEN RAISE EXCEPTION 'Chưa phân bổ đủ hàng vào kiện'; END IF;
    END IF;
    IF (cancelling AND OLD.status<>'failed_delivery') OR (NEW.status='shipping' AND OLD.status='processing') THEN
        FOR item IN SELECT id,sku_id,quantity FROM order_item WHERE order_id=OLD.id ORDER BY sku_id
        LOOP
            UPDATE reservation SET status=CASE WHEN cancelling THEN 'released' ELSE 'consumed' END
            WHERE item_id=item.id AND status='held' AND (cancelling OR expires_at>clock_timestamp());
            IF NOT FOUND THEN RAISE EXCEPTION 'Thiếu lượt giữ tồn hợp lệ, cần đối chiếu đơn'; END IF;
            UPDATE sku SET held=held-item.quantity,
                stock=stock-CASE WHEN cancelling THEN 0 ELSE item.quantity END
            WHERE id=item.sku_id;
            INSERT INTO inventory_event(sku_id,item_id,actor_id,event_key,action,stock_delta,held_delta)
            VALUES(item.sku_id,item.id,api_actor(),'end_hold:'||item.id,
                CASE WHEN cancelling THEN 'release' ELSE 'ship' END,
                CASE WHEN cancelling THEN 0 ELSE -item.quantity END,-item.quantity);
        END LOOP;
        UPDATE voucher_use SET status=CASE WHEN cancelling THEN 'released' ELSE 'redeemed' END
        WHERE order_id=OLD.id AND status='held';
    END IF;
    INSERT INTO order_event(order_id,event_key,actor_id,status,reason)
    VALUES(OLD.id,gen_random_uuid()::text,api_actor(),NEW.status,NEW.cancel_reason);
    INSERT INTO outbox(event_key,topic,entity_id,correlation_id)
    VALUES(gen_random_uuid()::text,'order.'||NEW.status,OLD.id,OLD.id);
    RETURN NEW;
END $$;
CREATE TRIGGER order_transition BEFORE UPDATE ON sales_order
FOR EACH ROW EXECUTE FUNCTION guard_order_status();

-- 5. Một dòng chỉ được giao hoặc trả tối đa số đã mua.
CREATE FUNCTION guard_line_quantity() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE
    bought integer;
    recorded bigint;
    stage text;
    target_order uuid;
    target_item uuid;
BEGIN
    IF TG_TABLE_NAME='order_item' THEN RAISE EXCEPTION 'Giữ nguyên dòng hàng đã đặt'; END IF;
    IF TG_OP='DELETE' THEN
        target_order:=OLD.order_id;
        target_item:=OLD.item_id;
    ELSE
        target_order:=NEW.order_id;
        target_item:=NEW.item_id;
    END IF;
    IF TG_OP='UPDATE' AND (OLD.order_id<>NEW.order_id OR OLD.item_id<>NEW.item_id) THEN
        RAISE EXCEPTION 'Không chuyển dòng sang đơn khác';
    END IF;
    SELECT status INTO STRICT stage FROM sales_order WHERE id=target_order FOR UPDATE;
    SELECT quantity INTO STRICT bought FROM order_item WHERE id=target_item AND order_id=target_order FOR UPDATE;
    IF TG_TABLE_NAME='shipment_item' THEN
        IF stage NOT IN ('confirmed','processing') THEN RAISE EXCEPTION 'Đơn chưa được phép đóng gói hoặc đã bàn giao'; END IF;
        IF TG_OP='DELETE' THEN RETURN OLD; END IF;
        IF TG_OP='UPDATE' AND OLD.shipment_id<>NEW.shipment_id THEN RAISE EXCEPTION 'Gỡ dòng trước khi đổi kiện'; END IF;
        SELECT coalesce(sum(quantity),0) INTO recorded FROM shipment_item
        WHERE item_id=target_item AND shipment_id<>NEW.shipment_id;
    ELSE
        IF stage NOT IN ('delivered','completed') THEN RAISE EXCEPTION 'Đơn chưa giao thành công'; END IF;
        IF TG_TABLE_NAME='review' THEN RETURN NEW; END IF;
        IF TG_OP='UPDATE' AND (NEW.quantity<>OLD.quantity OR NEW.status NOT IN ('approved','received','closed')
            OR NEW.requested_resolution IS DISTINCT FROM OLD.requested_resolution OR
            (OLD.received_at IS NOT NULL AND NEW.received_at IS NULL))
           AND EXISTS (SELECT FROM refund WHERE case_id=OLD.id AND status IN ('pending','succeeded')) THEN
            RAISE EXCEPTION 'Hồ sơ đã có giao dịch hoàn';
        END IF;
        IF NEW.status='rejected' THEN RETURN NEW; END IF;
        SELECT coalesce(sum(quantity),0) INTO recorded FROM return_case
        WHERE item_id=target_item AND id<>NEW.id AND status<>'rejected';
    END IF;
    IF recorded+NEW.quantity>bought THEN RAISE EXCEPTION 'Vượt số lượng đã mua'; END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER keep_line BEFORE UPDATE OR DELETE ON order_item
FOR EACH ROW EXECUTE FUNCTION guard_line_quantity();
CREATE TRIGGER pack_limit BEFORE INSERT OR UPDATE OR DELETE ON shipment_item
FOR EACH ROW EXECUTE FUNCTION guard_line_quantity();
CREATE TRIGGER return_limit BEFORE INSERT OR UPDATE ON return_case
FOR EACH ROW EXECUTE FUNCTION guard_line_quantity();
CREATE TRIGGER delivered_review BEFORE INSERT OR UPDATE ON review
FOR EACH ROW EXECUTE FUNCTION guard_line_quantity();

-- Hủy toàn đơn có thể hoàn cả phí. Hồ sơ theo dòng chỉ hoàn phần tiền hàng sau giảm.
CREATE FUNCTION guard_money() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE
    ceiling_amount bigint;
    allocated numeric;
    order_state text;
    merchandise bigint;
    returned_line uuid;
    case_cap numeric;
BEGIN
    IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Giữ lịch sử giao dịch'; END IF;
    IF TG_OP='UPDATE' AND (OLD.amount<>NEW.amount OR OLD.order_id<>NEW.order_id OR OLD.id<>NEW.id
       OR (OLD.status='succeeded' AND NEW.status<>'succeeded')) THEN
        RAISE EXCEPTION 'Không thay đổi số tiền, đơn hoặc đảo giao dịch đã thành công';
    END IF;
    SELECT total,status INTO STRICT ceiling_amount,order_state FROM sales_order WHERE id=NEW.order_id FOR UPDATE;
    IF TG_TABLE_NAME='payment' THEN
        IF TG_OP='UPDATE' AND (NEW.provider,NEW.external_ref) IS DISTINCT FROM (OLD.provider,OLD.external_ref) THEN
            RAISE EXCEPTION 'Không thay tham chiếu thanh toán';
        END IF;
        IF NEW.amount<>ceiling_amount THEN RAISE EXCEPTION 'Khoản thu khác tổng đơn'; END IF;
        RETURN NEW;
    END IF;
    IF TG_OP='UPDATE' AND (NEW.payment_id,NEW.case_id,NEW.request_key)
        IS DISTINCT FROM (OLD.payment_id,OLD.case_id,OLD.request_key) THEN
        RAISE EXCEPTION 'Không thay tham chiếu hoàn';
    END IF;
    IF NEW.status='failed' THEN RETURN NEW; END IF;
    SELECT amount INTO STRICT ceiling_amount FROM payment
        WHERE id=NEW.payment_id AND order_id=NEW.order_id AND status='succeeded' FOR UPDATE;
    IF NEW.case_id IS NULL THEN
        IF order_state<>'cancelled' THEN RAISE EXCEPTION 'Hoàn không có hồ sơ chỉ dành cho đơn hủy'; END IF;
    ELSIF NOT EXISTS (SELECT FROM return_case WHERE id=NEW.case_id AND order_id=NEW.order_id
                      AND (status IN ('approved','received') OR
                           (status='closed' AND TG_OP='UPDATE' AND OLD.status='pending'))
                      AND (requested_resolution IS DISTINCT FROM 'return' OR received_at IS NOT NULL)) THEN
        RAISE EXCEPTION 'Hồ sơ hoàn chưa được duyệt';
    END IF;
    SELECT coalesce(sum(amount),0) INTO allocated FROM refund
        WHERE payment_id=NEW.payment_id AND id<>NEW.id AND status IN ('pending','succeeded');
    IF allocated+NEW.amount>ceiling_amount THEN RAISE EXCEPTION 'Vượt khoản đã thu'; END IF;
    IF NEW.case_id IS NOT NULL THEN
        SELECT i.id,i.line_total-coalesce(i.allocated_discount,0),
               ceil((i.line_total-coalesce(i.allocated_discount,0))::numeric*c.quantity/i.quantity)
        INTO returned_line,merchandise,case_cap FROM return_case c
        JOIN order_item i ON i.id=c.item_id JOIN sales_order o ON o.id=i.order_id
        WHERE c.id=NEW.case_id AND (o.discount=0 OR o.discount=(
            SELECT sum(x.allocated_discount) FROM order_item x WHERE x.order_id=o.id
            HAVING count(*)=count(x.allocated_discount)));
        IF NOT FOUND THEN RAISE EXCEPTION 'Đối chiếu lại phân bổ giảm giá cũ'; END IF;
        IF EXISTS (SELECT FROM refund r JOIN return_case c ON c.id=r.case_id
            WHERE c.item_id=returned_line AND r.status IN ('pending','succeeded') AND r.id<>NEW.id
            HAVING coalesce(sum(r.amount),0)+NEW.amount>merchandise
            OR coalesce(sum(r.amount) FILTER(WHERE c.id=NEW.case_id),0)+NEW.amount>case_cap) THEN
            RAISE EXCEPTION 'Vượt tiền hàng sau giảm';
        END IF;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER payment_limit BEFORE INSERT OR UPDATE OR DELETE ON payment
FOR EACH ROW EXECUTE FUNCTION guard_money();
CREATE TRIGGER refund_limit BEFORE INSERT OR UPDATE OR DELETE ON refund
FOR EACH ROW EXECUTE FUNCTION guard_money();

-- 6. Đối soát và chi trả. Dùng dòng bù thay cho thay đổi số tiền đã ghi sổ.
CREATE FUNCTION guard_period() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
BEGIN
    PERFORM 1 FROM shop WHERE id=NEW.shop_id FOR UPDATE;
    IF TG_OP='UPDATE' AND (OLD.shop_id<>NEW.shop_id OR OLD.starts_on<>NEW.starts_on OR OLD.ends_on<>NEW.ends_on
        OR (OLD.status='paid' AND NEW.status<>'paid') OR
        (OLD.status='approved' AND NEW.status NOT IN ('approved','paid'))) THEN
        RAISE EXCEPTION 'Không thay phạm vi hoặc mở lại kỳ đã chốt';
    END IF;
    IF EXISTS (SELECT FROM settlement WHERE shop_id=NEW.shop_id AND id<>NEW.id
               AND starts_on<NEW.ends_on AND ends_on>NEW.starts_on) THEN
        RAISE EXCEPTION 'Kỳ đối soát trùng thời gian';
    END IF;
    IF NEW.status='paid' AND NOT EXISTS (SELECT FROM payout WHERE settlement_id=NEW.id AND status='succeeded') THEN
        RAISE EXCEPTION 'Chưa có xác nhận chi thành công';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER period_guard BEFORE INSERT OR UPDATE ON settlement
FOR EACH ROW EXECUTE FUNCTION guard_period();

CREATE FUNCTION guard_settlement_entry() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE
    stage text;
BEGIN
    IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Không xóa lịch sử đối soát'; END IF;
    SELECT status INTO STRICT stage FROM settlement WHERE id=NEW.settlement_id FOR UPDATE;
    IF TG_TABLE_NAME='ledger_entry' THEN
        IF TG_OP<>'INSERT' OR stage NOT IN ('open','disputed') THEN RAISE EXCEPTION 'Chỉ thêm dòng vào kỳ chưa chốt'; END IF;
    ELSE
        IF TG_OP='UPDATE' AND ((NEW.settlement_id,NEW.amount,NEW.destination_id,NEW.request_key)
                IS DISTINCT FROM (OLD.settlement_id,OLD.amount,OLD.destination_id,OLD.request_key)
                OR OLD.status='succeeded') THEN RAISE EXCEPTION 'Không sửa lệnh chi đã chốt'; END IF;
        IF stage<>'approved' OR NEW.amount IS DISTINCT FROM
           (SELECT net_vnd FROM settlement_total WHERE id=NEW.settlement_id) THEN
            RAISE EXCEPTION 'Khoản chi chưa khớp kỳ đã duyệt';
        END IF;
        IF NOT EXISTS (SELECT FROM payout_account WHERE id=NEW.destination_id AND shop_id=NEW.shop_id
                       AND verified_at<=clock_timestamp() FOR SHARE) THEN
            RAISE EXCEPTION 'Chưa xác minh nơi nhận';
        END IF;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER ledger_guard BEFORE INSERT OR UPDATE OR DELETE ON ledger_entry
FOR EACH ROW EXECUTE FUNCTION guard_settlement_entry();
CREATE TRIGGER payout_guard BEFORE INSERT OR UPDATE OR DELETE ON payout
FOR EACH ROW EXECUTE FUNCTION guard_settlement_entry();

-- 7. Mỗi tin nhắn có người gửi thuộc hội thoại. Mỗi nháp chỉ nhận phiên bản mới hơn.
CREATE FUNCTION check_sender() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
BEGIN
    IF NEW.sender_id IS DISTINCT FROM api_actor() OR NOT EXISTS (SELECT FROM conversation c WHERE c.id=NEW.conversation_id AND
        ((c.buyer_id=NEW.sender_id AND has_permission(NEW.sender_id,'profile.manage',c.buyer_id))
          OR has_permission(NEW.sender_id,'inbox.reply',c.shop_id))) THEN
        RAISE EXCEPTION 'Người gửi không thuộc hội thoại';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER sender_guard BEFORE INSERT OR UPDATE ON message
FOR EACH ROW EXECUTE FUNCTION check_sender();

CREATE FUNCTION check_listing_review() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE
    owner uuid;
BEGIN
    IF TG_OP='UPDATE' THEN
        IF NEW.revision<>OLD.revision AND NEW.revision<>OLD.revision+1 THEN
            RAISE EXCEPTION 'Sai phiên bản nháp';
        END IF;
        NEW.revision:=OLD.revision+1;
        IF NEW.product_id<>OLD.product_id OR NEW.version<>OLD.version OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
            RAISE EXCEPTION 'Không thay định danh phiên bản';
        END IF;
        IF OLD.status='approved' AND (NEW.title,NEW.description,NEW.attributes,NEW.origin,NEW.evidence_ref)
            IS DISTINCT FROM (OLD.title,OLD.description,OLD.attributes,OLD.origin,OLD.evidence_ref) THEN
            RAISE EXCEPTION 'Tạo phiên bản mới để thay nội dung đã duyệt';
        END IF;
    END IF;
    IF NEW.status='approved' AND (TG_OP='INSERT' OR OLD.status<>'approved'
        OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by) THEN
        SELECT s.owner_id INTO STRICT owner FROM product p JOIN shop s ON s.id=p.shop_id WHERE p.id=NEW.product_id;
        IF NEW.reviewed_by IS DISTINCT FROM api_actor() OR NEW.reviewed_by=owner OR NOT has_permission(NEW.reviewed_by,'listing.review') THEN
            RAISE EXCEPTION 'Cần người duyệt độc lập';
        END IF;
        IF NOT EXISTS (SELECT FROM listing_image WHERE listing_id=NEW.id AND position=0) THEN
            RAISE EXCEPTION 'Thiếu ảnh chính';
        END IF;
        NEW.reviewed_at:=clock_timestamp();
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER listing_guard BEFORE UPDATE OR INSERT ON listing
FOR EACH ROW EXECUTE FUNCTION check_listing_review();

INSERT INTO schema_version(version) VALUES ('2.1');
REVOKE EXECUTE ON FUNCTION api_actor(),guard_verification(),guard_voucher(),bump_cart_revision(),
    place_order(text,jsonb,timestamptz),guard_order_status(),guard_line_quantity(),
    guard_money(),guard_period(),guard_settlement_entry(),check_sender(),check_listing_review()
    FROM PUBLIC;
COMMIT;
