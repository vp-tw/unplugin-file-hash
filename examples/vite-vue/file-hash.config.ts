import { defineConfig } from "@vp-tw/unplugin-file-hash/config";

export default defineConfig({
  root: ".",
  salt: "example-vite-vue",
  length: 10,
});
