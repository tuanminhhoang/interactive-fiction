const routes = [
  { pattern: /^\/?$/, name: "home" },
  { pattern: /^\/play$/, name: "play-list" },
  { pattern: /^\/manage$/, name: "manage-list" },
  { pattern: /^\/stories\/(\d+)\/edit$/, name: "story-editor" },
  { pattern: /^\/stories\/(\d+)\/play$/, name: "story-player" },
];

export function parseHashRoute(hash = window.location.hash) {
  const path = hash.replace(/^#/, "") || "/";
  for (const route of routes) {
    const match = path.match(route.pattern);
    if (match) {
      return {
        name: route.name,
        params: { id: match[1] ? Number(match[1]) : null },
      };
    }
  }
  return { name: "home", params: { id: null } };
}

export function createRouter({ container, handlers, onRouteChange }) {
  async function render() {
    const route = parseHashRoute();
    const handler = handlers[route.name] ?? handlers.home;
    onRouteChange?.(route);
    await handler(container, route.params);
  }

  function start() {
    window.addEventListener("hashchange", render);
    render();
  }

  function stop() {
    window.removeEventListener("hashchange", render);
  }

  return { start, stop, render };
}