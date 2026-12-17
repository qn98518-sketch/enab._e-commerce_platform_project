-- enab. | Marketplace và Seller Hub | Thiết kế tham chiếu 1.0
-- Chạy một lần trong cơ sở dữ liệu PostgreSQL thử nghiệm trống.
-- Dừng nếu đã có schema enab. Không thay đổi cấu hình ứng dụng.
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
COMMIT;
