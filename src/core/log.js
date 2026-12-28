// Adapted from cmliu/edgetunnel on 2026-12-28. See LICENSE and README.upstream.md.

let debug = false;
function setDebug(value) {
  debug = value;
}
function log(...args) {
  if (debug) console.log(...args);
}

export { log, setDebug };
