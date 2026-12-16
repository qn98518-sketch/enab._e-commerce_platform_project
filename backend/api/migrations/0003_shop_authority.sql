CREATE TABLE IF NOT EXISTS seller_shop_authority (
  seller_id text PRIMARY KEY,
  status text NOT NULL CHECK (status IN ('active', 'suspended', 'revoked')),
  reason text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO seller_shop_authority (seller_id,status) VALUES ('demo-seller','active')
ON CONFLICT (seller_id) DO NOTHING;
