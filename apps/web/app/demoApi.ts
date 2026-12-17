import { readDemoSession } from "./demoSession";

const base = process.env.NEXT_PUBLIC_DEMO_API_BASE || "http://127.0.0.1:4000/api";

export async function demoRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (process.env.NODE_ENV !== "development") throw new Error("The test API is only available in development");
  const role = readDemoSession();
  const response = await fetch(base + path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(role ? { "x-demo-role": role } : {}), ...init.headers },
    cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.message === "string" ? body.message : `API ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export class SavedDraftError extends Error {
  constructor(readonly draftId:string){super("Bản nháp đã được lưu. Kiểm tra các trường trước khi gửi lại.")}
}
export async function submitDemoProduct(product: import("./model").Product) {
  const digest = product.image.startsWith("data:") ? await crypto.subtle.digest("SHA-256", new TextEncoder().encode(product.image)) : null;
  const imageId = digest ? `${product.id}-${Array.from(new Uint8Array(digest).slice(0, 8), (byte) => byte.toString(16).padStart(2, "0")).join("")}` : "";
  const image = product.image.startsWith("data:")
    ? (await demoRequest<{ image: string }>("/product-images", { method: "POST", body: JSON.stringify({ id: imageId, image: product.image }) })).image
    : product.image;
  const data = {
    id: product.id, name: product.name, category: product.category, description: product.description,
    image, alt: product.alt || "", sku: `SKU-${product.id}`,
    price: product.price, stock: product.stock, madeToOrderCapacity: 0,
  };
  let draft;
  try {
    draft = await demoRequest<{id:string;revision:number}>("/drafts",{method:"POST",body:JSON.stringify(data)});
  } catch(error) {
    if(error instanceof Error && error.message.includes("Draft identifier already used"))throw new SavedDraftError(product.id);
    throw error;
  }
  try {
    return await demoRequest("/drafts/"+draft.id+"/submit",{method:"POST",body:JSON.stringify({revision:draft.revision})});
  } catch {
    throw new SavedDraftError(draft.id);
  }
}

export async function downloadDemoAttachment(path: string, filename: string) {
  const url = URL.createObjectURL(await readDemoBlob(path));
  const link = document.createElement("a");
  link.href = url; link.download = filename; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readDemoBlob(path: string) {
  const role = readDemoSession();
  if (process.env.NODE_ENV !== "development" || !role) throw new Error("Test session required");
  const response = await fetch(base + path, { headers: { "x-demo-role": role }, cache: "no-store" });
  if (!response.ok) throw new Error("Attachment unavailable");
  return response.blob();
}
