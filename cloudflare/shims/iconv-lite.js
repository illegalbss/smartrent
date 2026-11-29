// Workers shim for iconv-lite (cloudflare branch only).
//
// iconv-lite's package.json tells bundlers to leave out its Node-only
// "streams" and "extend-node" files, and Cloudflare's bundler does. But
// iconv-lite still calls them when it sees it is on Node (process.versions.node,
// which Cloudflare's Node compatibility sets), and crashes. Express only needs
// plain text decoding, so load iconv-lite with that Node check hidden.
const realVersions = process.versions;
let hidden = false;
try {
  process.versions = { ...realVersions, node: undefined };
  hidden = process.versions.node === undefined;
} catch {
  hidden = false;
}

// Required by file path (not "iconv-lite") so the alias doesn't loop.
module.exports = require("../../server/node_modules/iconv-lite/lib/index.js");

if (hidden) process.versions = realVersions;
