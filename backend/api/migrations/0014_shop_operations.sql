-- Fixed fictional order history. Shop identity is independent of its display name.
CREATE TABLE demo_shop_orders (
 id text PRIMARY KEY, seller_id text NOT NULL, item text NOT NULL,
 placed_at timestamptz NOT NULL, due_at timestamptz NOT NULL, completed boolean NOT NULL
);
INSERT INTO demo_shop_orders VALUES
 ('M-101','demo-seller','Túi vải',now()-interval '1 day',now()+interval '1 day',false),
 ('M-102','demo-seller','Khăn tay',now()-interval '3 days',now()-interval '1 day',false),
 ('M-103','demo-seller','Hộp quà',now()-interval '14 days',now()-interval '7 days',false),
 ('M-104','demo-seller','Giỏ mây',now()-interval '2 days',now()-interval '1 day',true),
 ('M-105','other-shop','Mẫu đối chứng',now()-interval '1 day',now()-interval '1 hour',false);
