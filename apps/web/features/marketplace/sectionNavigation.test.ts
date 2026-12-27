import test from "node:test";
import assert from "node:assert/strict";
import { sectionMenu, sectionSearch } from "./sectionNavigation";

test("Academy has five distinct destinations and retains the active section on nested pages", () => {
  const menu = sectionMenu("/academy", new URLSearchParams())!;
  assert.deepEqual(
    menu.links.map(([_, url]) => url),
    ["courses", "my", "events", "schedule", "support"].map(
      (view) => "/academy?view=" + view,
    ),
  );
  for (const [, url] of menu.links) {
    const p = new URL(url, "https://example.org").searchParams;
    assert.equal(sectionMenu("/academy", p)?.active, url);
  }
  for (const [view, active] of Object.entries({
    home: "courses",
    course: "courses",
    lesson: "my",
    learn: "my",
    progress: "my",
    sessions: "events",
  })) {
    assert.equal(
      sectionMenu("/academy", new URLSearchParams({ view }))?.active,
      "/academy?view=" + active,
    );
  }
});
test("search always targets the current service and drops stale course IDs and pagination", () => {
  const p = new URLSearchParams(
    "view=courses&level=beginner&category=UX&page=2",
  );
  const out = new URL(
    sectionSearch("/academy", " Thiết kế & bán hàng ", p)!,
    "https://example.org",
  );
  assert.equal(out.pathname, "/academy");
  assert.deepEqual(Object.fromEntries(out.searchParams), {
    view: "courses",
    q: "Thiết kế & bán hàng",
    level: "beginner",
    category: "UX",
  });
  assert.equal(
    sectionSearch("/academy", "", new URLSearchParams("view=learn&course=abc")),
    "/academy?view=courses",
  );
  assert.equal(
    sectionSearch("/community", "mentor", p),
    "/community?view=search&q=mentor",
  );
  assert.equal(
    sectionMenu("/community", new URLSearchParams("story=weave"))?.active,
    "/community?view=stories",
  );
  for (const path of ["/", "/business"]) {
    assert.equal(sectionMenu(path, p), null);
    assert.equal(sectionSearch(path, "term", p), null);
  }
});
