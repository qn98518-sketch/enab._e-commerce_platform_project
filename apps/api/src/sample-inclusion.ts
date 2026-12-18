import {
  sampleInclusionConfig,
  type SampleInclusionGroup,
} from "@enab/shared/verification";

// Only IDs already present in this shop's public catalog may be previewed.
export function publicSampleGroups(
  rows: {
    id: string;
    name: string;
    is_sample: boolean;
    preview: unknown;
    product_ids: string[] | null;
  }[],
): SampleInclusionGroup[] {
  return rows.flatMap((row) => {
    if (row.is_sample !== true) return [];
    const parsed = sampleInclusionConfig.safeParse(row.preview);
    if (!parsed.success) return [];
    const available = new Set(row.product_ids ?? []);
    const seen = new Set<string>();
    return parsed.data.groups.flatMap((group) => {
      if (seen.has(group.kind)) return [];
      seen.add(group.kind);
      const productIds = [...new Set(group.productIds)].filter((id) =>
        available.has(id),
      );
      return productIds.length
        ? [{ kind: group.kind, shopId: row.id, shopName: row.name, productIds }]
        : [];
    });
  });
}
