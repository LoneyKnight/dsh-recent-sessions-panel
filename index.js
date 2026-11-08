/**
 * Host half of the Recent Sessions bundle.
 *
 * The delivered capability lives in the browser: `client.js` registers one
 * `sidebar.footer.action` entry that renders the persistent, collapsible
 * recent-sessions section. This Host row registers nothing model-facing; it
 * exists so the bundle (and therefore the Client module) is part of the profile.
 */
export function apply() {}
