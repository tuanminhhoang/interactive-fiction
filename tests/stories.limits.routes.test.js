import assert from "node:assert/strict";
import test from "node:test";
import app from "../src/app.js";
import { prisma } from "../src/db.js";

test("enforces story title and summary word limits on create and update", async () => {
  const server = app.listen(0);
  const listening = new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  let storyId;

  try {
    await listening;
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const titleAtLimit = Array(10).fill("title").join(" ");
    const summaryAtLimit = Array(50).fill("summary").join(" ");

    const createResponse = await fetch(`${baseUrl}/api/stories`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: titleAtLimit,
        summary: summaryAtLimit,
      }),
    });
    assert.equal(createResponse.status, 201);
    const story = await createResponse.json();
    storyId = story.id;

    const longTitleCreateResponse = await fetch(`${baseUrl}/api/stories`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: Array(11).fill("title").join(" "),
        summary: "Short summary",
      }),
    });
    assert.equal(longTitleCreateResponse.status, 400);

    const longSummaryCreateResponse = await fetch(`${baseUrl}/api/stories`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Short title",
        summary: Array(51).fill("summary").join(" "),
      }),
    });
    assert.equal(longSummaryCreateResponse.status, 400);

    const longTitleUpdateResponse = await fetch(
      `${baseUrl}/api/stories/${storyId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: Array(11).fill("title").join(" ") }),
      },
    );
    assert.equal(longTitleUpdateResponse.status, 400);

    const longSummaryUpdateResponse = await fetch(
      `${baseUrl}/api/stories/${storyId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: Array(51).fill("summary").join(" "),
        }),
      },
    );
    assert.equal(longSummaryUpdateResponse.status, 400);

    const boundaryUpdateResponse = await fetch(
      `${baseUrl}/api/stories/${storyId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: titleAtLimit,
          summary: summaryAtLimit,
        }),
      },
    );
    assert.equal(boundaryUpdateResponse.status, 200);
    const updatedStory = await boundaryUpdateResponse.json();
    assert.equal(updatedStory.title, titleAtLimit);
    assert.equal(updatedStory.summary, summaryAtLimit);
  } finally {
    if (server.listening) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (storyId) {
      await prisma.story.deleteMany({ where: { id: storyId } });
    }
    await prisma.$disconnect();
  }
});
