import assert from "node:assert/strict";
import test from "node:test";
import { renderStoryListItems } from "../public/js/views/storyList.js";

test("numbers stories by list position instead of database IDs", () => {
  const html = renderStoryListItems([
    {
      id: 7,
      title: "Newest",
      published: false,
      startSceneId: 99,
      _count: { scenes: 1 },
    },
    { id: 2, title: "Oldest", published: true, _count: { scenes: 1 } },
  ]);

  assert.match(html, /Story #2<\/small>\s*<h3>Newest/);
  assert.match(html, /Story #1<\/small>\s*<h3>Oldest/);
  assert.match(html, /href="#\/stories\/7\/edit">Edit/);
  assert.match(
    html,
    /class="delete-story-btn"\s+data-id="7"\s+data-title="Newest"\s*>[\s\S]*Delete/,
  );
  assert.doesNotMatch(html, /href="#\/stories\/\d+\/play">Play/);
  assert.doesNotMatch(html, /Add a scene to enable Play/);
});

test("numbers paginated stories by their position in the filtered result set", () => {
  const html = renderStoryListItems(
    [
      { id: 8, title: "Page two", published: true },
      { id: 3, title: "Page one", published: true },
    ],
    { page: 2, perPage: 2, totalItems: 5, totalPages: 3 },
  );

  assert.match(html, /Story #3<\/small>\s*<h3>Page two/);
  assert.match(html, /Story #2<\/small>\s*<h3>Page one/);
});

test("keeps play and story management actions on separate pages", () => {
  const stories = [
    {
      id: 17,
      title: "Playable",
      startSceneId: 31,
      _count: { scenes: 1 },
    },
  ];

  const playHtml = renderStoryListItems(stories, null, "play");
  assert.match(playHtml, /href="#\/stories\/17\/play">Play/);
  assert.doesNotMatch(playHtml, /\/edit|delete-story-btn/);

  const manageHtml = renderStoryListItems(stories, null, "manage");
  assert.match(manageHtml, /href="#\/stories\/17\/edit">Edit/);
  assert.match(manageHtml, /delete-story-btn/);
  assert.doesNotMatch(manageHtml, /href="#\/stories\/17\/play">Play/);
});
