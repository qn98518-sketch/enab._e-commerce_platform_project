import type { Pool } from "pg";

// Browser links can still contain the original store name after a profile update.
export async function shopKey(pool: Pool, name: string) {
  if (name === "Nhà Mây" || name === "demo-seller") return "demo-seller";
  const profile = await pool.query(
    "SELECT published->>'name' AS name FROM shop_profiles WHERE seller_id='demo-seller'",
  );
  return name === profile.rows[0]?.name ? "demo-seller" : name;
}
