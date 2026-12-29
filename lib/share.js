import { CHECK_PATH } from './base.js';

// The id of a saved check: a long random value nobody can guess.
export const scanId = (value) => (typeof value === 'string' && /^[\w-]{20,64}$/.test(value) ? value : '');

// The link to a saved result. Anyone who has it sees the free summary, without signing in.
// The website is in it only so that people can read what the link is about: the id decides what opens.
export const resultPath = (id, host) => `${CHECK_PATH}?site=${encodeURIComponent(host)}&report=${encodeURIComponent(id)}`;
