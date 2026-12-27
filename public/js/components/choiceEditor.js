import { apiRequest, showError, showLoading } from "../api.js";

const MAX_CHOICES_PER_SCENE = 4;

export function renderChoiceEditor(scene, scenes) {
  const choices = scene.outgoing ?? [];
  const addChoiceForm =
    choices.length < MAX_CHOICES_PER_SCENE
      ? `<form class="add-choice-form" data-from-id="${scene.id}">
          <label>
            New choice
            <input name="label" placeholder="Choice label" required />
          </label>
          <label>
            Target scene
            <select name="toSceneId" required>
              <option value="">Target scene...</option>
              ${renderSceneOptions(scenes)}
            </select>
          </label>
          <button type="submit">Add Choice</button>
        </form>`
      : `<p class="choice-limit-message" role="status">
          Maximum of ${MAX_CHOICES_PER_SCENE} choices reached. Remove an existing choice before adding another.
        </p>`;

  return `
    <section class="choice-editor">
      <h4>Outgoing Choices</h4>
      <div class="choices-list">
        ${
          choices.length > 0
            ? choices
                .map(
                  (choice) => `
                    <form class="edit-choice-form" data-choice-id="${choice.id}">
                      <label>
                        Choice label
                        <input name="label" value="${escapeAttr(choice.label)}" required />
                      </label>
                      <label>
                        Target scene
                        <select name="toSceneId" required>
                          ${renderSceneOptions(scenes, choice.toSceneId)}
                        </select>
                      </label>
                      <button type="submit">Save choice</button>
                      <button type="button" class="delete-choice-btn" data-id="${choice.id}">
                        Delete choice
                      </button>
                    </form>
                  `,
                )
                .join("")
            : "<p>No choices yet.</p>"
        }
      </div>
      <p class="choice-status" role="status" aria-live="polite"></p>
      ${addChoiceForm}
    </section>
  `;
}

export function bindChoiceEditors(container, onChange) {
  container.querySelectorAll(".add-choice-form").forEach((form) => {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const values = new FormData(form);
      const statusElement = getStatusElement(form);

      showLoading(statusElement, "Adding choice...");
      try {
        await apiRequest(`/api/scenes/${form.dataset.fromId}/choices`, {
          method: "POST",
          body: {
            label: String(values.get("label")).trim(),
            toSceneId: Number(values.get("toSceneId")),
          },
        });
        await onChange();
      } catch (error) {
        showError(statusElement, error);
      }
    });
  });

  container.querySelectorAll(".edit-choice-form").forEach((form) => {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const values = new FormData(form);
      const statusElement = getStatusElement(form);

      showLoading(statusElement, "Saving choice...");
      try {
        await apiRequest(`/api/choices/${form.dataset.choiceId}`, {
          method: "PATCH",
          body: {
            label: String(values.get("label")).trim(),
            toSceneId: Number(values.get("toSceneId")),
          },
        });
        await onChange();
      } catch (error) {
        showError(statusElement, error);
      }
    });
  });

  container.querySelectorAll(".delete-choice-btn").forEach((button) => {
    button.addEventListener("click", async () => {
      if (!window.confirm("Delete this choice?")) {
        return;
      }

      const statusElement = getStatusElement(button);
      showLoading(statusElement, "Deleting choice...");
      try {
        await apiRequest(`/api/choices/${button.dataset.id}`, {
          method: "DELETE",
        });
        await onChange();
      } catch (error) {
        showError(statusElement, error);
      }
    });
  });
}

function getStatusElement(element) {
  return element.closest(".choice-editor").querySelector(".choice-status");
}

function renderSceneOptions(scenes, selectedSceneId = null) {
  return scenes
    .map(
      (scene, index) => `
        <option value="${scene.id}" ${scene.id === selectedSceneId ? "selected" : ""}>
          #${index + 1} ${escapeHtml(scene.title)}
        </option>
      `,
    )
    .join("");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeAttr(value) {
  return escapeHtml(value);
}
