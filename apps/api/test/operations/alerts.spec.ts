import { Logger } from "@nestjs/common";
import { alert, reportFailure } from "../../src/operations/alerts";

it("routes correlated faults without leaking database messages", () => {
  const log = jest
    .spyOn(Logger.prototype, "error")
    .mockImplementation(() => {});
  try {
    alert("PAYMENT_TIMEOUT", "a");
    reportFailure("/api/seller/drafts/:id", 503, "b", Error("private"));
    reportFailure(
      "/api/buyer/orders",
      500,
      "c",
      new Error("private", { cause: { constraint: "skus_stock_check" } }),
    );
    reportFailure("/api/seller/drafts", 409, "d", null);
    expect(log.mock.calls.map(([event]) => event)).toEqual([
      expect.objectContaining({ requestId: "a", recipient: "finance" }),
      expect.objectContaining({ requestId: "b", recipient: "seller-support" }),
      expect.objectContaining({ requestId: "c", recipient: "inventory" }),
    ]);
    expect(JSON.stringify(log.mock.calls)).not.toContain("private");
  } finally {
    log.mockRestore();
  }
});
