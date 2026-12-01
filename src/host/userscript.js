import { createHost } from './host.js';

// Boot only: the wiring lives in host.js so tests can exercise it without
// touching the real window or script-manager APIs.
const host = createHost();
host.start();
