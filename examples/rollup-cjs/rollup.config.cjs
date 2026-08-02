const FileHash = require("@vp-tw/unplugin-file-hash/rollup");

module.exports = {
  input: "src/entry.ts",
  plugins: [FileHash()],
  output: { dir: "dist", format: "cjs", entryFileNames: "index.cjs" },
};
