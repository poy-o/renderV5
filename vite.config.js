import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function readWasmBase64() {
  const wasmPath = path.resolve(__dirname, "public/init.wasm");
  if (!fs.existsSync(wasmPath)) {
    throw new Error(
      `[r5]: Missing ${wasmPath}. Run "npm run asbuild:release" before building the library.`
    );
  }
  return fs.readFileSync(wasmPath).toString("base64");
}

export default defineConfig(({ command }) => {
  const isBuild = command === "build";

  return {
    server: { port: 1420 },
    publicDir: isBuild ? false : "public",
    esbuild: isBuild ? { keepNames: true } : undefined,
    define: isBuild
      ? { __RENDERV5_WASM_B64__: JSON.stringify(readWasmBase64()) }
      : {},
    build: {
      lib: {
        entry: path.resolve(__dirname, "src/index.js"),
        name: "RenderV5",
        formats: ["es"],
        fileName: () => "renderv5.js",
      },
      sourcemap: true,
      outDir: "dist",
      emptyOutDir: true,
    },
  };
});
