import test from "node:test";
import assert from "node:assert/strict";
import { capacityLeft, sellerTabs, selectedPanel } from "./operationsModel";
test("seller panel routing preserves queue links, rejects invalid tabs and bounds remaining capacity", () => {
  assert.equal(
    selectedPanel("finance", new URLSearchParams("filter=disputed")),
    "reconcile",
  );
  assert.equal(
    selectedPanel("orders", new URLSearchParams("panel=constructor")),
    "list",
  );
  for (const section of Object.keys(sellerTabs) as (keyof typeof sellerTabs)[])
    for (const panel of Object.keys(sellerTabs[section]))
      assert.equal(
        selectedPanel(section, new URLSearchParams({ panel })),
        panel,
      );
  assert.equal(
    capacityLeft({ capacity: 30, capacity_period_days: 30, committed: "32" }),
    0,
  );
  assert.equal(
    capacityLeft({ capacity: 30, capacity_period_days: 30, committed: "20" }),
    10,
  );
  assert.equal(capacityLeft({ capacity: null }), null);
});
