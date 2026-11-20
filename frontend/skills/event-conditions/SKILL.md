# RPG event conditions and variables

Use this skill for existing NPC event conditions and variable rows in a Standard project. Confirm the open project and resolve the exact map, event, and node before proposing an edit.

1. Use `capability.search` to find `official-rpg.events.read`, `.edit`, and `.validate`, and the corresponding `official-rpg.variables` tools if needed. Use `capability.describe` and `capability.invoke` with the available version and current schema handle. If a capability is outside the current scope, report that rather than guessing a call.
2. Read the event and choose an existing `if` node. Read variable rows to confirm the exact variable name, then apply the condition with the event revision. The event edit persists the event document; it does not save in-memory database changes.
3. Validate the changed event and report the revision and persistence from the operation receipt. Read `references/condition-edit.md` for field and validation details.

These tools do not create or place events, create nodes, rewire branches, or create, delete, or change the schema of variable rows. Validation does not run a game or verify generated Godot artifacts.
