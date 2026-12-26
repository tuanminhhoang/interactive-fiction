## Setup (from a clean clone)

1. Install dependencies:
   ```bash
   npm install

   cp .env.example .env

   npm run setup

   npm start
   ```

## Tests

Run the test suite with:

```bash
npm test
```

The test command generates the Prisma client, creates a temporary SQLite
database, applies all migrations, and runs Node's built-in test runner. It
removes the temporary database afterward and does not use `dev.db`.

## Story and play rules

- New stories start as drafts. Publishing validates the story graph; a story
  needs a start scene, every scene must be reachable from it, and every
  non-ending scene must have an outgoing choice.
- Choices can only connect scenes in the same story. Invalid request data,
  including a cross-story choice, returns `400 Bad Request`.
- A playthrough starts at the story's `startSceneId`. A move is accepted only
  when its choice leaves the playthrough's current scene and stays within the
  same story. An illegal move returns `409 Conflict` and does not change the
  current scene.
- Deleting a story cascades to its scenes and playthroughs. Deleting its
  selected start scene sets `startSceneId` to `null`.
- Deleting a scene cascades to choices that leave it. It is restricted while
  any choice points to it or a playthrough is currently on it; the API returns
  `409 Conflict` and keeps the scene.

The `400` versus `409` distinction is intentional: `400` means the request
data or requested relationship is invalid; `409` means the request conflicts
with the current story or playthrough state. These delete behaviors are also
defined by the Prisma relations in `prisma/schema.prisma`.
