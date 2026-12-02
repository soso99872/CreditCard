// Astro 只負責攻略中心（/guide/**）；產出放 .astro-out/，由 scripts/build-public.mjs 合進 dist/。
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "static",
  compressHTML: false,
  outDir: ".astro-out",
  trailingSlash: "always",
  build: { format: "directory" },
  devToolbar: { enabled: false },
});
