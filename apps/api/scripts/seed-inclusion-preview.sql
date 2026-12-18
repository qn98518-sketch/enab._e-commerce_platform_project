-- User-authorized UI sample groups. No claims, consent, roles or account records.
-- Uses existing public sample products; re-running replaces only this profile key.
BEGIN;
DO $seed$
DECLARE
  sample_shop uuid;
  config jsonb := '{"version":1,"groups":[
    {"kind":"owned","productIds":["divyangkart-sunflower-flower-pot-f9da83","divyangkart-key-ring-549105"]},
    {"kind":"benefit","productIds":["divyangkart-bow-hair-clip-e1d828","divyangkart-scrunchy-rubber-band-c33f4d"]},
    {"kind":"made","productIds":["divyangkart-rose-486ddb","divyangkart-potli-85145f"]}
  ]}';
BEGIN
  SELECT id INTO STRICT sample_shop FROM enab.shop
    WHERE slug='enab-mau-divyangkart' AND profile->>'is_sample'='true'
      AND profile->>'sample_import'='divyangkart-v1' AND status='active' FOR UPDATE;
  IF (SELECT count(DISTINCT k.legacy_id)
      FROM jsonb_array_elements(config->'groups') g,
      jsonb_array_elements_text(g->'productIds') p(id)
      JOIN enab.catalog k ON k.legacy_id=p.id AND k.shop_id=sample_shop) <> 6 THEN
    RAISE EXCEPTION 'Expected all six existing public sample products in the same shop';
  END IF;
  UPDATE enab.shop SET profile=jsonb_set(profile,'{inclusion_preview}',config,true) WHERE id=sample_shop;
END
$seed$;
COMMIT;
