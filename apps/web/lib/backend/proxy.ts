const uuid =
  "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
const routes: [string, RegExp, boolean][] = [
  ["GET", /^academy\/public\/(catalog|workshops)$/, true],
  ["GET", new RegExp(`^academy/public/courses/${uuid}$`), true],
  ["GET", /^academy\/(mine|schedule|support)$/, false],
  ["GET", new RegExp(`^academy/learn/${uuid}$`), false],
  ["POST", /^academy\/support$/, false],
  ["POST", new RegExp(`^academy/registrations/${uuid}/cancel$`), false],
  [
    "PATCH",
    new RegExp(`^academy/enrollments/${uuid}/units/${uuid}/state$`),
    false,
  ],
  [
    "POST",
    new RegExp(`^academy/enrollments/${uuid}/units/${uuid}/quiz$`),
    false,
  ],
  ["GET", /^cms\/public$/, true],
  ["GET", /^cms\/(entries|subjects|consents)$/, false],
  ["GET", new RegExp(`^cms/entries/${uuid}(/history)?$`), false],
  ["POST", /^cms\/entries$/, false],
  ["PATCH", new RegExp(`^cms/entries/${uuid}$`), false],
  [
    "POST",
    new RegExp(
      `^cms/(entries/${uuid}/(decision|consents)|consents/${uuid}/withdraw)$`,
    ),
    false,
  ],
  ["POST", /^admin\/catalog\/categories$/, false],
  ["PATCH", new RegExp(`^admin/catalog/categories/${uuid}$`), false],
  [
    "POST",
    new RegExp(
      `^admin/catalog/((products|skus|reviews|categories)/${uuid}/state|skus/${uuid}/stock)$`,
    ),
    false,
  ],
  ["POST", new RegExp(`^b2b/orders/${uuid}/cancel$`), false],
  [
    "POST",
    new RegExp(
      `^academy/(registrations/${uuid}/transition|certificates/${uuid}/revoke|feedback/${uuid}/transition)$`,
    ),
    false,
  ],
  ["GET", /^community\/public\/board$/,true],
  ["GET", /^community\/(feed|board|mine|queue)$/,false],
  ["POST",new RegExp(`^community/posts/${uuid}/react$`),false],
  ["POST", /^community\/(records|tags|sanctions|lives)$/, false],
  [
    "POST",
    new RegExp(
      `^community/(records/${uuid}/moderate|groups/${uuid}/membership|tags/${uuid}/decision|sanctions/${uuid}/revoke|lives/${uuid}/(decision|start))$`,
    ),
    false,
  ],
  ["GET", /^b2b\/mine$/, false],
  ["POST", /^b2b\/(policies|assessments|grants|offers|rfqs|quotes)$/, false],
  ["PATCH", new RegExp(`^b2b/policies/${uuid}$`), false],
  [
    "POST",
    new RegExp(
      `^b2b/((policies|grants|offers)/${uuid}/transition|assessments/${uuid}/gates|quotes/${uuid}/respond)$`,
    ),
    false,
  ],
  ["GET", /^academy\/catalog$/, false],
  ["GET", new RegExp(`^academy/courses/${uuid}$`), false],
  ["GET", /^academy\/manage\/(instructors|courses|units|workshops)$/, false],
  ["POST", /^academy\/manage\/(instructors|courses|units|workshops)$/, false],
  [
    "PATCH",
    new RegExp(
      `^academy/manage/(instructors|courses|units|workshops)/${uuid}$`,
    ),
    false,
  ],
  [
    "POST",
    new RegExp(
      `^academy/(courses/${uuid}/enroll|workshops/${uuid}/register|resources/${uuid}/transition|submissions/${uuid}/grade|enrollments/${uuid}/(feedback|certificate|units/${uuid}/(complete|submit)))$`,
    ),
    false,
  ],
  ["GET", /^admin\/(access|summary|people|requests|practice)$/, false],
  ["GET", /^admin\/tables\/[a-z][a-z0-9-]{0,63}$/, false],
  ["POST", new RegExp(`^admin/accounts/${uuid}/status$`), false],
  ["GET", /^admin\/options\/(physical|b2b-invitations|ai-photo)$/,false],
  ["POST", /^admin\/(workflows|practice)$/, false],
  ["POST", /^admin\/role-grants$/, false],
  ["POST", new RegExp(`^admin/role-grants/${uuid}/revoke$`), false],
  [
    "GET",
    new RegExp(
      `^seller-tools/(orders/${uuid}/logistics|shipments/review|shipments/proofs/${uuid}/file)$`,
    ),
    false,
  ],
  [
    "POST",
    new RegExp(
      `^seller-tools/(orders/${uuid}/(parcels|parcel-proofs)|shipments/proofs/${uuid}/decision)$`,
    ),
    false,
  ],
  ["GET", /^seller-tools\/(finance|finance-shops|finance\/options)$/, false],
  [
    "GET",
    new RegExp(
      `^seller-tools/finance/(settlements/${uuid}|proofs/${uuid}/file)$`,
    ),
    false,
  ],
  ["POST", /^seller-tools\/finance\/(settlements|payouts|proofs)$/, false],
  ["POST", new RegExp(`^seller-tools/finance/proofs/${uuid}/decision$`), false],
  ["PATCH", /^seller-tools\/preferences$/, false],
  [
    "GET",
    /^seller-tools\/(delegations|expenses|operations|header|dashboard|analytics|promotions|reviews|templates|preferences|skus)$/,
    false,
  ],
  [
    "POST",
    /^seller-tools\/(delegations|expenses|operations|promotions|templates)$/,
    false,
  ],
  [
    "GET",
    new RegExp(`^seller-tools/delegations/${uuid}(/(draft|events))?$`),
    false,
  ],
  [
    "POST",
    new RegExp(
      `^seller-tools/(delegations/${uuid}/(accept|revoke|image)|drafts/${uuid}/owner-review|promotions/${uuid}/status|reviews/${uuid}/reply)$`,
    ),
    false,
  ],
  [
    "PATCH",
    new RegExp(
      `^seller-tools/(delegations/${uuid}/draft|(expenses|promotions)/${uuid})$`,
    ),
    false,
  ],
  ["GET", /^workspace\/(policies|categories|help\/articles)$/, true],
  ["GET", new RegExp(`^workspace/(media/${uuid}|shops/${uuid}/public)$`), true],
  [
    "GET",
    /^workspace\/(capabilities|bootstrap|seller-applications|drafts|submissions|seller\/products|shops\/(profile|status|operations|closure)|payout-settings|preferences\/(history|favorites|follows|vouchers)|tickets|support-orders|policies\/(drafts|acceptances)|help\/admin)$/,
    false,
  ],
  [
    "GET",
    new RegExp(
      `^workspace/(seller-applications/${uuid}/(events|evidence)|seller-applications/${uuid}/evidence/${uuid}|drafts/${uuid}/origin-evidence|submissions/${uuid}/origin-evidence|product-images/${uuid}/(draft|review)|(files|origin-evidence)/${uuid}|tickets/${uuid}/(messages|events|attachments)|tickets/${uuid}/attachments/${uuid})$`,
    ),
    false,
  ],
  [
    "POST",
    /^workspace\/(seller-applications|drafts|product-images|payout-settings|tickets|policies\/(drafts|acceptances)|help\/admin|shops\/(profile\/(submit|decision)|status|operations|closure))$/,
    false,
  ],
  [
    "POST",
    new RegExp(
      `^workspace/(seller-applications/${uuid}/(submit|appeal|decision|priority|evidence)|drafts/${uuid}/(submit|origin-evidence)|submissions/${uuid}/decision|preferences/(history|favorites|follows|vouchers)/${uuid}|tickets/${uuid}/messages|policies/${uuid}/approve|help/admin/${uuid}/publish)$`,
    ),
    false,
  ],
  [
    "PATCH",
    new RegExp(
      `^workspace/(seller-applications/${uuid}|drafts/${uuid}(/step)?|products/${uuid}/(availability|stock)|shops/profile|tickets/${uuid})$`,
    ),
    false,
  ],
  [
    "DELETE",
    new RegExp(
      `^workspace/preferences/(history(/${uuid})?|(favorites|follows)/${uuid})$`,
    ),
    false,
  ],

  ["GET", /^commerce\/buyer\/(orders|cases|reviews|manage)$/, false],
  [
    "GET",
    new RegExp(`^commerce/buyer/(orders|cases|evidence)/${uuid}$`),
    false,
  ],
  ["POST", /^commerce\/buyer\/cases$/, false],
  ["POST", new RegExp(`^commerce/buyer/cases/${uuid}/action$`), false],
  ["POST", new RegExp(`^commerce/buyer/(reviews|manage)/${uuid}$`), false],
  ["GET", /^commerce\/shared$/, false],
  ["POST", /^commerce\/shared$/, false],
  ["GET", new RegExp(`^commerce/shared/${uuid}$`), false],
  [
    "POST",
    new RegExp(
      `^commerce/shared/${uuid}/(notify|accept|handoff|approve|resume|revoke|items)$`,
    ),
    false,
  ],
  ["PATCH", new RegExp(`^commerce/shared/${uuid}/items/${uuid}$`), false],
  ["DELETE", new RegExp(`^commerce/shared/${uuid}/items/${uuid}$`), false],
  ["GET", /^fulfilment\/(orders|review)$/, false],
  ["GET", new RegExp(`^fulfilment/orders/${uuid}$`), false],
  [
    "POST",
    new RegExp(`^fulfilment/orders/${uuid}/(transition|proofs)$`),
    false,
  ],
  ["POST", new RegExp(`^fulfilment/proofs/${uuid}/decision$`), false],
  ["GET", new RegExp(`^fulfilment/proofs/${uuid}/file$`), false],
  ["GET", /^commerce\/(cart|orders)$/, false],
  ["POST", /^commerce\/(cart\/(items|price)|quotes|checkouts)$/, false],
  ["PATCH", new RegExp(`^commerce/cart/items/${uuid}$`), false],
  ["DELETE", new RegExp(`^commerce/cart/items/${uuid}$`), false],
  ["GET", new RegExp(`^commerce/checkouts/${uuid}$`), false],
  ["POST", new RegExp(`^commerce/orders/${uuid}/cancel$`), false],
  ["GET", /^health$/, true],
  ["GET", /^products$/, true],
  ["GET", /^offers$/, true],
  ["GET", /^product-reviews$/, true],
  ["GET", /^verification\/public$/, true],
  ["GET", /^auth\/me$/, false],
  ["GET", /^account$/, false],
  ["POST", /^account\/avatar$/, false],
  ["DELETE", /^account\/avatar$/, false],
  ["GET", /^inbox\/(conversations|notifications|notifications\/unread)$/, false],
  ["POST", /^inbox\/conversations$/, false],
  ["GET", new RegExp(`^inbox/conversations/${uuid}/messages$`), false],
  ["POST", new RegExp(`^inbox/conversations/${uuid}/messages$`), false],
  ["PATCH", new RegExp(`^inbox/conversations/${uuid}/read$`), false],
  ["PATCH", /^inbox\/notifications\/read$/, false],
  ["PATCH", new RegExp(`^inbox/notifications/${uuid}/read$`), false],
  ["PATCH", /^account\/(profile|payment|preferences|notifications)$/, false],
  ["POST", /^account\/(email|password|addresses|consent)$/, false],
  ["PATCH", new RegExp(`^account/(addresses|payment)/${uuid}$`), false],
  ["DELETE", new RegExp(`^account/(addresses|payment)/${uuid}$`), false],
  ["GET", new RegExp(`^verification/(evidence|seller)/${uuid}$`), false],
  ["POST", /^verification\/(evidence|claims|reports)$/, false],
  ["GET", /^verification\/(reports|review)$/, false],
  [
    "PATCH",
    new RegExp(`^verification/claims/${uuid}/(withdraw|review)$`),
    false,
  ],
  ["POST", new RegExp(`^verification/claims/${uuid}/consent$`), false],
  ["PATCH", new RegExp(`^verification/reports/${uuid}/review$`), false],
  [
    "PATCH",
    new RegExp(`^verification/tasks/(claim|report)/${uuid}/assignment$`),
    false,
  ],
];
const limit = 3 * 1024 * 1024;
const responseHeaders = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
const failure = (status: number, message: string) =>
  Response.json({ message }, { status, headers: responseHeaders });

export async function proxyBackend(
  request: Request,
  path: string[],
  config: {
    upstream?: string;
    deployed: boolean;
    internalBinding?: boolean;
    oidc: () => Promise<string | undefined>;
    fetch?: typeof fetch;
  },
) {
  const route = path.join("/");
  if (path.some((p) => !/^[a-zA-Z0-9-]+$/.test(p)))
    return failure(404, "Không tìm thấy chức năng.");
  const match = routes.find(
    ([method, pattern]) => method === request.method && pattern.test(route),
  );
  if (!match) return failure(404, "Không tìm thấy chức năng.");
  const authorization = request.headers.get("authorization");
  if (!match[2] && !/^Bearer [^\s]+$/.test(authorization ?? ""))
    return failure(401, "Vui lòng đăng nhập.");
  const origin = request.headers.get("origin");
  if (
    !["GET", "HEAD"].includes(request.method) &&
    ((origin && origin !== new URL(request.url).origin) ||
      request.headers.get("sec-fetch-site") === "cross-site")
  )
    return failure(403, "Nguồn yêu cầu không hợp lệ.");
  let upstream: URL;
  try {
    upstream = new URL(config.upstream ?? "");
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(
      upstream.hostname,
    );
    const allowedBinding =
      Boolean(config.internalBinding) &&
      (upstream.protocol === "https:" || upstream.protocol === "http:");
    if (
      upstream.username ||
      upstream.password ||
      (!allowedBinding && upstream.pathname !== "/") ||
      upstream.search ||
      upstream.hash ||
      (!allowedBinding &&
        upstream.protocol !== "https:" &&
        !(loopback && !config.deployed && upstream.protocol === "http:"))
    )
      throw Error();
  } catch {
    return failure(503, "Dịch vụ chưa được cấu hình.");
  }
  const contentType = request.headers.get("content-type");
  const normalizedType = contentType?.split(";")[0].trim();
  const isWrite = !["GET", "HEAD"].includes(request.method);
  if (isWrite && normalizedType && normalizedType !== "application/json")
    return failure(415, "Chỉ chấp nhận dữ liệu JSON.");
  if (Number(request.headers.get("content-length")) > limit)
    return failure(413, "Dữ liệu gửi quá lớn.");
  try {
    let body: Uint8Array | undefined;
    if (isWrite && request.body) {
      const reader = request.body.getReader();
      const chunks: Uint8Array[] = [];
      let length = 0;
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        length += chunk.value.byteLength;
        if (length > limit) {
          await reader.cancel();
          return failure(413, "Dữ liệu gửi quá lớn.");
        }
        chunks.push(chunk.value);
      }
      if (length > 0) {
        if (normalizedType !== "application/json")
          return failure(415, "Chỉ chấp nhận dữ liệu JSON.");
        body = new Uint8Array(length);
        let offset = 0;
        for (const chunk of chunks) {
          body.set(chunk, offset);
          offset += chunk.byteLength;
        }
      }
    }
    const headers = new Headers();
    if (authorization) headers.set("Authorization", authorization);
    if (contentType) headers.set("Content-Type", contentType);
    if (config.deployed && !config.internalBinding) {
      const token = await config.oidc();
      if (!token) return failure(503, "Dịch vụ tạm thời chưa sẵn sàng.");
      headers.set("x-vercel-trusted-oidc-idp-token", token);
    }
    // The destination is server configuration; no browser header, path or query can change its origin.
    const baseUrl = upstream.pathname.endsWith("/")
      ? upstream
      : new URL(upstream.pathname + "/", upstream);
    const target = new URL(route, baseUrl);
    target.search = new URL(request.url).search;
    const result = await (config.fetch ?? fetch)(target, {
      method: request.method,
      headers,
      body: body as BodyInit | undefined,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(25000),
    });
    const type = result.headers.get("content-type") ?? "";
    const isEvidenceDownload =
      request.method === "GET" &&
      (new RegExp(`^commerce/buyer/evidence/${uuid}$`).test(route) ||
        new RegExp(`^verification/evidence/${uuid}$`).test(route) ||
        new RegExp(`^fulfilment/proofs/${uuid}/file$`).test(route) ||
        new RegExp(`^seller-tools/finance/proofs/${uuid}/file$`).test(route) ||
        new RegExp(`^seller-tools/shipments/proofs/${uuid}/file$`).test(
          route,
        ) ||
        new RegExp(
          `^workspace/(seller-applications/${uuid}/evidence/${uuid}|product-images/${uuid}/(draft|review)|(files|origin-evidence)/${uuid}|tickets/${uuid}/attachments/${uuid})$`,
        ).test(route));
    const publicWorkspaceImage =
      request.method === "GET" &&
      new RegExp(`^workspace/media/${uuid}$`).test(route) &&
      result.status === 200 &&
      /^image\/webp(;|$)/i.test(type);
    const isJson = /^application\/json(;|$)/i.test(type);
    const isEvidenceMime =
      /^(application\/pdf|image\/(jpeg|png|webp))(;|$)/i.test(type);
    const disposition = result.headers.get("content-disposition") ?? "";
    const validDisposition = /^attachment(\s*;|$)/i.test(disposition);
    const allowedEvidence =
      isEvidenceDownload &&
      result.status === 200 &&
      isEvidenceMime &&
      validDisposition;
    if (
      (result.status >= 300 && result.status < 400) ||
      (result.status !== 204 &&
        !isJson &&
        !allowedEvidence &&
        !publicWorkspaceImage)
    ) {
      await result.body?.cancel();
      return failure(503, "Không thể kết nối dịch vụ. Vui lòng thử lại.");
    }
    const outgoing = new Headers(responseHeaders);
    const contentTypeOut = result.headers.get("Content-Type");
    if (contentTypeOut) outgoing.set("Content-Type", contentTypeOut);
    if (allowedEvidence && disposition)
      outgoing.set("Content-Disposition", disposition);
    return new Response(result.body, {
      status: result.status,
      headers: outgoing,
    });
  } catch {
    return failure(503, "Không thể kết nối dịch vụ. Vui lòng thử lại.");
  }
}
