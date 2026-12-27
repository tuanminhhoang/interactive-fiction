import { Router } from "express";
import { prisma } from "../db.js";
import { validateStoryGraph } from "../service/graphValidation.js";

export const storiesRouter = Router();

const MAX_TITLE_WORDS = 10;
const MAX_SUMMARY_WORDS = 50;

function parsePositiveInt(value) {
  if (!/^\d+$/.test(String(value))) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function parseQueryPositiveInt(value, fallback) {
  if (value === undefined) return fallback;
  if (typeof value !== "string") return null;
  return parsePositiveInt(value);
}

function createHttpError(statusCode, message, details) {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (details !== undefined) err.details = details;
  return err;
}

// POST /api/stories — create a story
storiesRouter.post("/", async (req, res, next) => {
  try {
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const summary =
      typeof req.body?.summary === "string" ? req.body.summary.trim() : "";

    if (!title) {
      return next(createHttpError(400, "Title is required"));
    }
    if (countWords(title) > MAX_TITLE_WORDS) {
      return next(
        createHttpError(400, `Title cannot exceed ${MAX_TITLE_WORDS} words`),
      );
    }
    if (countWords(summary) > MAX_SUMMARY_WORDS) {
      return next(
        createHttpError(400, `Summary cannot exceed ${MAX_SUMMARY_WORDS} words`),
      );
    }

    const story = await prisma.story.create({
      data: {
        title,
        summary,
        published: false,
      },
    });

    return res.status(201).json(story);
  } catch (err) {
    return next(err);
  }
});

// POST /api/stories/:id/publish
storiesRouter.post("/:id/publish", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid story id." });
    }

    const story = await prisma.story.findUnique({
      where: { id },
      include: {
        scenes: {
          include: {
            outgoing: true,
          },
        },
      },
    });

    if (!story) {
      return res.status(404).json({ error: "Story not found." });
    }

    const validation = validateStoryGraph(story);
    if (!validation.valid) {
      return res.status(409).json({
        error: "Story cannot be published due to graph validation errors.",
        details: {
          startSceneId: validation.startSceneId,
          unreachable: validation.unreachable,
          deadEnds: validation.deadEnds,
          brokenChoices: validation.brokenChoices,
          issues: validation.issues,
        },
      });
    }

    const publishedStory = await prisma.story.update({
      where: { id },
      data: { published: true },
    });

    return res.status(200).json(publishedStory);
  } catch (err) {
    next(err);
  }
});

// GET /api/stories — list stories
storiesRouter.get("/", async (req, res, next) => {
  try {
    const page = parseQueryPositiveInt(req.query.page, 1);
    const perPage = parseQueryPositiveInt(req.query.perPage, 10);
    if (!page || !perPage || perPage > 100) {
      return next(
        createHttpError(400, "page must be positive and perPage must be between 1 and 100"),
      );
    }

    const skip = (page - 1) * perPage;
    if (!Number.isSafeInteger(skip)) {
      return next(createHttpError(400, "page is too large"));
    }

    let published;
    if (req.query.published !== undefined) {
      if (
        typeof req.query.published !== "string" ||
        !["true", "false"].includes(req.query.published)
      ) {
        return next(createHttpError(400, "published must be true or false"));
      }
      published = req.query.published === "true";
    }

    if (req.query.q !== undefined && typeof req.query.q !== "string") {
      return next(createHttpError(400, "q must be a single string"));
    }

    const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const where = {};
    if (published !== undefined) {
      where.published = published;
    }
    if (query) {
      where.OR = [
        { title: { contains: query } },
        { summary: { contains: query } },
      ];
    }

    const [stories, totalItems] = await Promise.all([
      prisma.story.findMany({
        where,
        orderBy: { id: "desc" },
        skip,
        take: perPage,
        include: {
          _count: {
            select: { scenes: true },
          },
        },
      }),
      prisma.story.count({ where }),
    ]);

    return res.json({
      items: stories,
      pagination: {
        page,
        perPage,
        totalItems,
        totalPages: Math.ceil(totalItems / perPage),
      },
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/stories/:id — read single story with scenes & choices summary
storiesRouter.get("/:id", async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return next(createHttpError(400, "Invalid story id"));
    }

    const story = await prisma.story.findUnique({
      where: { id },
      include: {
        startScene: {
          select: { id: true, title: true, isEnding: true },
        },
        scenes: {
          orderBy: { id: "asc" },
          include: {
            outgoing: {
              orderBy: { id: "asc" },
            },
          },
        },
      },
    });

    if (!story) {
      return next(createHttpError(404, "Story not found"));
    }

    return res.json(story);
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/stories/:id — update metadata, published state, or startSceneId
storiesRouter.patch("/:id", async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return next(createHttpError(400, "Invalid story id"));
    }

    const data = {};

    if (req.body?.title !== undefined) {
      const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
      if (!title) return next(createHttpError(400, "Title cannot be empty"));
      if (countWords(title) > MAX_TITLE_WORDS) {
        return next(
          createHttpError(400, `Title cannot exceed ${MAX_TITLE_WORDS} words`),
        );
      }
      data.title = title;
    }

    if (req.body?.summary !== undefined) {
      if (typeof req.body.summary !== "string") {
        return next(createHttpError(400, "Summary must be a string"));
      }
      const summary = req.body.summary.trim();
      if (countWords(summary) > MAX_SUMMARY_WORDS) {
        return next(
          createHttpError(400, `Summary cannot exceed ${MAX_SUMMARY_WORDS} words`),
        );
      }
      data.summary = summary;
    }

    if (req.body?.published !== undefined) {
      if (typeof req.body.published !== "boolean") {
        return next(createHttpError(400, "published must be a boolean"));
      }
      data.published = req.body.published;
    }

    if (req.body?.startSceneId !== undefined) {
      if (req.body.startSceneId === null) {
        data.startSceneId = null;
      } else {
        const startSceneId = parsePositiveInt(req.body.startSceneId);
        if (!startSceneId) {
          return next(createHttpError(400, "Invalid startSceneId"));
        }
        const scene = await prisma.scene.findUnique({
          where: { id: startSceneId },
          select: { id: true, storyId: true },
        });
        if (!scene || scene.storyId !== id) {
          return next(
            createHttpError(400, "startSceneId must reference a scene in this story"),
          );
        }
        data.startSceneId = startSceneId;
      }
    }

    if (Object.keys(data).length === 0) {
      return next(createHttpError(400, "No valid fields provided to update"));
    }

    const updated = await prisma.story.update({
      where: { id },
      data,
    });

    return res.json(updated);
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/stories/:id — delete story (returns 204)
storiesRouter.delete("/:id", async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return next(createHttpError(400, "Invalid story id"));
    }

    await prisma.story.delete({ where: { id } });
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

function countWords(value) {
  return value.trim().match(/\S+/g)?.length ?? 0;
}