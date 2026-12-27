import {
  ApiError,
  apiRequest,
  clearStatus,
  showError,
  showLoading,
} from "../api.js";

const TYPEWRITER_INTERVAL_MS = 25;
const OPTIONS_REVEAL_DELAY_MS = 250;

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
  const playerViewElement = container.querySelector(".player-view");
  backgroundElement.addEventListener("error", () => {
    backgroundElement.hidden = true;
  });
  let playthrough;
  let typingInterval = null;
  let optionsTimeout = null;

  await startPlaythrough();

  function renderCurrentScene() {
    clearSceneTimers();
    backgroundElement.src = playthrough.currentScene.imageUrl;
    backgroundElement.hidden = false;
    sceneElement.innerHTML = renderPlayerScene(playthrough.currentScene);

    typeSceneText(
      sceneElement.querySelector(".player-scene-text"),
      playthrough.currentScene.body ?? "",
      sceneElement.querySelector(".player-scene-options"),
      playerViewElement,
    );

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
    clearSceneTimers();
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

  function clearSceneTimers() {
    if (typingInterval !== null) {
      window.clearInterval(typingInterval);
      typingInterval = null;
    }
    if (optionsTimeout !== null) {
      window.clearTimeout(optionsTimeout);
      optionsTimeout = null;
    }
  }

  function typeSceneText(textElement, text, optionsElement, playerViewElement) {
    const characters = Array.from(text);
    let visibleCharacterCount = 0;
    let isTyping = true;

    const finishTyping = () => {
      if (!isTyping) {
        return;
      }

      isTyping = false;
      if (typingInterval !== null) {
        window.clearInterval(typingInterval);
        typingInterval = null;
      }
      textElement.textContent = text;
      textElement.classList.remove("is-typing");
      playerViewElement.classList.remove("is-typing");
      playerViewElement.removeEventListener("click", revealAll);

      if (optionsElement) {
        optionsTimeout = window.setTimeout(() => {
          optionsElement.hidden = false;
          optionsTimeout = null;
        }, OPTIONS_REVEAL_DELAY_MS);
      }
    };

    function revealAll() {
      finishTyping();
    }

    textElement.textContent = "";
    textElement.classList.add("is-typing");
    playerViewElement.classList.add("is-typing");
    playerViewElement.addEventListener("click", revealAll);

    if (
      characters.length === 0 ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      finishTyping();
      return;
    }

    typingInterval = window.setInterval(() => {
      visibleCharacterCount += 1;
      textElement.textContent = characters
        .slice(0, visibleCharacterCount)
        .join("");
      if (visibleCharacterCount >= characters.length) {
        finishTyping();
      }
    }, TYPEWRITER_INTERVAL_MS);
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
          ? `<div class="player-scene-options" hidden>
              <section class="player-ending" role="status">
                <h3>${escapeHtml(scene.endingType || "The End")}</h3>
                <button type="button" class="play-again-btn">Play Again</button>
              </section>
            </div>`
          : choices.length > 0
            ? `<div class="player-scene-options" hidden>
                <div class="player-choices">
                  ${choices
                    .map(
                      (choice) => `
                        <button type="button" class="player-choice-btn" data-choice-id="${choice.id}">
                          ${escapeHtml(choice.label)}
                        </button>
                      `,
                    )
                    .join("")}
                </div>
              </div>`
            : `<div class="player-scene-options" hidden>
                <p>No choices are available from this scene.</p>
              </div>`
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
