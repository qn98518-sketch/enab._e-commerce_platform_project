import {
  validClaim,
  type PublicClaim,
  type SampleInclusionGroup,
} from "@enab/shared/verification";
import type { Product } from "@/features/catalog/model";

export const INCLUSIVE_PAGE_SIZE = 12;

export type InclusiveLabelKind = "owned" | "benefit";

export type PublicVerificationShop = {
  id: string;
  name: string;
  description: string | null;
  logo?: string;
};

export type InclusiveVerificationSource = {
  claims: PublicClaim[];
  shops: PublicVerificationShop[];
  sampleGroups?: SampleInclusionGroup[];
};

export type OwnedShopGroup = {
  shopId: string;
  shopName: string;
  description: string | null;
  logo?: string;
  claim?: PublicClaim;
  isSample: boolean;
  products: Product[];
};

export type BenefitProductEntry = {
  product: Product;
  shopId: string;
  shopName: string;
  isSample: boolean;
};

export type OwnedDirectoryModel = {
  verifiedGroups: OwnedShopGroup[];
  sampleGroups: OwnedShopGroup[];
  verifiedProducts: BenefitProductEntry[];
  sampleProducts: BenefitProductEntry[];
  verifiedShopCount: number;
  verifiedProductCount: number;
  sampleShopCount: number;
  sampleProductCount: number;
  hasSampleData: boolean;
  isEmpty: boolean;
};

export type BenefitDirectoryModel = {
  verifiedProducts: BenefitProductEntry[];
  sampleProducts: BenefitProductEntry[];
  verifiedProductCount: number;
  sampleProductCount: number;
  hasSampleData: boolean;
  isEmpty: boolean;
};

export type PaginatedSlice<T> = {
  items: T[];
  page: number;
  pages: number;
  total: number;
  start: number;
  end: number;
};

export function paginateSection<T>(
  all: T[],
  params: URLSearchParams,
  paramName: string,
  pageSize = INCLUSIVE_PAGE_SIZE,
): PaginatedSlice<T> {
  const total = all.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const raw = params.get(paramName) ?? "";
  const requested = /^\d+$/.test(raw) ? Number(raw) : 1;
  const page = Math.max(1, Math.min(requested, pages));
  const startIndex = (page - 1) * pageSize;
  const items = all.slice(startIndex, startIndex + pageSize);
  return {
    items,
    page,
    pages,
    total,
    start: total === 0 ? 0 : startIndex + 1,
    end: startIndex + items.length,
  };
}

export function sectionPageHref(
  path: string,
  params: URLSearchParams,
  paramName: string,
  page: number,
): string {
  const query = new URLSearchParams(params);
  if (page <= 1) query.delete(paramName);
  else query.set(paramName, String(page));
  return query.size ? `${path}?${query}` : path;
}

export function isSellableProduct(product: Product, now = Date.now()): boolean {
  if (product.shopStatus === "suspended") return false;
  if (product.discontinued) return false;
  if (product.publicationStatus && product.publicationStatus !== "published") {
    return false;
  }
  if (product.publishedAt && Date.parse(product.publishedAt) > now) {
    return false;
  }
  return true;
}

function validShopClaims(
  data: InclusiveVerificationSource | undefined,
  kind: InclusiveLabelKind,
  now: number,
): PublicClaim[] {
  return (data?.claims ?? []).filter(
    (c) => c.skuId === null && c.kind === kind && validClaim(c, now),
  );
}

function eligibleVerifiedShops(
  data: InclusiveVerificationSource | undefined,
  products: Product[],
  claims: PublicClaim[],
): PublicVerificationShop[] {
  const suspendedShops = new Set(
    products
      .filter((p) => p.shopId && p.shopStatus === "suspended")
      .map((p) => p.shopId!),
  );
  const claimedShopIds = new Set(claims.map((c) => c.shopId));
  return (data?.shops ?? []).filter(
    (shop) => claimedShopIds.has(shop.id) && !suspendedShops.has(shop.id),
  );
}

function flattenGroupProducts(groups: OwnedShopGroup[]): BenefitProductEntry[] {
  const result: BenefitProductEntry[] = [];
  const seenIds = new Set<string>();
  for (const group of groups) {
    for (const product of group.products) {
      if (seenIds.has(product.id)) continue;
      seenIds.add(product.id);
      result.push({
        product,
        shopId: group.shopId,
        shopName: group.shopName,
        isSample: group.isSample,
      });
    }
  }
  return result;
}

export function buildOwnedDirectoryModel(
  data: InclusiveVerificationSource | undefined,
  products: Product[],
  now = Date.now(),
): OwnedDirectoryModel {
  const sellable = products.filter((p) => isSellableProduct(p, now));
  const claims = validShopClaims(data, "owned", now);
  const shops = eligibleVerifiedShops(data, products, claims);

  const verifiedGroups: OwnedShopGroup[] = shops.map((shop) => {
    const shopProducts = sellable.filter((p) => p.shopId === shop.id);
    const claim = claims.find((c) => c.shopId === shop.id);
    const description =
      shop.description?.trim() ||
      shopProducts.find((p) => p.shopBio?.trim())?.shopBio?.trim() ||
      null;
    const logo =
      shop.logo || shopProducts.find((p) => p.shopLogo)?.shopLogo || undefined;
    return {
      shopId: shop.id,
      shopName: shop.name,
      description,
      logo,
      claim,
      isSample: false,
      products: shopProducts,
    };
  });

  const verifiedShopIds = new Set(verifiedGroups.map((g) => g.shopId));

  // Avoid duplicating a shop that already appears in verifiedGroups.
  const sampleGroups: OwnedShopGroup[] = (data?.sampleGroups ?? [])
    .filter((group) => group.kind === "owned" && !verifiedShopIds.has(group.shopId))
    .map((group) => {
      const idSet = new Set(group.productIds);
      const groupProducts = sellable.filter(
        (p) => p.shopId === group.shopId && idSet.has(p.id),
      );
      const description =
        groupProducts.find((p) => p.shopBio?.trim())?.shopBio?.trim() || null;
      const logo =
        groupProducts.find((p) => p.shopLogo)?.shopLogo || undefined;
      return {
        shopId: group.shopId,
        shopName: group.shopName,
        description,
        logo,
        isSample: true,
        products: groupProducts,
      };
    })
    .filter((group) => group.products.length > 0);

  const verifiedProducts = flattenGroupProducts(verifiedGroups);
  const sampleProducts = flattenGroupProducts(sampleGroups);

  return {
    verifiedGroups,
    sampleGroups,
    verifiedProducts,
    sampleProducts,
    verifiedShopCount: verifiedGroups.length,
    verifiedProductCount: verifiedProducts.length,
    sampleShopCount: sampleGroups.length,
    sampleProductCount: sampleProducts.length,
    hasSampleData: sampleGroups.length > 0,
    isEmpty: verifiedGroups.length === 0 && sampleGroups.length === 0,
  };
}

export function buildBenefitDirectoryModel(
  data: InclusiveVerificationSource | undefined,
  products: Product[],
  now = Date.now(),
): BenefitDirectoryModel {
  const sellable = products.filter((p) => isSellableProduct(p, now));
  const claims = validShopClaims(data, "benefit", now);
  const shops = eligibleVerifiedShops(data, products, claims);

  const verifiedProducts: BenefitProductEntry[] = [];
  const seenVerifiedIds = new Set<string>();
  for (const shop of shops) {
    for (const product of sellable) {
      if (product.shopId !== shop.id || seenVerifiedIds.has(product.id)) {
        continue;
      }
      seenVerifiedIds.add(product.id);
      verifiedProducts.push({
        product,
        shopId: shop.id,
        shopName: shop.name,
        isSample: false,
      });
    }
  }

  const sampleProducts: BenefitProductEntry[] = [];
  const seenSampleIds = new Set<string>();
  for (const group of data?.sampleGroups ?? []) {
    if (group.kind !== "benefit") continue;
    const idSet = new Set(group.productIds);
    for (const product of sellable) {
      if (
        product.shopId !== group.shopId ||
        !idSet.has(product.id) ||
        seenVerifiedIds.has(product.id) ||
        seenSampleIds.has(product.id)
      ) {
        continue;
      }
      seenSampleIds.add(product.id);
      sampleProducts.push({
        product,
        shopId: group.shopId,
        shopName: group.shopName,
        isSample: true,
      });
    }
  }

  return {
    verifiedProducts,
    sampleProducts,
    verifiedProductCount: verifiedProducts.length,
    sampleProductCount: sampleProducts.length,
    hasSampleData: sampleProducts.length > 0,
    isEmpty: verifiedProducts.length === 0 && sampleProducts.length === 0,
  };
}
