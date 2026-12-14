// The archetype keys and their check come from the domain (the quiz that decides them lives there).
// The persisted value (DB, session, localStorage) is the key, never the display name, so it can
// be matched directly against Opening.styleTags.
export { isStyleArchetype, type StyleArchetype } from '@chess-openings/domain'
