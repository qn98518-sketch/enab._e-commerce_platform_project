# Phase 1 v2.1 catalog preflight

From the repository root, run the catalog check with Node.js.

```sh
node database/phase1/catalog/preflight.mjs
node database/phase1/catalog/preflight.mjs --export > /tmp/enab-catalog-preflight.json
```

The check reads the prototype catalog and category taxonomy. It verifies the documented baseline of 77 unique SKU IDs, 75 product groups, 10 shops and 8 source category labels. It preserves each SKU ID as `legacy_id`, groups variants by stable shop ID and family, and uses the SKU ID for standalone products. It also checks the expected price, stock and variant for SKU 29. Category assignments use the source taxonomy codes from `apps/web/features/catalog/data/mapping.json`, which are finer-grained than the eight source labels.

Supply a JSON file with two objects named `shops` and `categories`. Key `shops` by prototype IDs such as `moc-studio`, and key `categories` by taxonomy codes such as `C04-03-01`. Use the actual UUIDs from `enab.shop.id` and `enab.category.id` as the values.

```sh
node database/phase1/catalog/preflight.mjs --mappings path/to/verified-ids.json --require-mappings --export > /tmp/enab-catalog-mapping.json
```

Unmapped UUIDs appear as null in the export. The check reports missing mappings and exits with status 1 on invalid catalog data or invalid mapping entries. With `--require-mappings`, it also exits with status 1 when any mapping is missing. Use `--catalog` to check a different input JSON file against the same baseline and taxonomy.

This export is a dry run for review. It does not connect to a database or generate SQL. The JSON retains the prototype product names and image paths for review. The eventual import must resolve actual storage object keys, assign SKU codes, and follow the agreed shop and listing approval rules. Demo `made` and `verified` flags are excluded because Phase 1 labels depend on an approved claim.
