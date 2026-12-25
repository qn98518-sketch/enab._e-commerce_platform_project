export type Screen = {
  id: string;
  group: string;
  title: string;
  desc: string;
  total: number;
  pending: number;
  labels: string[];
  related: string[];
  warning: string;
  create: boolean;
  createFields?: string[];
  actions: { key: string; label: string; from: string[]; next: string }[];
};
export type Workspace = {
  role: string;
  screens: Screen[];
  groups: { id: string; label: string; icon: string }[];
};
export async function request(path: string, body?: unknown) {
  const response = await fetch("/admin/portal/service/" + path, {
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (response.status === 401 && path !== "login")
    window.dispatchEvent(new Event("admin-expired"));
  if (!response.ok) throw Error(String(response.status));
  return response.json();
}
