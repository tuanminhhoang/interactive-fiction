import { Router } from "express";
import { prisma } from "../db.js";

export const scenesRouter = Router();

const MAX_TITLE_WORDS = 10;
const MAX_BODY_WORDS = 200;

function parsePositiveInt(value) {
  if (!/^\d+$/.test(String(value))) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function createHttpError(statusCode, message, details) {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (details !== undefined) err.details = details;
  return err;
}

// POST /api/scenes — create a scene inside a story
scenesRouter.post("/", async (req, res, next) => {
  try {
    const storyId = parsePositiveInt(req.body?.storyId);
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const body = typeof req.body?.body === "string" ? req.body.body.trim() : "";
    const imageUrl =
      typeof req.body?.imageUrl === "string" ? req.body.imageUrl.trim() : "";
    const isEnding = Boolean(req.body?.isEnding);
    if (
      req.body?.endingType !== undefined &&
      req.body.endingType !== null &&
      typeof req.body.endingType !== "string"
    ) {
      return next(createHttpError(400, "endingType must be a string"));
    }
    const endingType =
      typeof req.body?.endingType === "string"
        ? req.body.endingType.trim() || null
        : null;

    if (!storyId) {
      return next(createHttpError(400, "Valid storyId is required"));
    }
    if (!title) {
      return next(createHttpError(400, "Title is required"));
    }
    if (countWords(title) > MAX_TITLE_WORDS) {
      return next(
        createHttpError(400, `Title cannot exceed ${MAX_TITLE_WORDS} words`),
      );
    }
    if (countWords(body) > MAX_BODY_WORDS) {
      return next(
        createHttpError(400, `Body cannot exceed ${MAX_BODY_WORDS} words`),
      );
    }
    if (!isHttpUrl(imageUrl)) {
      return next(createHttpError(400, "A valid HTTP or HTTPS imageUrl is required"));
    }

    const story = await prisma.story.findUnique({
      where: { id: storyId },
      select: { id: true, startSceneId: true },
    });
    if (!story) {
      return next(createHttpError(404, "Story not found"));
    }

    const scene = await prisma.scene.create({
      data: {
        storyId,
        title,
        body,
        imageUrl,
        isEnding,
        endingType: isEnding ? endingType : null,
      },
    });

    if (!story.startSceneId) {
      await prisma.story.updateMany({
        where: { id: storyId, startSceneId: null },
        data: { startSceneId: scene.id },
      });
    }

    return res.status(201).json(scene);
  } catch (err) {
    return next(err);
  }
});

// GET /api/scenes?storyId=1 — list scenes (optionally filtered by storyId)
scenesRouter.get("/", async (req, res, next) => {
  try {
    const where = {};
    if (req.query.storyId !== undefined) {
      const storyId = parsePositiveInt(req.query.storyId);
      if (!storyId) {
        return next(createHttpError(400, "Invalid storyId query parameter"));
      }
      where.storyId = storyId;
    }

    const scenes = await prisma.scene.findMany({
      where,
      orderBy: { id: "asc" },
      include: {
        outgoing: { orderBy: { id: "asc" } },
      },
    });

    return res.json({ items: scenes });
  } catch (err) {
    return next(err);
  }
});

// GET /api/scenes/:id — read single scene with outgoing choices
scenesRouter.get("/:id", async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return next(createHttpError(400, "Invalid scene id"));
    }

    const scene = await prisma.scene.findUnique({
      where: { id },
      include: {
        outgoing: { orderBy: { id: "asc" } },
      },
    });

    if (!scene) {
      return next(createHttpError(404, "Scene not found"));
    }

    return res.json(scene);
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/scenes/:id — update scene fields
scenesRouter.patch("/:id", async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return next(createHttpError(400, "Invalid scene id"));
    }

    const data = {};
    const currentScene = await prisma.scene.findUnique({
      where: { id },
      select: { id: true, isEnding: true },
    });
    if (!currentScene) {
      return next(createHttpError(404, "Scene not found"));
    }

    if (req.body?.title !== undefined) {
      const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
      if (!title) {
        return next(createHttpError(400, "Title cannot be empty"));
      }
      if (countWords(title) > MAX_TITLE_WORDS) {
        return next(
          createHttpError(400, `Title cannot exceed ${MAX_TITLE_WORDS} words`),
        );
      }
      data.title = title;
    }
    if (req.body?.body !== undefined) {
      if (typeof req.body.body !== "string") {
        return next(createHttpError(400, "Body must be a string"));
      }
      if (countWords(req.body.body) > MAX_BODY_WORDS) {
        return next(
          createHttpError(400, `Body cannot exceed ${MAX_BODY_WORDS} words`),
        );
      }
      data.body = req.body.body;
    }
    if (req.body?.imageUrl !== undefined) {
      const imageUrl =
        typeof req.body.imageUrl === "string" ? req.body.imageUrl.trim() : "";
      if (!isHttpUrl(imageUrl)) {
        return next(
          createHttpError(400, "imageUrl must be a valid HTTP or HTTPS URL"),
        );
      }
      data.imageUrl = imageUrl;
    }
    if (req.body?.isEnding !== undefined) {
      if (typeof req.body.isEnding !== "boolean") {
        return next(createHttpError(400, "isEnding must be a boolean"));
      }
      data.isEnding = req.body.isEnding;
    }
    if (
      req.body?.endingType !== undefined &&
      req.body.endingType !== null &&
      typeof req.body.endingType !== "string"
    ) {
      return next(createHttpError(400, "endingType must be a string"));
    }
    const isEnding = data.isEnding ?? currentScene.isEnding;
    if (!isEnding) {
      data.endingType = null;
    } else if (req.body?.endingType !== undefined) {
      data.endingType =
        typeof req.body.endingType === "string"
          ? req.body.endingType.trim() || null
          : null;
    }

    if (Object.keys(data).length === 0) {
      return next(createHttpError(400, "No valid fields provided to update"));
    }

    const updated = await prisma.scene.update({
      where: { id },
      data,
    });

    return res.json(updated);
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/scenes/:id — delete scene (returns 204)
scenesRouter.delete("/:id", async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return next(createHttpError(400, "Invalid scene id"));
    }

    const scene = await prisma.scene.findUnique({
      where: { id },
      select: {
        id: true,
        _count: {
          select: {
            incoming: true,
            playthroughs: true,
          },
        },
      },
    });
    if (!scene) {
      return next(createHttpError(404, "Scene not found"));
    }

    if (scene._count.playthroughs > 0) {
      return next(
        createHttpError(
          409,
          "Cannot delete this scene while a playthrough is currently on it.",
        ),
      );
    }
    if (scene._count.incoming > 0) {
      return next(
        createHttpError(
          409,
          "Cannot delete this scene while choices still point to it.",
        ),
      );
    }

    try {
      await prisma.scene.delete({ where: { id } });
    } catch (error) {
      if (error?.code === "P2003") {
        return next(
          createHttpError(
            409,
            "Cannot delete this scene while a choice or playthrough still references it.",
          ),
        );
      }
      throw error;
    }

    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      Boolean(url.hostname)
    );
  } catch {
    return false;
  }
}

function countWords(value) {
  return value.trim().match(/\S+/g)?.length ?? 0;
}