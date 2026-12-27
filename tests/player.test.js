import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "../public/js/api.js";
import {
  getMoveErrorMessage,
  renderPlayerScene,
} from "../public/js/views/player.js";

test("explains when a playthrough disappeared before the player could move", () => {
  assert.equal(
    getMoveErrorMessage(new ApiError("Playthrough not found", 404)),
    "This playthrough is no longer available. The story may have been deleted. Return to the story list and start again.",
  );
  assert.equal(
    getMoveErrorMessage(new ApiError("Choice is not available.", 409)),
    "Choice is not available.",
  );
});

test("renders escaped scene text and available choice buttons", () => {
  const html = renderPlayerScene({
    title: "A <strange> place",
    body: "Look & listen.",
    isEnding: false,
    outgoing: [{ id: 7, label: "Go <inside>" }],
  });

  assert.match(html, /A &lt;strange&gt; place/);
  assert.match(html, /Look &amp; listen\./);
  assert.match(html, /class="player-choice-btn" data-choice-id="7"/);
  assert.match(html, /class="player-scene-options" hidden/);
  assert.match(html, /Go &lt;inside&gt;/);
});

test("renders the ending screen without choice buttons", () => {
  const html = renderPlayerScene({
    title: "The end",
    body: "The story is over.",
    isEnding: true,
    outgoing: [{ id: 8, label: "Should not appear" }],
  });

  assert.match(html, /class="player-ending"/);
  assert.match(html, /class="player-scene-options" hidden/);
  assert.match(html, /The End/);
  assert.match(html, /class="play-again-btn">Play Again/);
  assert.doesNotMatch(html, /player-choice-btn/);
});

test("renders and escapes a custom ending type", () => {
  const html = renderPlayerScene({
    title: "The end",
    body: "The story is over.",
    isEnding: true,
    endingType: "Secret <ending>",
    outgoing: [],
  });

  assert.match(html, /<h3>Secret &lt;ending&gt;<\/h3>/);
});

test("keeps scene choices hidden until the player finishes reading", () => {
  const html = renderPlayerScene({
    title: "A branching point",
    body: "Choose your path.",
    isEnding: false,
    outgoing: [{ id: 4, label: "Continue" }],
  });

  assert.match(html, /class="player-scene-options" hidden/);
  assert.match(html, /class="player-choice-btn" data-choice-id="4"/);
});
