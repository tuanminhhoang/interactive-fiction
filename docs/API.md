# API contract

All API routes use JSON. IDs in paths and query parameters are decimal integers.
The server validates request data; clients must not be trusted to enforce story
or playthrough rules.

## Common responses

Errors use this shape:

```json
{ "error": "A readable explanation." }
```

An invalid publication includes the scenes that need attention:

```json
{
  "error": "This story cannot be published.",
  "details": {
    "unreachable": [{ "id": 9, "title": "The attic" }],
    "deadEnds": [{ "id": 4, "title": "The cellar" }]
  }
}
```

`unreachable` and `deadEnds` are arrays of `{ "id", "title" }` objects.
`deadEnds` contains scenes with no outgoing choices that are not marked as
endings. A story also cannot be published without a start scene.

DELETE routes return `204 No Content` with an empty body.

## Stories

### `GET /api/stories`

Optional query parameters:

| Parameter | Meaning |
| --- | --- |
| `published` | Filter by `true` or `false`. |
| `q` | Search story titles and summaries. |
| `page` | 1-based page number; defaults to `1`. |
| `perPage` | Results per page; defaults to `10`, maximum `100`. |

`published` must be `true` or `false`. `q` searches story titles and summaries.
Invalid pagination values or filters return `400`.

`200` response:

```json
{
  "items": [
    {
      "id": 1,
      "title": "Night at the Lighthouse",
      "summary": "A branching story.",
      "published": false,
      "startSceneId": 1
    }
  ],
  "pagination": {
    "page": 1,
    "perPage": 10,
    "totalItems": 1,
    "totalPages": 1
  }
}
```

### `POST /api/stories`

Request:

```json
{ "title": "Night at the Lighthouse", "summary": "A branching story." }
```

`title` is required; `summary` is optional.
Returns `201 Created` with the created story object.

### `GET /api/stories/:id`

Returns `200` with the story and its scenes, or `404` if it does not exist.

### `PATCH /api/stories/:id`

Accepts one or more of `title`, `summary`, and `startSceneId`. Set
`startSceneId` to `null` to unset it. A non-null start scene must belong to this
story. Returns `200` with the updated story, or `400` for invalid input.

### `POST /api/stories/:id/publish`

Returns `200` with the updated story when valid. Returns `409` with the
publication error shape above if the start scene is missing, any scene is
unreachable, or any non-ending scene has no outgoing choices.

### `DELETE /api/stories/:id`

Returns `204`, or `404` if the story does not exist.

## Scenes

### `GET /api/stories/:id/scenes`

Returns `200` with the story's scenes, or `404` if the story does not exist.

### `POST /api/stories/:id/scenes`

Request:

```json
{ "title": "The cellar", "body": "It is dark.", "isEnding": false }
```

`title` and `body` are required; `isEnding` defaults to `false`.
Returns `201 Created` with the scene.

### `GET /api/scenes/:id`

Returns `200` with the scene and its outgoing choices, or `404`.

### `PATCH /api/scenes/:id`

Accepts one or more of `title`, `body`, and `isEnding`. Returns `200` with the
updated scene, `400` for invalid input, or `404` if it does not exist.

### `DELETE /api/scenes/:id`

Returns `204`, or `404`. Deleting a scene referenced by an incoming choice or
an active playthrough is rejected with `409`; the response explains the
conflict and the scene is not deleted. Choices leaving a successfully deleted
scene are removed by the database cascade.

## Choices

### `POST /api/scenes/:id/choices`

The scene in the path is the source scene.

Request:

```json
{ "label": "Light a match", "toSceneId": 12 }
```

Returns `201 Created` with the choice. Returns `400` if the destination scene
belongs to another story, and `404` if the source or destination scene does not
exist.

### `PATCH /api/choices/:id`

Accepts one or both of `label` and `toSceneId`. A destination in another story
returns `400`. Returns `200` with the updated choice, or `404`.

### `DELETE /api/choices/:id`

Returns `204`, or `404`.

## Playthroughs

### `POST /api/plays`

Request:

```json
{ "storyId": 1 }
```

Creates a playthrough on the story's start scene. Returns `201 Created` with
the playthrough and current scene (including its outgoing choices), or `400`
with `{ "error": "Story has no start scene." }` if the story has no start scene.

### `GET /api/plays/:id`

Returns `200` with the playthrough, current scene, and choices available from
that scene, or `404` if the playthrough does not exist.

### `POST /api/plays/:id/choices`

Request:

```json
{ "choiceId": 42 }
```

The server checks the playthrough's stored current scene. Returns `200` with
the advanced playthrough and new current scene when the choice leaves that
scene. Returns `409` if the choice leaves a different scene or belongs to a
different story; a rejected move must not change the playthrough.

## Status code summary

| Status | Use |
| --- | --- |
| `200` | Successful read or update. |
| `201` | Successful creation. |
| `204` | Successful deletion; no response body. |
| `400` | Invalid input or a choice that targets a scene in another story. |
| `404` | Missing resource or route. |
| `409` | Illegal playthrough move, invalid publication, or uniqueness conflict. |
| `500` | Unexpected server error. |
