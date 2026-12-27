import { createRouter } from "./router.js";
import { renderLandingPage, renderStoryList } from "./views/storyList.js";
import { renderStoryEditor } from "./views/storyEditor.js";
import { renderPlayerView } from "./views/player.js";

const appEl = document.querySelector("#app");

const router = createRouter({
  container: appEl,
  handlers: {
    home: (el) => renderLandingPage(el),
    "play-list": (el) => renderStoryList(el, "play"),
    "manage-list": (el) => renderStoryList(el, "manage"),
    "story-editor": (el, { id }) => renderStoryEditor(el, id),
    "story-player": (el, { id }) => renderPlayerView(el, id),
  },
});

router.start();