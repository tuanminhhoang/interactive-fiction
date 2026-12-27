import { Router } from "express";
import { prisma } from "../db.js";

const router = Router();
const MAX_CHOICES_PER_SCENE = 4;

router.post("/scenes/:id/choices", async (req, res) => {
  const fromSceneId = parsePathId(req.params.id);
  if (fromSceneId === null) {
    return res.status(400).json({ error: "Scene id must be a positive integer." });
  }

  const body = req.body;
  if (
    body === null ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    typeof body.label !== "string" ||
    body.label.trim() === "" ||
    !Number.isSafeInteger(body.toSceneId) ||
    body.toSceneId < 1
  ) {
    return res.status(400).json({
      error: "A non-empty label and positive integer toSceneId are required.",
    });
  }

  const sourceScene = await prisma.scene.findUnique({
    where: { id: fromSceneId },
    select: { id: true, storyId: true },
  });

  if (!sourceScene) {
    return res.status(404).json({ error: "Source scene not found." });
  }

  const targetScene = await prisma.scene.findUnique({
    where: { id: body.toSceneId },
    select: { id: true, storyId: true },
  });

  if (!targetScene) {
    return res.status(404).json({ error: "Target scene not found." });
  }

  if (sourceScene.storyId !== targetScene.storyId) {
    return res.status(400).json({
      error: "Choice target must belong to the same story as its source scene.",
    });
  }

  const choiceCount = await prisma.choice.count({
    where: { fromSceneId: sourceScene.id },
  });
  if (choiceCount >= MAX_CHOICES_PER_SCENE) {
    return res.status(409).json({
      error: `A scene can have at most ${MAX_CHOICES_PER_SCENE} choices.`,
    });
  }

  const choice = await prisma.choice.create({
    data: {
      label: body.label.trim(),
      fromSceneId: sourceScene.id,
      toSceneId: targetScene.id,
    },
  });

  return res.status(201).json(choice);
});

router.patch("/choices/:id", async (req, res) => {
  const choiceId = parsePathId(req.params.id);
  if (choiceId === null) {
    return res.status(400).json({ error: "Choice id must be a positive integer." });
  }

  const body = req.body;
  if (
    body === null ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return res.status(400).json({ error: "A JSON object with choice fields is required." });
  }

  const fields = Object.keys(body);
  if (
    fields.length === 0 ||
    fields.some((field) => !["label", "toSceneId"].includes(field))
  ) {
    return res.status(400).json({
      error: "Provide at least one supported field: label or toSceneId.",
    });
  }

  const data = {};
  if (Object.hasOwn(body, "label")) {
    if (typeof body.label !== "string" || body.label.trim() === "") {
      return res.status(400).json({ error: "label must be a non-empty string." });
    }
    data.label = body.label.trim();
  }

  const choice = await prisma.choice.findUnique({
    where: { id: choiceId },
    select: {
      id: true,
      fromScene: { select: { storyId: true } },
    },
  });

  if (!choice) {
    return res.status(404).json({ error: "Choice not found." });
  }

  if (Object.hasOwn(body, "toSceneId")) {
    if (!Number.isSafeInteger(body.toSceneId) || body.toSceneId < 1) {
      return res.status(400).json({ error: "toSceneId must be a positive integer." });
    }

    const targetScene = await prisma.scene.findUnique({
      where: { id: body.toSceneId },
      select: { id: true, storyId: true },
    });

    if (!targetScene) {
      return res.status(404).json({ error: "Target scene not found." });
    }

    if (choice.fromScene.storyId !== targetScene.storyId) {
      return res.status(400).json({
        error: "Choice target must belong to the same story as its source scene.",
      });
    }

    data.toSceneId = targetScene.id;
  }

  const updatedChoice = await prisma.choice.update({
    where: { id: choiceId },
    data,
  });

  return res.status(200).json(updatedChoice);
});

router.delete("/choices/:id", async (req, res) => {
  const choiceId = parsePathId(req.params.id);
  if (choiceId === null) {
    return res.status(400).json({ error: "Choice id must be a positive integer." });
  }

  await prisma.choice.delete({ where: { id: choiceId } });
  return res.status(204).end();
});

function parsePathId(value) {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
    return null;
  }

  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export default router;
