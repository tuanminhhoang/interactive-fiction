import {
  ApiError,
  apiRequest,
  clearStatus,
  showError,
  showLoading,
} from "../api.js";

export async function renderPlayerView(container, storyId) {
  container.innerHTML = `
    <section class="player-view">
      <p><a href="#/play">Back to Stories</a></p>
      <h1>Play Story</h1>
      <img id="player-background-image" class="player-background-image" alt="" />
      <div id="player-status" role="status">Starting story...</div>
      <div id="player-scene"></div>
    </section>
  `;

  const statusElement = container.querySelector("#player-status");
  const sceneElement = container.querySelector("#player-scene");
  const backgroundElement = container.querySelector("#player-background-image");
  backgroundElement.addEventListener("error", () => {
    backgroundElement.hidden = true;
  });
  let playthrough;

  await startPlaythrough();

  function renderCurrentScene() {
    backgroundElement.src = playthrough.currentScene.imageUrl;
    backgroundElement.hidden = false;
    sceneElement.innerHTML = renderPlayerScene(playthrough.currentScene);
    sceneElement.querySelectorAll(".player-choice-btn").forEach((button) => {
      button.addEventListener("click", () => moveToChoice(button));
    });

    sceneElement
      .querySelector(".play-again-btn")
      ?.addEventListener("click", (event) => {
        startPlaythrough(event.currentTarget);
      });
  }

  async function startPlaythrough(restartButton) {
    if (restartButton) {
      restartButton.disabled = true;
    }

    showLoading(
      statusElement,
      restartButton ? "Starting a new playthrough..." : "Starting story...",
    );
    try {
      playthrough = await apiRequest("/api/plays", {
        method: "POST",
        body: { storyId: Number(storyId) },
      });
      clearStatus(statusElement);
      renderCurrentScene();
    } catch (error) {
      showError(statusElement, error);
      if (restartButton) {
        restartButton.disabled = false;
      }
    }
  }

  async function moveToChoice(selectedButton) {
    const buttons = sceneElement.querySelectorAll(".player-choice-btn");
    if (selectedButton.disabled) {
      return;
    }

    buttons.forEach((button) => {
      button.disabled = true;
    });
    showLoading(statusElement, "Loading next scene...");

    try {
      playthrough = await apiRequest(
        `/api/plays/${playthrough.id}/choices`,
        {
          method: "POST",
          body: { choiceId: Number(selectedButton.dataset.choiceId) },
        },
      );
      clearStatus(statusElement);
      renderCurrentScene();
    } catch (error) {
      showError(statusElement, getMoveErrorMessage(error));
      buttons.forEach((button) => {
        button.disabled = false;
      });
    }
  }
}

export function getMoveErrorMessage(error) {
  if (
    error instanceof ApiError &&
    error.status === 404 &&
    error.message === "Playthrough not found"
  ) {
    return "This playthrough is no longer available. The story may have been deleted. Return to the story list and start again.";
  }

  return error instanceof Error ? error.message : String(error);
}

export function renderPlayerScene(scene) {
  const choices = scene.outgoing ?? [];
  return `
    <article class="card player-scene">
      <h2>${escapeHtml(scene.title)}</h2>
      <p class="player-scene-text">${escapeHtml(scene.body ?? "")}</p>
      ${
        scene.isEnding
          ? `<section class="player-ending" role="status">
                <h3>${escapeHtml(scene.endingType || "The End")}</h3>
              <button type="button" class="play-again-btn">Play Again</button>
            </section>`
          : choices.length > 0
            ? `<div class="player-choices">
                ${choices
                  .map(
                    (choice) => `
                      <button type="button" class="player-choice-btn" data-choice-id="${choice.id}">
                        ${escapeHtml(choice.label)}
                      </button>
                    `,
                  )
                  .join("")}
              </div>`
            : "<p>No choices are available from this scene.</p>"
      }
    </article>
  `;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
