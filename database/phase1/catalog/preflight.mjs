import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";

const expected = { skus: 77, products: 75, shops: 10, categoryLabels: 8 };
const catalogURL = new URL(
  "../../../apps/web/features/catalog/data/catalog.json",
  import.meta.url,
);
const categoryURL = new URL(
  "../../../apps/web/features/catalog/data/mapping.json",
  import.meta.url,
);
const taxonomyURL = new URL(
  "../../../apps/web/features/catalog/data/taxonomy.json",
  import.meta.url,
);
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const key = /^[A-Za-z0-9_-]+$/;
const text = (value) => typeof value === "string" && value.trim().length > 0;

function readJSON(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function indexActiveCategories(branches, result = new Set()) {
  for (const [id, , children, enabled] of branches) {
    if (enabled !== false) {
      result.add(id);
      indexActiveCategories(children, result);
    }
  }
  return result;
}

function loadMapping(file, errors) {
  const mappings = file ? readJSON(file) : {};
  const result = {};
  for (const kind of ["shops", "categories"]) {
    const entries = mappings?.[kind] ?? {};
    const table = new Map();
    const mappedShopIds = new Set();
    if (!entries || typeof entries !== "object" || Array.isArray(entries)) {
      errors.push(
        `Mapping field "${kind}" must be an object keyed by local ID.`,
      );
    } else {
      for (const [id, value] of Object.entries(entries)) {
        if (
          !key.test(id) ||
          typeof value !== "string" ||
          !uuid.test(value) ||
          /^0{8}(?:-0{4}){3}-0{12}$/.test(value)
        ) {
          errors.push(`Invalid mapping for ${kind} ID "${id}".`);
        } else {
          const canonicalId = value.toLowerCase();
          if (kind === "shops" && mappedShopIds.has(canonicalId)) {
            errors.push(
              `Multiple local shops map to the same canonical shop UUID at "${id}".`,
            );
          }
          if (kind === "shops") mappedShopIds.add(canonicalId);
          table.set(id, canonicalId);
        }
      }
    }
    result[kind] = table;
  }
  return result;
}

function review(source, categoryBySku, taxonomy, mappings, errors) {
  const legacyIds = new Set();
  const shops = new Map();
  const categoryLabels = new Set();
  const categories = new Set();
  const groups = new Map();
  for (const [index, row] of source.entries()) {
    const legacyId = row?.id;
    if (!text(legacyId) || !key.test(legacyId)) {
      errors.push(`Invalid legacy SKU ID in row ${index + 1}.`);
      continue;
    }
    if (legacyIds.has(legacyId)) {
      errors.push(`Duplicate legacy SKU ID "${legacyId}".`);
      continue;
    }
    legacyIds.add(legacyId);
    if (
      !text(row.shopId) ||
      !key.test(row.shopId) ||
      !text(row.shop) ||
      !text(row.category) ||
      !text(row.name) ||
      !text(row.image) ||
      !Number.isSafeInteger(row.price) ||
      row.price < 0 ||
      !Number.isInteger(row.stock) ||
      row.stock < 0 ||
      row.stock > 2_147_483_647 ||
      (row.family !== undefined && !text(row.family))
    ) {
      errors.push(
        `Incomplete or invalid catalog fields for SKU "${legacyId}".`,
      );
      continue;
    }
    const shopName = shops.get(row.shopId);
    if (shopName && shopName !== row.shop) {
      errors.push(
        `Conflicting display names for local shop ID "${row.shopId}".`,
      );
    }
    shops.set(row.shopId, row.shop);
    categoryLabels.add(row.category);
    // Prototype SKU IDs index mapping.json. An explicit category ID takes priority.
    const categoryCode =
      row.categoryId ??
      (/^\d+$/.test(legacyId) ? categoryBySku[Number(legacyId)] : undefined);
    if (!categoryCode || !taxonomy.has(categoryCode)) {
      errors.push(`Unknown or inactive taxonomy code for SKU "${legacyId}".`);
    } else {
      categories.add(categoryCode);
    }

    const groupKey = JSON.stringify([
      row.shopId,
      row.family ? "family" : "sku",
      row.family ?? legacyId,
    ]);
    if (!groups.has(groupKey)) {
      groups.set(groupKey, {
        local_shop_id: row.shopId,
        shop_name: row.shop,
        shop_id: mappings.shops.get(row.shopId) ?? null,
        family: row.family ?? null,
        category_code: categoryCode ?? null,
        category_id: mappings.categories.get(categoryCode) ?? null,
        skus: [],
      });
    }
    const group = groups.get(groupKey);
    if (group.category_code !== categoryCode) {
      errors.push(
        `Product group ${groupKey} spans incompatible taxonomy codes.`,
      );
    }
    group.skus.push({
      legacy_id: legacyId,
      variant: row.variant ?? null,
      price: row.price,
      stock: row.stock,
      source_name: row.name,
      source_image: row.image,
    });
  }

  const count = {
    skus: legacyIds.size,
    products: groups.size,
    shops: shops.size,
    categoryLabels: categoryLabels.size,
  };
  for (const [field, amount] of Object.entries(expected)) {
    if (count[field] !== amount)
      errors.push(`Expected ${amount} ${field}, found ${count[field]}.`);
  }

  const missingShopIds = [...shops.keys()]
    .filter((id) => !mappings.shops.has(id))
    .sort();
  const missingCategoryCodes = [...categories]
    .filter((id) => !mappings.categories.has(id))
    .sort();
  const warnings = [
    ...missingShopIds.map(
      (id) => `Missing shop UUID for "${id}" (${shops.get(id)}).`,
    ),
    ...missingCategoryCodes.map((id) => `Missing category UUID for "${id}".`),
  ];

  const group29 = [...groups.values()].find((group) =>
    group.skus.some((sku) => sku.legacy_id === "29"),
  );
  const sku29 = group29?.skus.find((sku) => sku.legacy_id === "29");
  if (
    group29?.local_shop_id !== "moc-studio" ||
    group29.family !== "headphones" ||
    sku29?.variant !== "Kem" ||
    sku29.price !== 459_000 ||
    sku29.stock !== 13
  ) {
    errors.push('SKU "29" differs from the Mộc Studio example in v2.1.');
  }

  return {
    counts: count,
    expected,
    errors,
    warnings,
    missingShopIds,
    missingCategoryCodes,
    products: [...groups.values()],
  };
}

function main() {
  const { values } = parseArgs({
    options: {
      catalog: { type: "string" },
      mappings: { type: "string" },
      export: { type: "boolean" },
      "require-mappings": { type: "boolean" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log(
      "Usage: node preflight.mjs [--catalog rows.json] [--mappings ids.json] [--export] [--require-mappings]",
    );
    return;
  }
  const source = readJSON(values.catalog ?? catalogURL);
  if (!Array.isArray(source))
    throw new Error("The catalog must be a JSON array.");
  const errors = [];
  const mappings = loadMapping(values.mappings, errors);
  const report = review(
    source,
    readJSON(categoryURL),
    indexActiveCategories(readJSON(taxonomyURL)),
    mappings,
    errors,
  );
  if (values.export) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(
      `Catalog v2.1 dry run: ${report.counts.skus} SKU IDs, ${report.counts.products} product groups, ${report.counts.shops} shop IDs, ${report.counts.categoryLabels} category labels.`,
    );
    for (const issue of [...report.errors, ...report.warnings])
      console.error(issue);
  }
  if (
    report.errors.length ||
    (values["require-mappings"] && report.warnings.length)
  ) {
    process.exitCode = 1;
  }
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
