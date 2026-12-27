# Project Contributions — Tuan Minh Hoang

This summary is based on Git commit authorship. Uncommitted changes are not
attributed to an individual.

## Contributions

- Built core story-management functionality: story and scene APIs, story
  creation/listing, the hash router, and the story editor.
- Added scene background-image URLs, including database support, editing,
  display in the player, and migration for existing scenes.
- Fixed story and scene numbering, and automatically assigned the first scene
  as a story's start scene.
- Implemented story publication validation for missing start scenes,
  unreachable scenes, dead ends, and invalid choice targets, with validation
  feedback in the editor.
- Added custom ending labels, such as “Good ending” and “Secret ending,” to
  ending scenes.
- Created the entrance menu and separated the play and story-management flows.
- Added and updated automated tests for these features.

## Partner Contributions

Partner-authored commits added the visual theme, choice editing and playthrough
flows, replay support, story-list filtering and pagination, and isolated
database testing.
