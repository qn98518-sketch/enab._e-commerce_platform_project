import { Logger } from "@nestjs/common";

const routes = {
  PAYMENT_TIMEOUT: "finance",
  DRAFT_WRITE_FAILED: "seller-support",
  NEGATIVE_STOCK: "inventory",
} as const;

const logger = new Logger("Phase1Operations");
export function alert(code: keyof typeof routes, requestId: string) {
  logger.error({
    code,
    requestId,
    recipient: routes[code],
    runbook: "OPERATIONS.md#" + code.toLowerCase(),
  });
}

export function reportFailure(
  route: string,
  status: number,
  requestId: string,
  error: unknown,
) {
  if (status < 500) return;
  if (route.includes("/seller/drafts")) alert("DRAFT_WRITE_FAILED", requestId);
  const cause = error instanceof Error ? (error.cause ?? error) : error;
  if (
    cause &&
    typeof cause === "object" &&
    "constraint" in cause &&
    cause.constraint === "skus_stock_check"
  )
    alert("NEGATIVE_STOCK", requestId);
}
