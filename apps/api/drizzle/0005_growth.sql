CREATE TABLE expenses (
 id uuid PRIMARY KEY,store_id uuid NOT NULL REFERENCES stores,incurred_at timestamptz NOT NULL,
 amount bigint NOT NULL CHECK(amount>0),description text NOT NULL,revision integer NOT NULL DEFAULT 1
);
CREATE INDEX expense_period ON expenses(store_id,incurred_at);
CREATE TABLE promotions (
 id uuid PRIMARY KEY,store_id uuid NOT NULL REFERENCES stores,title text NOT NULL,start_at timestamptz NOT NULL,end_at timestamptz NOT NULL,
 percent integer NOT NULL CHECK(percent BETWEEN 1 AND 100),budget bigint NOT NULL CHECK(budget>0),
 stopped_at timestamptz, revision integer NOT NULL DEFAULT 1, CHECK(start_at<end_at),UNIQUE(store_id,id)
);
CREATE TABLE promotion_items (
 store_id uuid NOT NULL,promotion_id uuid NOT NULL,sku_id uuid NOT NULL,PRIMARY KEY(promotion_id,sku_id),
 FOREIGN KEY(store_id,promotion_id) REFERENCES promotions(store_id,id),FOREIGN KEY(store_id,sku_id) REFERENCES skus(store_id,id)
);
CREATE TABLE store_reviews (
 id uuid PRIMARY KEY,line_id uuid UNIQUE NOT NULL REFERENCES order_lines,rating integer NOT NULL CHECK(rating BETWEEN 1 AND 5),
 display_name text,body text NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE review_replies (
 review_id uuid PRIMARY KEY REFERENCES store_reviews,actor_id uuid NOT NULL REFERENCES users,body text NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT ON expenses,promotions,promotion_items,store_reviews,review_replies TO enab_app;
GRANT UPDATE(amount,description,incurred_at,revision) ON expenses TO enab_app;
GRANT UPDATE(title,start_at,end_at,percent,budget,stopped_at,revision) ON promotions TO enab_app;
GRANT DELETE ON promotion_items TO enab_app;
