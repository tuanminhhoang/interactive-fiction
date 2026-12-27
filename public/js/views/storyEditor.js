import { apiRequest, showLoading, showError, clearStatus } from "../api.js";
import { bindSceneEditors, renderSceneEditor } from "./sceneEditor.js";

const MAX_SCENE_TITLE_WORDS = 10;
const MAX_SCENE_BODY_WORDS = 200;
const MAX_STORY_TITLE_WORDS = 10;
const MAX_STORY_SUMMARY_WORDS = 50;

export async function renderStoryEditor(container, storyId) {
  if (!storyId) {
    container.innerHTML = `<p>Invalid story ID. <a href="#/">Back to stories</a></p>`;
    return;
  }

  container.innerHTML = `
    <section class="story-editor-view">
      <p><a href="#/manage">← Back to Manage Stories</a></p>
      <div id="editor-status" role="status">Loading story...</div>
      <div id="editor-content"></div>
    </section>
  `;

  const statusEl = container.querySelector("#editor-status");
  const contentEl = container.querySelector("#editor-content");

  async function loadAndRender() {
    showLoading(statusEl, "Loading story...");
    try {
      const story = await apiRequest(`/api/stories/${storyId}`);
      const scenes = story.scenes ?? [];
      clearStatus(statusEl);

      contentEl.innerHTML = `
        <h1>Edit: ${escapeHtml(story.title)}</h1>
        <p>
          ${
            story.startSceneId
              ? `<a href="#/stories/${storyId}/play">Play Story</a>`
              : scenes.length > 0
                ? "Choose a start scene to enable playing this story."
                : "Add a scene to enable playing this story."
          }
        </p>

        <form id="story-meta-form" class="card">
          <label>
            Title
            <input name="title" value="${escapeAttr(story.title)}" required />
            <small class="word-count" data-word-count-for="title"></small>
          </label>
          <label>
            Summary
            <textarea name="summary" rows="2">${escapeHtml(story.summary ?? "")}</textarea>
            <small class="word-count" data-word-count-for="summary"></small>
          </label>
          <label>
            Start Scene
            <select name="startSceneId">
              <option value="">-- None --</option>
              ${scenes
                .map(
                  (s, index) =>
                    `<option value="${s.id}" ${story.startSceneId === s.id ? "selected" : ""}>#${index + 1} ${escapeHtml(s.title)}</option>`,
                )
                .join("")}
            </select>
          </label>
          <label>
            <input type="checkbox" name="published" ${story.published ? "checked" : ""} />
            Published
          </label>
          <div class="story-meta-actions">
            <button type="submit">Save Story</button>
            <button type="button" id="publish-story-btn">Publish Story</button>
            <button type="button" id="delete-story-btn">Delete Story</button>
          </div>
          <p id="meta-status" role="status"></p>
          <p id="publish-status" role="status"></p>
        </form>

        <div id="publish-validation-errors"></div>

        <form id="create-scene-form" class="card">
          <h2>Add Scene</h2>
          <label>
            Title
            <input name="title" required />
            <small class="word-count" data-word-count-for="title"></small>
          </label>
          <label>
            Body
            <textarea name="body" rows="3"></textarea>
            <small class="word-count" data-word-count-for="body"></small>
          </label>
          <label>
            Background image URL
            <input
              name="imageUrl"
              type="url"
              required
              placeholder="https://example.com/image.jpg"
            />
          </label>
          <label>
            <input type="checkbox" name="isEnding" />
            Ending scene
          </label>
          <div class="ending-type-field" hidden>
            <label>
              Define your ending scene
              <input
                name="endingType"
                type="text"
                placeholder="e.g. Bad ending, Good ending, Secret ending"
              />
            </label>
          </div>
          <p id="scene-form-status" role="status"></p>
          <button type="submit">Add Scene</button>
        </form>

        <section class="scenes-section">
          <h2>Scenes (${scenes.length})</h2>
          ${scenes.map((scene) => renderSceneEditor(scene, scenes)).join("")}
        </section>
      `;

      bindEvents();
      bindSceneEditors(contentEl, loadAndRender, statusEl);
    } catch (err) {
      showError(statusEl, err);
    }
  }

  function bindEvents() {
    const metaForm = contentEl.querySelector("#story-meta-form");
    const metaStatus = contentEl.querySelector("#meta-status");
    const createSceneForm = contentEl.querySelector("#create-scene-form");
    const endingTypeField = createSceneForm.querySelector(".ending-type-field");
    const sceneFormStatus = contentEl.querySelector("#scene-form-status");

    updateStoryWordCounts(metaForm);
    metaForm.addEventListener("input", () => {
      updateStoryWordCounts(metaForm);
      if (metaStatus.dataset.state === "error") {
        clearStatus(metaStatus);
      }
    });

    updateSceneWordCounts(createSceneForm);
    createSceneForm.addEventListener("input", () => {
      updateSceneWordCounts(createSceneForm);
      if (sceneFormStatus.dataset.state === "error") {
        clearStatus(sceneFormStatus);
      }
    });

    createSceneForm.elements.isEnding.addEventListener("change", () => {
      endingTypeField.hidden = !createSceneForm.elements.isEnding.checked;
    });
    const publishBtn = contentEl.querySelector("#publish-story-btn");
    const publishStatus = contentEl.querySelector("#publish-status");
    const publishErrorsEl = contentEl.querySelector("#publish-validation-errors");

    metaForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const startVal = metaForm.startSceneId.value;
      const title = metaForm.title.value.trim();
      const summary = metaForm.summary.value.trim();
      if (countWords(title) > MAX_STORY_TITLE_WORDS) {
        showError(
          metaStatus,
          `Story title cannot exceed ${MAX_STORY_TITLE_WORDS} words.`,
        );
        return;
      }
      if (countWords(summary) > MAX_STORY_SUMMARY_WORDS) {
        showError(
          metaStatus,
          `Story summary cannot exceed ${MAX_STORY_SUMMARY_WORDS} words.`,
        );
        return;
      }

      try {
        showLoading(metaStatus, "Saving...");
        await apiRequest(`/api/stories/${storyId}`, {
          method: "PATCH",
          body: {
            title,
            summary,
            published: metaForm.published.checked,
            startSceneId: startVal ? Number(startVal) : null,
          },
        });
        clearStatus(metaStatus);
        metaStatus.textContent = "Saved.";
        await loadAndRender();
      } catch (err) {
        showError(metaStatus, err);
      }
    });

    publishBtn.addEventListener("click", async () => {
      publishBtn.disabled = true;
      clearStatus(publishStatus);
      publishErrorsEl.innerHTML = "";
      showLoading(publishStatus, "Validating & publishing...");

      try {
        const updated = await apiRequest(`/api/stories/${storyId}/publish`, {
          method: "POST",
        });
        clearStatus(publishStatus);
        publishStatus.textContent = `Published "${updated.title}".`;
        await loadAndRender();
      } catch (err) {
        showError(publishStatus, err);
        renderPublishValidationErrors(publishErrorsEl, err);
      } finally {
        publishBtn.disabled = false;
      }
    });

    contentEl.querySelector("#delete-story-btn").addEventListener("click", async () => {
      try {
        await apiRequest(`/api/stories/${storyId}`, { method: "DELETE" });
        window.location.hash = "#/";
      } catch (err) {
        showError(metaStatus, err);
      }
    });

    createSceneForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.currentTarget;
      const title = f.title.value.trim();
      const body = f.body.value.trim();
      const titleWords = countWords(title);
      const bodyWords = countWords(body);
      if (
        titleWords > MAX_SCENE_TITLE_WORDS ||
        bodyWords > MAX_SCENE_BODY_WORDS
      ) {
        const message =
          titleWords > MAX_SCENE_TITLE_WORDS
            ? `Scene title cannot exceed ${MAX_SCENE_TITLE_WORDS} words.`
            : `Scene body cannot exceed ${MAX_SCENE_BODY_WORDS} words.`;
        showError(sceneFormStatus, message);
        return;
      }

      try {
        await apiRequest("/api/scenes", {
          method: "POST",
          body: {
            storyId,
            title,
            body,
            imageUrl: f.imageUrl.value.trim(),
            isEnding: f.isEnding.checked,
            endingType: f.isEnding.checked
              ? f.endingType.value.trim()
              : null,
          },
        });
        await loadAndRender();
      } catch (err) {
        showError(statusEl, err);
      }
    });
  }

  await loadAndRender();
}

function countWords(value) {
  return value.trim().match(/\S+/g)?.length ?? 0;
}

function updateSceneWordCounts(form) {
  for (const counter of form.querySelectorAll("[data-word-count-for]")) {
    const field = form.elements[counter.dataset.wordCountFor];
    const maxWords =
      counter.dataset.wordCountFor === "title"
        ? MAX_SCENE_TITLE_WORDS
        : MAX_SCENE_BODY_WORDS;
    counter.textContent = `${countWords(field.value)} / ${maxWords} words`;
  }
}

function updateStoryWordCounts(form) {
  for (const counter of form.querySelectorAll("[data-word-count-for]")) {
    const field = form.elements[counter.dataset.wordCountFor];
    const maxWords =
      counter.dataset.wordCountFor === "title"
        ? MAX_STORY_TITLE_WORDS
        : MAX_STORY_SUMMARY_WORDS;
    counter.textContent = `${countWords(field.value)} / ${maxWords} words`;
  }
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeAttr(str) {
  return escapeHtml(str);
}

function renderPublishValidationErrors(container, err) {
  const details = err?.details || err?.data?.details;
  const issues = Array.isArray(details?.issues) ? details.issues : [];

  if (issues.length === 0) {
    container.innerHTML = "";
    return;
  }

  const itemsHtml = issues
    .map((issue) => {
      const sceneLabel =
        issue.sceneId != null
          ? `Scene #${escapeHtml(issue.sceneId)}${issue.title ? ` — ${escapeHtml(issue.title)}` : ""}`
          : "Story";
      return `
        <li>
          <strong>${sceneLabel}</strong>
          <span> (${escapeHtml(issue.type)})</span>: ${escapeHtml(issue.message)}
        </li>
      `;
    })
    .join("");

  container.innerHTML = `
    <div class="card publish-errors" role="alert">
      <h3>Cannot Publish — Fix Graph Issues First</h3>
      <ul>${itemsHtml}</ul>
    </div>
  `;
}