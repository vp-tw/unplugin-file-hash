import FileHash from "@vp-tw/unplugin-file-hash/rollup";

export default {
  input: "src/entry.ts",
  plugins: [FileHash()],
  output: { dir: "dist", format: "es", entryFileNames: "index.mjs" },
};
