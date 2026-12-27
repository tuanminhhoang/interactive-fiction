import { apiRequest, showLoading, showError, clearStatus } from "../api.js";

const MAX_STORY_TITLE_WORDS = 10;
const MAX_STORY_SUMMARY_WORDS = 50;

export function renderLandingPage(container) {
  container.innerHTML = `
    <section class="landing-page">
      <div class="landing-content">
        <p class="landing-eyebrow">Interactive Fiction</p>
        <h1>Interactive Storytelling</h1>
        <p class="landing-description">
          Create branching stories with images, choices, and multiple endings right in your browser.
        </p>
        <nav class="landing-actions" aria-label="Choose what to do">
          <a class="landing-action landing-action-primary" href="#/play">Play</a>
          <a class="landing-action" href="#/manage">Create / Edit</a>
        </nav>
      </div>
    </section>
  `;
}

export async function renderStoryList(container, mode = "manage") {
  const isManageMode = mode === "manage";
  const pageTitle = isManageMode ? "Manage Stories" : "Choose a Story to Play";
  container.innerHTML = `
    <section class="story-list-view">
      <p class="page-back-link"><a href="#/">← Main Menu</a></p>
      <h1>${pageTitle}</h1>
      ${
        isManageMode
          ? `<form id="create-story-form" class="card">
              <h2>Create New Story</h2>
              <label>
                Title
                <input type="text" name="title" required placeholder="e.g. Night at the Lighthouse" />
                <small class="word-count" data-word-count-for="title"></small>
              </label>
              <label>
                Summary
                <textarea name="summary" rows="2" placeholder="Short description..."></textarea>
                <small class="word-count" data-word-count-for="summary"></small>
              </label>
              <button type="submit">Create Story</button>
              <p id="create-story-status" role="status"></p>
            </form>`
          : ""
      }
      <section class="existing-stories-section" aria-labelledby="existing-stories-heading">
        <h2 id="existing-stories-heading">${isManageMode ? "Browse Existing Stories" : "Stories"}</h2>
        <p>${
          isManageMode
            ? "Create, edit or remove your stories."
            : "Choose a story to begin playing."
        }</p>
      </section>
      <form id="story-filters" class="story-filters">
        <label>
          Search stories
          <input type="search" name="q" placeholder="Search titles and summaries" />
        </label>
        <label>
          Publication status
          <select name="published">
            <option value="">All stories</option>
            <option value="true">Published</option>
            <option value="false">Drafts</option>
          </select>
        </label>
        <label>
          Stories per page
          <select name="perPage">
            <option value="5">5</option>
            <option value="10" selected>10</option>
            <option value="25">25</option>
            <option value="50">50</option>
          </select>
        </label>
        <button type="submit">Search</button>
      </form>
      <div id="stories-status" role="status">Loading stories...</div>
      <ul id="stories-container" class="story-list"></ul>
      <nav id="story-pagination" class="story-pagination" aria-label="Story list pages" hidden>
        <button type="button" id="previous-page-btn">Previous</button>
        <span id="pagination-label"></span>
        <button type="button" id="next-page-btn">Next</button>
      </nav>
    </section>
  `;

  const form = container.querySelector("#create-story-form");
  const createStatus = container.querySelector("#create-story-status");
  const statusEl = container.querySelector("#stories-status");
  const listEl = container.querySelector("#stories-container");
  const filtersForm = container.querySelector("#story-filters");
  const paginationEl = container.querySelector("#story-pagination");
  const paginationLabel = container.querySelector("#pagination-label");
  const previousPageButton = container.querySelector("#previous-page-btn");
  const nextPageButton = container.querySelector("#next-page-btn");
  let page = 1;
  let perPage = Number(filtersForm.elements.perPage.value);

  async function loadStories() {
    showLoading(statusEl, "Loading stories...");
    listEl.innerHTML = "";
    try {
      const params = new URLSearchParams({
        page: String(page),
        perPage: String(perPage),
      });
      const query = filtersForm.elements.q.value.trim();
      const published = filtersForm.elements.published.value;
      if (query) params.set("q", query);
      if (published) params.set("published", published);

      const data = await apiRequest(`/api/stories?${params}`);
      const items = data.items || [];
      const pagination = data.pagination;
      if (items.length === 0) {
        clearStatus(statusEl);
        statusEl.textContent = query || published
          ? "No stories match those filters."
          : isManageMode
            ? "No stories yet. Create one above!"
            : "No stories available to play yet.";
        paginationEl.hidden = true;
        return;
      }
      clearStatus(statusEl);
      listEl.innerHTML = renderStoryListItems(items, pagination, mode);
      paginationEl.hidden = pagination.totalPages <= 1;
      paginationLabel.textContent =
        `Page ${pagination.page} of ${pagination.totalPages} · ${pagination.totalItems} stories`;
      previousPageButton.disabled = pagination.page <= 1;
      nextPageButton.disabled = pagination.page >= pagination.totalPages;
    } catch (err) {
      showError(statusEl, err);
      paginationEl.hidden = true;
    }
  }

  filtersForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    page = 1;
    perPage = Number(filtersForm.elements.perPage.value);
    await loadStories();
  });

  previousPageButton.addEventListener("click", async () => {
    if (page > 1) {
      page -= 1;
      await loadStories();
    }
  });

  nextPageButton.addEventListener("click", async () => {
    page += 1;
    await loadStories();
  });

  if (isManageMode) {
    updateStoryWordCounts(form);
    form.addEventListener("input", () => {
      updateStoryWordCounts(form);
      if (createStatus.dataset.state === "error") {
        clearStatus(createStatus);
      }
    });

    listEl.addEventListener("click", async (event) => {
      const deleteButton = event.target.closest(".delete-story-btn");
      if (!deleteButton) {
        return;
      }

      const storyId = Number(deleteButton.dataset.id);
      if (
        !window.confirm(
          `Delete "${deleteButton.dataset.title}"? This cannot be undone.`,
        )
      ) {
        return;
      }

      deleteButton.disabled = true;
      showLoading(statusEl, "Deleting story...");
      try {
        await apiRequest(`/api/stories/${storyId}`, { method: "DELETE" });
        await loadStories();
      } catch (err) {
        showError(statusEl, err);
        deleteButton.disabled = false;
      }
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const submitBtn = form.querySelector("button[type='submit']");
      const title = form.title.value.trim();
      const summary = form.summary.value.trim();

      if (!title) {
        showError(createStatus, "Title is required.");
        return;
      }
      if (countWords(title) > MAX_STORY_TITLE_WORDS) {
        showError(
          createStatus,
          `Story title cannot exceed ${MAX_STORY_TITLE_WORDS} words.`,
        );
        return;
      }
      if (countWords(summary) > MAX_STORY_SUMMARY_WORDS) {
        showError(
          createStatus,
          `Story summary cannot exceed ${MAX_STORY_SUMMARY_WORDS} words.`,
        );
        return;
      }

      submitBtn.disabled = true;
      showLoading(createStatus, "Creating...");
      try {
        const data = await apiRequest("/api/stories", {
          method: "POST",
          body: { title, summary },
        });
        form.reset();
        clearStatus(createStatus);
        createStatus.textContent = `Created "${data.title}".`;
        await loadStories();
      } catch (err) {
        showError(createStatus, err);
      } finally {
        submitBtn.disabled = false;
      }
    });
  }

  await loadStories();
}

export function renderStoryListItems(items, pagination = null, mode = "manage") {
  const isManageMode = mode === "manage";
  return items
    .map(
      (story, index) => `
          <li class="story-item card">
            <div>
              <small>Story #${
                pagination
                  ? pagination.totalItems - (pagination.page - 1) * pagination.perPage - index
                  : items.length - index
              }</small>
              <h3>${escapeHtml(story.title)}</h3>
              <p>${escapeHtml(story.summary || "No summary.")}</p>
              <small>
                Scenes: ${story._count?.scenes ?? 0} |
                Status: ${story.published ? "Published" : "Draft"}
              </small>
            </div>
            <div class="story-actions">
              ${
                isManageMode
                  ? `<a href="#/stories/${story.id}/edit">Edit</a>
                     <button
                       type="button"
                       class="delete-story-btn"
                       data-id="${story.id}"
                       data-title="${escapeHtml(story.title)}"
                     >
                       Delete
                     </button>`
                  : story.startSceneId
                    ? `<a href="#/stories/${story.id}/play">Play</a>`
                    : ""
              }
            </div>
          </li>
        `,
    )
    .join("");
}

function countWords(value) {
  return value.trim().match(/\S+/g)?.length ?? 0;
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