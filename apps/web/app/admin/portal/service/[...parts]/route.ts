import { NextRequest, NextResponse } from "next/server";
const base = "http://127.0.0.1:4310";
async function forward(
  req: NextRequest,
  { params }: { params: Promise<{ parts: string[] }> },
) {
  const path = (await params).parts.join("/");
  if (
    process.env.NODE_ENV !== "development" ||
    req.headers.get("host") !== "127.0.0.1:4310" ||
    !/^(login|logout|workspace|rows\/[a-z0-9-]+)$/.test(path)
  )
    return new Response(null, { status: 404 });
  const post = req.method === "POST";
  if (
    post &&
    (req.headers.get("origin") !== base ||
      req.headers.get("content-type") !== "application/json")
  )
    return new Response(null, { status: 403 });
  const body = post ? await req.text() : undefined;
  if (body && body.length > 32768) return new Response(null, { status: 413 });
  const result = await fetch("http://127.0.0.1:4313/" + path, {
    method: req.method,
    body,
    redirect: "error",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + (req.cookies.get("enab_ops")?.value || ""),
    },
  });
  const data = await result.json();
  const token = data.token;
  delete data.token;
  const response = NextResponse.json(data, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
  if (token || path === "logout")
    response.cookies.set("enab_ops", token || "", {
      httpOnly: true,
      sameSite: "strict",
      path: "/admin/portal",
      maxAge: token ? 3600 : 0,
    });
  return response;
}
export { forward as GET, forward as POST };
