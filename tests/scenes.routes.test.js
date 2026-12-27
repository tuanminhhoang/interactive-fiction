import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import app from "../src/app.js";
import { prisma } from "../src/db.js";

test("refuses to delete a scene used by a playthrough with a clear 409", async () => {
  const server = app.listen(0);
  const listening = new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  let storyId;
  let sceneId;

  try {
    const story = await prisma.story.create({
      data: { title: `Active playthrough delete test ${randomUUID()}` },
    });
    storyId = story.id;
    const scene = await prisma.scene.create({
      data: {
        storyId,
        title: "Current scene",
        body: "A playthrough is currently here.",
      },
    });
    sceneId = scene.id;
    await prisma.playthrough.create({
      data: { storyId, currentSceneId: sceneId },
    });

    await listening;
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/scenes/${sceneId}`,
      { method: "DELETE" },
    );

    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), {
      error: "Cannot delete this scene while a playthrough is currently on it.",
    });

    const sceneAfterDeleteAttempt = await prisma.scene.findUnique({
      where: { id: sceneId },
    });
    assert.ok(sceneAfterDeleteAttempt);
  } finally {
    if (server.listening) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (storyId) {
      await prisma.playthrough.deleteMany({ where: { storyId } });
      await prisma.story.delete({ where: { id: storyId } });
    }
    await prisma.$disconnect();
  }
});

test("requires a valid image URL when creating or updating a scene", async () => {
  const server = app.listen(0);
  const listening = new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  let storyId;

  try {
    const story = await prisma.story.create({
      data: { title: `Scene image test ${randomUUID()}` },
    });
    storyId = story.id;
    await listening;
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    const missingImageResponse = await fetch(`${baseUrl}/api/scenes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storyId,
        title: "Missing image",
        body: "This scene must be rejected.",
      }),
    });
    assert.equal(missingImageResponse.status, 400);

    const tooManyTitleWordsResponse = await fetch(`${baseUrl}/api/scenes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storyId,
        title: Array(11).fill("word").join(" "),
        body: "Short body.",
        imageUrl: "https://example.com/background.jpg",
      }),
    });
    assert.equal(tooManyTitleWordsResponse.status, 400);

    const tooManyBodyWordsResponse = await fetch(`${baseUrl}/api/scenes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storyId,
        title: "Short title",
        body: Array(201).fill("word").join(" "),
        imageUrl: "https://example.com/background.jpg",
      }),
    });
    assert.equal(tooManyBodyWordsResponse.status, 400);

    const createResponse = await fetch(`${baseUrl}/api/scenes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storyId,
        title: "Scene with image",
        body: "The image belongs to this scene.",
        imageUrl: "https://example.com/background.jpg",
        isEnding: true,
        endingType: "Secret ending",
      }),
    });
    assert.equal(createResponse.status, 201);
    const scene = await createResponse.json();
    assert.equal(scene.imageUrl, "https://example.com/background.jpg");
    assert.equal(scene.endingType, "Secret ending");

    const storyAfterFirstScene = await prisma.story.findUnique({
      where: { id: storyId },
      select: { startSceneId: true },
    });
    assert.equal(storyAfterFirstScene.startSceneId, scene.id);

    const playResponse = await fetch(`${baseUrl}/api/plays`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storyId }),
    });
    assert.equal(playResponse.status, 201);
    const playthrough = await playResponse.json();
    assert.equal(playthrough.currentSceneId, scene.id);
    assert.equal(playthrough.currentScene.endingType, "Secret ending");

    const secondSceneResponse = await fetch(`${baseUrl}/api/scenes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storyId,
        title: "Another scene",
        body: "The existing start scene stays selected.",
        imageUrl: "https://example.com/another-background.jpg",
        endingType: "Must not be saved on a non-ending scene",
      }),
    });
    assert.equal(secondSceneResponse.status, 201);
    assert.equal((await secondSceneResponse.json()).endingType, null);

    const storyAfterSecondScene = await prisma.story.findUnique({
      where: { id: storyId },
      select: { startSceneId: true },
    });
    assert.equal(storyAfterSecondScene.startSceneId, scene.id);

    const updateResponse = await fetch(`${baseUrl}/api/scenes/${scene.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        imageUrl: "https://example.com/updated.jpg",
        isEnding: true,
        endingType: "Good ending",
      }),
    });
    assert.equal(updateResponse.status, 200);
    const updatedScene = await updateResponse.json();
    assert.equal(updatedScene.imageUrl, "https://example.com/updated.jpg");
    assert.equal(updatedScene.endingType, "Good ending");

    const tooManyTitlePatch = await fetch(
      `${baseUrl}/api/scenes/${scene.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: Array(11).fill("word").join(" ") }),
      },
    );
    assert.equal(tooManyTitlePatch.status, 400);

    const tooManyBodyPatch = await fetch(
      `${baseUrl}/api/scenes/${scene.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: Array(201).fill("word").join(" ") }),
      },
    );
    assert.equal(tooManyBodyPatch.status, 400);

    const clearEndingResponse = await fetch(
      `${baseUrl}/api/scenes/${scene.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isEnding: false }),
      },
    );
    assert.equal(clearEndingResponse.status, 200);
    const clearedScene = await clearEndingResponse.json();
    assert.equal(clearedScene.endingType, null);

    const invalidUpdateResponse = await fetch(
      `${baseUrl}/api/scenes/${scene.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: "javascript:alert(1)" }),
      },
    );
    assert.equal(invalidUpdateResponse.status, 400);
  } finally {
    if (server.listening) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (storyId) {
      await prisma.playthrough.deleteMany({ where: { storyId } });
      await prisma.story.delete({ where: { id: storyId } });
    }
    await prisma.$disconnect();
  }
});
