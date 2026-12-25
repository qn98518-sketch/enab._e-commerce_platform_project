-- enab. 2.1 | Cài mới trên CSDL trống. Không chạy migration sau tệp này.
BEGIN;
CREATE SCHEMA enab;
REVOKE ALL ON SCHEMA enab FROM PUBLIC;
SET LOCAL search_path = enab, pg_catalog;

-- 01 | Tài khoản và hồ sơ | BUY-06, BUY-10, BUY-16, SEL-01, SEL-03
-- Mỗi tài khoản gắn một định danh của dịch vụ đăng nhập.
CREATE TABLE account (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_subject text NOT NULL UNIQUE,
    email text NOT NULL CHECK (btrim(email) <> ''),
    display_name text NOT NULL,
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','locked','closed')),
    preferences jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(preferences) = 'object'),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX account_email ON account (lower(btrim(email)));

-- Sổ địa chỉ riêng, tối đa một địa chỉ mặc định.
CREATE TABLE address (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id uuid NOT NULL REFERENCES account,
    recipient text NOT NULL,
    phone text NOT NULL,
    city text NOT NULL,
    detail text NOT NULL,
    is_default boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX address_default ON address (account_id) WHERE is_default;

-- Phương thức thanh toán đã được đối tác thay bằng mã tham chiếu.
CREATE TABLE payment_method (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id uuid NOT NULL REFERENCES account,
    provider text NOT NULL,
    token_ref text NOT NULL,
    masked_label text NOT NULL,
    UNIQUE (provider, token_ref)
);

-- Mỗi lần nộp hồ sơ bán là một bản có quyết định riêng.
CREATE TABLE application (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    applicant_id uuid NOT NULL REFERENCES account,
    subject_type text NOT NULL CHECK (subject_type IN ('individual','representative','organization')),
    legal_name text NOT NULL,
    evidence_ref text,
    previous_id uuid REFERENCES application,
    status text NOT NULL CHECK (status IN ('draft','submitted','needs_info','approved','rejected','appealed')),
    reason text,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, applicant_id)
);

-- Gian hàng gắn đúng người nộp hồ sơ. Dịch vụ kiểm tra kết quả duyệt khi mở bán.
CREATE TABLE shop (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES account,
    application_id uuid NOT NULL,
    name text NOT NULL,
    profile jsonb NOT NULL DEFAULT '{}',
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','suspended','closed')),
    FOREIGN KEY (application_id, owner_id) REFERENCES application(id, applicant_id)
);
CREATE INDEX shop_owner ON shop(owner_id);

-- Thành viên được giao vai trò nghiệp vụ tại một shop.
CREATE TABLE shop_role (
    shop_id uuid REFERENCES shop,
    user_id uuid REFERENCES account,
    role text CHECK (role IN ('catalog','orders','finance','support')),
    revoked_at timestamptz,
    PRIMARY KEY (shop_id, user_id, role)
);

-- 02 | Danh mục, sản phẩm và biến thể | BUY-02, BUY-05, SEL-04, SP01–05
-- Cây ngành hàng dùng chung.
CREATE TABLE category (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_id uuid REFERENCES category,
    name text NOT NULL,
    active boolean NOT NULL DEFAULT true,
    CHECK (parent_id IS DISTINCT FROM id)
);

-- Định danh sản phẩm ổn định trong shop.
CREATE TABLE product (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id uuid NOT NULL REFERENCES shop,
    category_id uuid NOT NULL REFERENCES category,
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','live','stopped')),
    published_at timestamptz,
    UNIQUE (id, shop_id),
    CHECK (status <> 'live' OR published_at IS NOT NULL)
);
CREATE INDEX product_listing ON product(category_id, published_at DESC) WHERE status = 'live';

-- Một bản nội dung có số phiên bản và số lần sửa để phát hiện xung đột.
CREATE TABLE listing (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id uuid NOT NULL REFERENCES product,
    version integer NOT NULL CHECK (version > 0),
    revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
    step smallint NOT NULL DEFAULT 0 CHECK (step BETWEEN 0 AND 3),
    title text,
    description text,
    origin text,
    evidence_ref text,
    attributes jsonb NOT NULL DEFAULT '{}',
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','needs_info','approved','rejected','archived')),
    reason text,
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (product_id, version),
    CHECK (status NOT IN ('submitted','approved') OR
        (coalesce(btrim(title),'') <> '' AND coalesce(btrim(description),'') <> ''))
);
CREATE UNIQUE INDEX listing_current ON listing(product_id) WHERE status = 'approved';

-- Ảnh của từng phiên bản, vị trí 0 là ảnh chính.
CREATE TABLE listing_image (
    listing_id uuid REFERENCES listing,
    position integer CHECK (position >= 0),
    object_key text NOT NULL,
    alt text NOT NULL CHECK (btrim(alt) <> ''),
    PRIMARY KEY (listing_id, position)
);

-- Đơn vị bán có mã riêng trong shop và mã cũ phục vụ liên kết từ giao diện.
CREATE TABLE sku (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id uuid NOT NULL,
    shop_id uuid NOT NULL REFERENCES shop,
    code text NOT NULL CHECK (btrim(code) <> ''),
    legacy_id text UNIQUE,
    variant text,
    price bigint NOT NULL CHECK (price >= 0),
    stock integer NOT NULL CHECK (stock >= 0),
    held integer NOT NULL DEFAULT 0 CHECK (held BETWEEN 0 AND stock),
    capacity integer CHECK (capacity >= 0),
    active boolean NOT NULL DEFAULT true,
    FOREIGN KEY (product_id, shop_id) REFERENCES product(id, shop_id),
    UNIQUE (shop_id, code),
    UNIQUE (id, shop_id)
);
CREATE INDEX sku_product ON sku(product_id);
CREATE INDEX sku_available ON sku(price, id) WHERE active AND stock > held;

-- 03 | Xác minh, hỗ trợ và nội dung | BUY-03, BUY-04, BUY-12, BUY-14, SEL-02, SEL-09, UQ01–04
-- Nhãn made phải trỏ đến SKU trong đúng shop. Các nhãn còn lại ở cấp shop.
CREATE TABLE claim (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id uuid NOT NULL REFERENCES shop,
    sku_id uuid,
    kind text NOT NULL CHECK (kind IN ('verified','inclusive','owned','made','benefit')),
    status text NOT NULL CHECK (status IN ('submitted','needs_info','approved','rejected','revoked','appealed')),
    evidence_ref text NOT NULL,
    consent_version text,
    consent_at timestamptz,
    withdrawn_at timestamptz,
    valid_from timestamptz NOT NULL,
    valid_until timestamptz,
    FOREIGN KEY (sku_id, shop_id) REFERENCES sku(id, shop_id),
    CHECK ((kind = 'made') = (sku_id IS NOT NULL)),
    CHECK (valid_until IS NULL OR valid_until > valid_from),
    CHECK (consent_at IS NULL OR consent_version IS NOT NULL)
);
CREATE INDEX claim_scope ON claim(shop_id, kind, sku_id) WHERE status = 'approved';

-- Lời mời hỗ trợ chỉ tác động đến một phiên bản nháp.
CREATE TABLE draft_grant (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id uuid NOT NULL REFERENCES listing,
    invited_by uuid NOT NULL REFERENCES account,
    invite_email text NOT NULL,
    helper_id uuid REFERENCES account,
    can_edit boolean NOT NULL DEFAULT false,
    status text NOT NULL CHECK (status IN ('pending','active','revoked','expired','completed')),
    invited_at timestamptz NOT NULL DEFAULT now(),
    invite_until timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    CHECK (invited_at < invite_until AND invite_until <= expires_at),
    CHECK (status <> 'active' OR helper_id IS NOT NULL),
    CHECK (helper_id IS DISTINCT FROM invited_by)
);
CREATE INDEX grant_helper ON draft_grant(helper_id, listing_id) WHERE status = 'active';

-- Nội dung công khai, gồm cả từng phiên bản chính sách.
CREATE TABLE content (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    kind text NOT NULL CHECK (kind IN ('story','collection','policy','help','banner','need')),
    slug text NOT NULL,
    version integer NOT NULL CHECK (version > 0),
    title text NOT NULL,
    body text NOT NULL,
    published_at timestamptz,
    ends_at timestamptz,
    UNIQUE (kind, slug, version),
    CHECK (ends_at IS NULL OR ends_at > published_at)
);

-- Một sản phẩm có thể thuộc nhiều bộ sưu tập hoặc nhóm nhu cầu.
CREATE TABLE content_product (
    content_id uuid REFERENCES content,
    product_id uuid REFERENCES product,
    position integer NOT NULL DEFAULT 0,
    PRIMARY KEY (content_id, product_id)
);

-- Ghi từng lần người dùng đồng ý hoặc rút lại theo phiên bản.
CREATE TABLE consent (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES account,
    content_id uuid NOT NULL REFERENCES content,
    accepted boolean NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT now()
);

-- 04 | Giỏ hàng, ưu đãi và cá nhân hóa | BUY-07, BUY-09, GC01–08, GD01–04, SEL-08.02
-- Giỏ cá nhân và giỏ chia sẻ độc lập. Phiên bản tăng sau mỗi lần sửa.
CREATE TABLE cart (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES account,
    kind text NOT NULL CHECK (kind IN ('personal','shared')),
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','review','revoked','completed')),
    revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
    UNIQUE (id, owner_id, kind)
);
CREATE UNIQUE INDEX cart_personal ON cart(owner_id) WHERE kind = 'personal' AND status = 'open';

-- Mỗi SKU xuất hiện tối đa một lần trong một giỏ.
CREATE TABLE cart_item (
    cart_id uuid REFERENCES cart,
    sku_id uuid REFERENCES sku,
    quantity integer NOT NULL CHECK (quantity > 0),
    selected boolean NOT NULL DEFAULT true,
    PRIMARY KEY (cart_id, sku_id)
);

-- Quyền soạn giỏ gắn người nhận và thời điểm hết hạn.
CREATE TABLE cart_invite (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    cart_id uuid NOT NULL,
    owner_id uuid NOT NULL,
    kind text NOT NULL DEFAULT 'shared' CHECK (kind = 'shared'),
    email text NOT NULL,
    helper_id uuid REFERENCES account,
    invited_at timestamptz NOT NULL DEFAULT now(),
    invite_until timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    accepted_at timestamptz,
    revoked_at timestamptz,
    FOREIGN KEY (cart_id, owner_id, kind) REFERENCES cart(id, owner_id, kind),
    CHECK (invited_at < invite_until AND invite_until <= expires_at),
    CHECK (accepted_at IS NULL OR (helper_id IS NOT NULL AND accepted_at >= invited_at AND accepted_at < invite_until)),
    CHECK (owner_id IS DISTINCT FROM helper_id)
);

-- Chương trình giảm giá theo phần trăm. Shop trống biểu thị mã toàn sàn.
CREATE TABLE voucher (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id uuid REFERENCES shop,
    code text NOT NULL UNIQUE CHECK (code = upper(code)),
    percent_off integer NOT NULL CHECK (percent_off BETWEEN 1 AND 100),
    min_spend bigint NOT NULL DEFAULT 0 CHECK (min_spend >= 0),
    max_discount bigint NOT NULL CHECK (max_discount >= 0),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    enabled boolean NOT NULL DEFAULT true,
    CHECK (ends_at > starts_at)
);

-- Ví ưu đãi của từng người dùng.
CREATE TABLE wallet (
    user_id uuid REFERENCES account,
    voucher_id uuid REFERENCES voucher,
    saved_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, voucher_id)
);

-- Yêu thích và xem gần đây là hai hành vi riêng biệt.
CREATE TABLE product_mark (
    user_id uuid REFERENCES account,
    sku_id uuid REFERENCES sku,
    kind text CHECK (kind IN ('favorite','viewed')),
    marked_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, sku_id, kind)
);

-- Một người chỉ theo dõi một gian hàng một lần.
CREATE TABLE shop_follow (
    user_id uuid REFERENCES account,
    shop_id uuid REFERENCES shop,
    PRIMARY KEY (user_id, shop_id)
);

-- 05 | Đặt hàng và tồn kho | BUY-07, BUY-08, GD05–06, DH01, SEL-05
-- Đề xuất một shop mỗi đơn. Khóa gửi lại tách theo người mua.
CREATE TABLE sales_order (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    buyer_id uuid NOT NULL REFERENCES account,
    shop_id uuid NOT NULL REFERENCES shop,
    request_key text NOT NULL CHECK (btrim(request_key) <> ''),
    source text NOT NULL CHECK (source IN ('personal','shared','buy_now')),
    cart_id uuid,
    cart_revision integer,
    voucher_id uuid REFERENCES voucher,
    policy_id uuid REFERENCES content,
    recipient jsonb NOT NULL CHECK (jsonb_typeof(recipient) = 'object'
        AND recipient ?& ARRAY['name','phone','city','address']),
    invoice jsonb,
    delivery text NOT NULL,
    method text NOT NULL CHECK (method IN ('cod','online')),
    subtotal bigint NOT NULL CHECK (subtotal >= 0),
    shipping bigint NOT NULL CHECK (shipping >= 0),
    discount bigint NOT NULL DEFAULT 0 CHECK (discount BETWEEN 0 AND subtotal),
    extra_fees bigint NOT NULL DEFAULT 0 CHECK (extra_fees >= 0),
    total bigint GENERATED ALWAYS AS (subtotal - discount + shipping + extra_fees) STORED,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN
        ('pending','confirmed','processing','shipping','failed_delivery','delivered','completed','cancelled')),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (buyer_id, request_key),
    UNIQUE (id, shop_id),
    UNIQUE (id, buyer_id),
    FOREIGN KEY (cart_id, buyer_id, source) REFERENCES cart(id, owner_id, kind),
    CHECK ((source = 'buy_now' AND cart_id IS NULL AND cart_revision IS NULL)
        OR (source <> 'buy_now' AND cart_id IS NOT NULL AND cart_revision IS NOT NULL AND cart_revision >= 0))
);
CREATE UNIQUE INDEX shared_order_once ON sales_order(cart_id) WHERE source = 'shared';
CREATE INDEX buyer_orders ON sales_order(buyer_id, created_at DESC);
CREATE INDEX seller_orders ON sales_order(shop_id, status, created_at DESC);

-- Dòng đơn giữ giá và mô tả tại lúc đặt. Hai khóa ngoại ngăn trộn shop.
CREATE TABLE order_item (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid NOT NULL,
    shop_id uuid NOT NULL,
    sku_id uuid NOT NULL,
    item_name text NOT NULL,
    variant text,
    image_key text,
    unit_price bigint NOT NULL CHECK (unit_price >= 0),
    quantity integer NOT NULL CHECK (quantity > 0),
    line_total bigint GENERATED ALWAYS AS (unit_price * quantity) STORED,
    UNIQUE (order_id, sku_id),
    UNIQUE (id, order_id),
    FOREIGN KEY (order_id, shop_id) REFERENCES sales_order(id, shop_id),
    FOREIGN KEY (sku_id, shop_id) REFERENCES sku(id, shop_id)
);

-- Mỗi dòng đơn giữ hàng một lần. Trạng thái kết thúc ngăn giải phóng lại.
CREATE TABLE reservation (
    item_id uuid PRIMARY KEY REFERENCES order_item,
    expires_at timestamptz NOT NULL,
    status text NOT NULL CHECK (status IN ('held','released','consumed'))
);
CREATE INDEX reservation_due ON reservation(expires_at) WHERE status = 'held';

-- Dòng thời gian của đơn, kể cả lý do hủy.
CREATE TABLE order_event (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid NOT NULL REFERENCES sales_order,
    event_key text NOT NULL,
    actor_id uuid REFERENCES account,
    status text NOT NULL,
    reason text,
    occurred_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (order_id, event_key)
);

-- 06 | Giao nhận, hậu mãi và thanh toán | BUY-08, SEL-05, SEL-06, C03–06
-- Một đơn có thể chia thành nhiều kiện.
CREATE TABLE shipment (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid NOT NULL REFERENCES sales_order,
    carrier text NOT NULL,
    tracking_no text NOT NULL,
    status text NOT NULL CHECK (status IN ('created','packed','shipping','delivered','failed','returned')),
    pickup_at timestamptz,
    handover_ref text,
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (carrier, tracking_no)
);

-- Nhiều lần thử thu, mỗi tham chiếu đối tác chỉ ghi một lần.
CREATE TABLE payment (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid NOT NULL REFERENCES sales_order,
    provider text NOT NULL,
    external_ref text NOT NULL,
    amount bigint NOT NULL CHECK (amount > 0),
    status text NOT NULL CHECK (status IN ('pending','succeeded','failed')),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (provider, external_ref),
    UNIQUE (id, order_id)
);
CREATE UNIQUE INDEX payment_success ON payment(order_id) WHERE status = 'succeeded';

-- Yêu cầu hậu mãi theo dòng hàng của đúng người mua.
CREATE TABLE return_case (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id uuid NOT NULL,
    order_id uuid NOT NULL,
    buyer_id uuid NOT NULL,
    quantity integer NOT NULL CHECK (quantity > 0),
    reason text NOT NULL,
    evidence_ref text,
    reply text,
    status text NOT NULL CHECK (status IN ('opened','reviewing','needs_info','approved','rejected','received','disputed','closed')),
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (item_id, order_id) REFERENCES order_item(id, order_id),
    FOREIGN KEY (order_id, buyer_id) REFERENCES sales_order(id, buyer_id),
    UNIQUE (id, order_id)
);

-- Hoàn một phần hoặc toàn bộ. Cho phép hoàn do hủy đơn mà không trả hàng.
CREATE TABLE refund (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid NOT NULL,
    payment_id uuid NOT NULL,
    case_id uuid,
    request_key text NOT NULL UNIQUE,
    external_ref text,
    amount bigint NOT NULL CHECK (amount > 0),
    status text NOT NULL CHECK (status IN ('pending','succeeded','failed')),
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (payment_id, order_id) REFERENCES payment(id, order_id),
    FOREIGN KEY (case_id, order_id) REFERENCES return_case(id, order_id)
);
CREATE INDEX refund_payment ON refund(payment_id, status);

-- Một đánh giá hiện hành cho mỗi dòng hàng.
CREATE TABLE review (
    item_id uuid PRIMARY KEY,
    order_id uuid NOT NULL,
    buyer_id uuid NOT NULL,
    stars smallint NOT NULL CHECK (stars BETWEEN 1 AND 5),
    body text,
    seller_reply text,
    updated_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (item_id, order_id) REFERENCES order_item(id, order_id),
    FOREIGN KEY (order_id, buyer_id) REFERENCES sales_order(id, buyer_id)
);

-- 07 | Đối soát và chi trả | SEL-07, TC01–02, C07–08
-- Mỗi kỳ theo một shop. Kết thúc kỳ dùng mốc loại trừ.
CREATE TABLE settlement (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id uuid NOT NULL REFERENCES shop,
    starts_on date NOT NULL,
    ends_on date NOT NULL,
    status text NOT NULL CHECK (status IN ('open','disputed','approved','paid')),
    UNIQUE (id, shop_id),
    UNIQUE (shop_id, starts_on),
    CHECK (ends_on > starts_on)
);

-- Sổ ghi nhận có dấu. Mỗi sự kiện nguồn sinh một bút toán duy nhất.
CREATE TABLE ledger_entry (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    settlement_id uuid NOT NULL,
    shop_id uuid NOT NULL,
    order_id uuid NOT NULL,
    source_key text NOT NULL UNIQUE,
    kind text NOT NULL CHECK (kind IN ('sale','fee','refund','adjustment')),
    amount bigint NOT NULL CHECK (amount <> 0),
    reason text,
    occurred_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (settlement_id, shop_id) REFERENCES settlement(id, shop_id),
    FOREIGN KEY (order_id, shop_id) REFERENCES sales_order(id, shop_id),
    CHECK ((kind = 'sale' AND amount > 0) OR (kind IN ('fee','refund') AND amount < 0)
        OR (kind = 'adjustment' AND reason IS NOT NULL))
);
CREATE INDEX ledger_period ON ledger_entry(settlement_id);

-- Mã nhận tiền do bên cung cấp quản lý.
CREATE TABLE payout_account (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id uuid NOT NULL REFERENCES shop,
    recipient_ref text NOT NULL,
    masked_label text NOT NULL,
    verified_at timestamptz,
    UNIQUE (id, shop_id)
);

-- Một lệnh chi cho mỗi kỳ. Khi thử lại dùng cùng khóa.
CREATE TABLE payout (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    settlement_id uuid NOT NULL UNIQUE,
    shop_id uuid NOT NULL,
    destination_id uuid NOT NULL,
    request_key text NOT NULL UNIQUE,
    amount bigint NOT NULL CHECK (amount > 0),
    status text NOT NULL CHECK (status IN ('pending','succeeded','failed')),
    external_ref text,
    paid_at timestamptz,
    FOREIGN KEY (settlement_id, shop_id) REFERENCES settlement(id, shop_id),
    FOREIGN KEY (destination_id, shop_id) REFERENCES payout_account(id, shop_id)
);

-- Chi phí tự nhập chỉ dùng để ước tính lợi nhuận.
CREATE TABLE expense (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id uuid NOT NULL REFERENCES shop,
    incurred_on date NOT NULL,
    amount bigint NOT NULL CHECK (amount > 0),
    note text
);

-- 08 | Hội thoại, phiếu hỗ trợ và nhật ký | BUY-11–13, SEL-06, SEL-09, B07, C03
-- Hội thoại của người mua với shop, có thể gắn với một đơn.
CREATE TABLE conversation (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    buyer_id uuid NOT NULL REFERENCES account,
    shop_id uuid NOT NULL REFERENCES shop,
    order_id uuid,
    sku_id uuid,
    FOREIGN KEY (order_id, buyer_id) REFERENCES sales_order(id, buyer_id),
    FOREIGN KEY (order_id, shop_id) REFERENCES sales_order(id, shop_id),
    FOREIGN KEY (sku_id, shop_id) REFERENCES sku(id, shop_id)
);

-- Khóa phía thiết bị giúp gửi lại tin mà không nhân đôi.
CREATE TABLE message (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id uuid NOT NULL REFERENCES conversation,
    sender_id uuid NOT NULL REFERENCES account,
    client_key text NOT NULL,
    body text NOT NULL CHECK (btrim(body) <> ''),
    sent_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (sender_id, client_key)
);
CREATE INDEX message_history ON message(conversation_id, sent_at, id);

-- Hộp thông báo cá nhân.
CREATE TABLE notification (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_id uuid NOT NULL REFERENCES account,
    event_key text NOT NULL,
    body text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    read_at timestamptz,
    UNIQUE (recipient_id, event_key)
);
CREATE INDEX unread ON notification(recipient_id, created_at DESC) WHERE read_at IS NULL;

-- Phiếu hỗ trợ, tra soát, yêu cầu giúp đăng bán hoặc báo sai nhãn.
CREATE TABLE ticket (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    requester_id uuid NOT NULL REFERENCES account,
    topic text NOT NULL,
    detail text NOT NULL,
    order_id uuid REFERENCES sales_order,
    claim_id uuid REFERENCES claim,
    listing_id uuid REFERENCES listing,
    settlement_id uuid REFERENCES settlement,
    evidence_ref text,
    status text NOT NULL CHECK (status IN ('open','processing','needs_info','closed')),
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Lịch sử trao đổi theo từng phiếu.
CREATE TABLE ticket_reply (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id uuid NOT NULL REFERENCES ticket,
    author_id uuid NOT NULL REFERENCES account,
    body text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Tiếp nhận thông báo đối tác sau xác thực.
CREATE TABLE external_event (
    provider text,
    event_key text,
    payload_hash text NOT NULL,
    received_at timestamptz NOT NULL DEFAULT now(),
    processed_at timestamptz,
    PRIMARY KEY (provider, event_key)
);

-- Nhật ký liên phân hệ. Actor trống dành cho tác vụ hệ thống.
CREATE TABLE audit_event (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id uuid REFERENCES account,
    action text NOT NULL,
    entity_type text NOT NULL,
    entity_id uuid NOT NULL,
    correlation_id uuid NOT NULL,
    result text NOT NULL,
    reason text,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_lookup ON audit_event(entity_type, entity_id, created_at DESC);

-- Chỉ trả thông tin nhãn được phép công khai.
CREATE VIEW visible_claim AS
SELECT c.id, c.shop_id, c.sku_id, c.kind
FROM claim c JOIN shop s ON s.id = c.shop_id
WHERE c.status = 'approved' AND s.status = 'active'
  AND c.consent_at <= now() AND c.withdrawn_at IS NULL
  AND c.valid_from <= now() AND (c.valid_until IS NULL OR now() < c.valid_until);

CREATE VIEW catalog AS
SELECT k.id, k.legacy_id, k.shop_id, s.name AS shop_name, k.product_id,
       l.title, l.description, k.variant, k.price, k.stock - k.held AS available,
       i.object_key, i.alt, p.category_id,
       EXISTS (SELECT 1 FROM visible_claim c WHERE c.sku_id = k.id AND c.kind = 'made') AS made
FROM sku k
JOIN product p ON p.id = k.product_id
JOIN shop s ON s.id = k.shop_id
JOIN listing l ON l.product_id = p.id AND l.status = 'approved'
JOIN listing_image i ON i.listing_id = l.id AND i.position = 0
WHERE s.status = 'active' AND p.status = 'live' AND p.published_at <= now()
  AND k.active AND EXISTS (SELECT 1 FROM category g WHERE g.id = p.category_id AND g.active);

CREATE VIEW settlement_total AS
SELECT s.id, s.shop_id, s.starts_on, s.ends_on, s.status,
       coalesce(sum(e.amount), 0) AS net_vnd
FROM settlement s LEFT JOIN ledger_entry e ON e.settlement_id = s.id
GROUP BY s.id;

REVOKE ALL ON ALL TABLES IN SCHEMA enab FROM PUBLIC;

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
