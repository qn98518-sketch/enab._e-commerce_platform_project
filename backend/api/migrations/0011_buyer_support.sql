-- Browser checkout only supplies fictional references. These rows grant no order access.
CREATE TABLE demo_order_references (
  buyer_id text NOT NULL,
  order_id text NOT NULL,
  shops jsonb NOT NULL,
  PRIMARY KEY (buyer_id, order_id)
);
INSERT INTO help_articles (id,kind,category,title,body,status,updated_at)
VALUES ('sample-support-guide','guide','Đơn hàng','Cách yêu cầu hỗ trợ cho đơn hàng',
E'Mở Đơn hàng và tìm mã đơn cần hỗ trợ.\nChọn Yêu cầu hỗ trợ, nhập chủ đề và mô tả vấn đề.\nGửi yêu cầu và giữ mã phiếu để xem tiến độ.',
'published','2026-12-16T00:00:00Z');
