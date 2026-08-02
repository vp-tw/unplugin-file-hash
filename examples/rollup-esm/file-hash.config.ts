import { defineConfig } from "@vp-tw/unplugin-file-hash/config";

export default defineConfig({
  root: ".",
  salt: "example-config",
  length: 10,
  rules: [{ include: "src/rule/**", salt: "example-rule", length: 12 }],
});
