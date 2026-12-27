import assert from "node:assert/strict";
import test from "node:test";
import { parseHashRoute } from "../public/js/router.js";

test("routes the landing menu and its play and manage pages", () => {
  assert.equal(parseHashRoute("#/").name, "home");
  assert.equal(parseHashRoute("#/play").name, "play-list");
  assert.equal(parseHashRoute("#/manage").name, "manage-list");
});

test("keeps story edit and play routes available from their separate lists", () => {
  assert.deepEqual(parseHashRoute("#/stories/17/edit"), {
    name: "story-editor",
    params: { id: 17 },
  });
  assert.deepEqual(parseHashRoute("#/stories/17/play"), {
    name: "story-player",
    params: { id: 17 },
  });
});
