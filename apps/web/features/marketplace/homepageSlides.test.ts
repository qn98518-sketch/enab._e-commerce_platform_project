import { test } from "node:test";
import assert from "node:assert/strict";
import { homepageSlides } from "./homepageSlides";

test("empty product filters still give the homepage three working slides", () => {
  const slides = homepageSlides({
    hasMade: false,
    hasPlates: false,
    hasStory: () => true,
  });
  assert.deepEqual(
    slides.map((slide) => slide[4]),
    ["/stores", "/stories/detail?id=weave", "/stories/detail?id=ceramic"],
  );
  assert.equal(new Set(slides.map((slide) => slide[5])).size, 3);
});

test("available product filters take priority and unpublished stories stay hidden", () => {
  const slides = homepageSlides({
    hasMade: true,
    hasPlates: true,
    hasStory: () => false,
  });
  assert.deepEqual(
    slides.map((slide) => slide[4]),
    ["/products?made=1", "/products?q=đĩa"],
  );
  assert.equal(
    homepageSlides({ hasMade: false, hasPlates: false, hasStory: () => false })
      .length,
    1,
  );
});
