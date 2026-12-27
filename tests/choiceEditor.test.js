import assert from "node:assert/strict";
import test from "node:test";
import { renderChoiceEditor } from "../public/js/components/choiceEditor.js";

test("allows adding choices below the four-choice limit", () => {
  const html = renderChoiceEditor(
    { id: 1, outgoing: [{ id: 5, label: "Continue", toSceneId: 2 }] },
    [{ id: 1, title: "Start" }, { id: 2, title: "Next" }],
  );

  assert.match(html, /class="add-choice-form"/);
  assert.doesNotMatch(html, /Maximum of 4 choices reached/);
});

test("preserves existing choices and hides add form at or over the limit", () => {
  const html = renderChoiceEditor(
    {
      id: 1,
      outgoing: Array.from({ length: 5 }, (_, index) => ({
        id: index + 1,
        label: `Choice ${index + 1}`,
        toSceneId: 2,
      })),
    },
    [{ id: 1, title: "Start" }, { id: 2, title: "Next" }],
  );

  assert.equal((html.match(/class="edit-choice-form"/g) ?? []).length, 5);
  assert.doesNotMatch(html, /class="add-choice-form"/);
  assert.match(html, /Maximum of 4 choices reached/);
});
