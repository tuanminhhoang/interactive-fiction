import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import app from "../src/app.js";
import { prisma } from "../src/db.js";

test("creates same-story choices and rejects cross-story targets", async () => {
  const storyIds = [];
  const sceneIds = [];
  const server = app.listen(0);
  const listening = new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  try {
    const firstStory = await prisma.story.create({
      data: { title: `Choice route test ${randomUUID()}` },
    });
    storyIds.push(firstStory.id);

    const secondStory = await prisma.story.create({
      data: { title: `Choice route test ${randomUUID()}` },
    });
    storyIds.push(secondStory.id);

    const sourceScene = await prisma.scene.create({
      data: {
        storyId: firstStory.id,
        title: "Test source",
        body: "A source scene.",
      },
    });
    sceneIds.push(sourceScene.id);

    const sameStoryTarget = await prisma.scene.create({
      data: {
        storyId: firstStory.id,
        title: "Test target",
        body: "A target in the same story.",
      },
    });
    sceneIds.push(sameStoryTarget.id);

    const otherStoryTarget = await prisma.scene.create({
      data: {
        storyId: secondStory.id,
        title: "Other story target",
        body: "A target in another story.",
      },
    });
    sceneIds.push(otherStoryTarget.id);

    await listening;

    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const validResponse = await fetch(
      `${baseUrl}/api/scenes/${sourceScene.id}/choices`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: "Continue",
          toSceneId: sameStoryTarget.id,
        }),
      },
    );

    assert.equal(validResponse.status, 201);
    const createdChoice = await validResponse.json();
    assert.equal(createdChoice.label, "Continue");
    assert.equal(createdChoice.fromSceneId, sourceScene.id);
    assert.equal(createdChoice.toSceneId, sameStoryTarget.id);

    await prisma.choice.createMany({
      data: Array.from({ length: 3 }, (_, index) => ({
        label: `Extra choice ${index + 1}`,
        fromSceneId: sourceScene.id,
        toSceneId: sameStoryTarget.id,
      })),
    });

    const overLimitResponse = await fetch(
      `${baseUrl}/api/scenes/${sourceScene.id}/choices`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: "One too many",
          toSceneId: sameStoryTarget.id,
        }),
      },
    );
    assert.equal(overLimitResponse.status, 409);
    assert.deepEqual(await overLimitResponse.json(), {
      error: "A scene can have at most 4 choices.",
    });
    await prisma.choice.deleteMany({
      where: {
        fromSceneId: sourceScene.id,
        id: { not: createdChoice.id },
      },
    });

    const crossStoryResponse = await fetch(
      `${baseUrl}/api/scenes/${sourceScene.id}/choices`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: "Cross the story boundary",
          toSceneId: otherStoryTarget.id,
        }),
      },
    );

    assert.equal(crossStoryResponse.status, 400);
    assert.deepEqual(await crossStoryResponse.json(), {
      error: "Choice target must belong to the same story as its source scene.",
    });

    const updateResponse = await fetch(
      `${baseUrl}/api/choices/${createdChoice.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: "Continue carefully",
          toSceneId: sameStoryTarget.id,
        }),
      },
    );

    assert.equal(updateResponse.status, 200);
    const updatedChoice = await updateResponse.json();
    assert.equal(updatedChoice.label, "Continue carefully");
    assert.equal(updatedChoice.toSceneId, sameStoryTarget.id);

    const crossStoryUpdateResponse = await fetch(
      `${baseUrl}/api/choices/${createdChoice.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toSceneId: otherStoryTarget.id }),
      },
    );

    assert.equal(crossStoryUpdateResponse.status, 400);
    const unchangedChoice = await prisma.choice.findUnique({
      where: { id: createdChoice.id },
    });
    assert.equal(unchangedChoice.toSceneId, sameStoryTarget.id);

    const deleteResponse = await fetch(
      `${baseUrl}/api/choices/${createdChoice.id}`,
      { method: "DELETE" },
    );
    assert.equal(deleteResponse.status, 204);
    assert.equal(await deleteResponse.text(), "");

    const missingChoiceResponse = await fetch(
      `${baseUrl}/api/choices/${createdChoice.id}`,
      { method: "DELETE" },
    );
    assert.equal(missingChoiceResponse.status, 404);

    const sourceChoices = await prisma.choice.findMany({
      where: { fromSceneId: sourceScene.id },
    });
    assert.equal(sourceChoices.length, 0);
  } finally {
    if (server.listening) {
      await new Promise((resolve) => server.close(resolve));
    }

    if (sceneIds.length > 0) {
      await prisma.choice.deleteMany({
        where: { fromSceneId: { in: sceneIds } },
      });
    }
    if (storyIds.length > 0) {
      await prisma.story.deleteMany({
        where: { id: { in: storyIds } },
      });
    }

    await prisma.$disconnect();
  }
});
