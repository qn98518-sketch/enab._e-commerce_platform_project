import Marketplace from "@/features/marketplace/Marketplace";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams))
    if (typeof value === "string") query.set(key, value);
  return (
    <Marketplace
      initialRoute={
        "/" +
        ((await params).path ?? []).map(encodeURIComponent).join("/") +
        (query.size ? "?" + query : "")
      }
    />
  );
}
