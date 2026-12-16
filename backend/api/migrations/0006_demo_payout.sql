CREATE TABLE IF NOT EXISTS seller_payout_settings (
  seller_id text PRIMARY KEY,
  bank_name text NOT NULL,
  account_ciphertext bytea NOT NULL,
  nonce bytea NOT NULL,
  auth_tag bytea NOT NULL,
  account_last_four text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
