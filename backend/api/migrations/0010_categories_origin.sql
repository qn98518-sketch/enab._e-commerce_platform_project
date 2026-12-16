CREATE TABLE IF NOT EXISTS category_rules (
  name text PRIMARY KEY,
  attributes jsonb NOT NULL DEFAULT '[]',
  origin_evidence_required boolean NOT NULL DEFAULT false,
  revision integer NOT NULL DEFAULT 1
);
INSERT INTO category_rules (name,attributes,origin_evidence_required) VALUES
('Thủ công','[{"key":"material","label":"Chất liệu (mẫu)","required":false}]',false),
('Thời trang','[{"key":"size","label":"Kích thước (mẫu)","required":false}]',false),
('Gia dụng','[]',false),('Làm đẹp','[]',false),('Công nghệ','[]',false),
('Văn phòng phẩm','[]',false),('Quà tặng','[]',false),
('Thực phẩm','[{"key":"ingredients","label":"Thành phần (mẫu)","required":true}]',true)
ON CONFLICT (name) DO NOTHING;
CREATE TABLE IF NOT EXISTS product_origin_evidence (
  id text PRIMARY KEY,
  draft_id text NOT NULL REFERENCES product_drafts(id),
  seller_id text NOT NULL,
  filename text NOT NULL,
  content_type text NOT NULL,
  ciphertext bytea NOT NULL,
  nonce bytea NOT NULL,
  auth_tag bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
