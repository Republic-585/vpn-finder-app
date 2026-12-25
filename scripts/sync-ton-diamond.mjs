import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { build } from "esbuild";

const SDK_REF = "1a9f48703402ce6e35af0b5097dac916664b7408";
const SDK_ROOT = "https://raw.githubusercontent.com/ton-connect/sdk/" + SDK_REF + "/packages/ui/";
const ROOT = process.cwd();
const BUILD_DIR = join(ROOT, ".ton-diamond-build");
const MODEL_DIR = join(ROOT, "assets/models/ton-diamond/v1");
const OUTPUT = join(ROOT, "assets/js/ton-diamond-local.js");
const FILES = ["vertices", "main", "small", "frames", "planes", "anchors", "widths", "facetProjection", "camera"];
const EXPECTED_BYTES = {
  frames: (1440 + 1) * 42 * 4,
  planes: 17 * 4 * 4,
  anchors: 8 * 2 * 4 * 4,
  widths: 91 * 4,
  facetProjection: 4 * 4,
  camera: 3 * 4
};
const SOURCES = [
  "src/app/components/diamond/renderer.ts",
  "src/app/components/diamond/scene.ts",
  "src/app/components/diamond/math.ts",
  "src/app/components/diamond/performance.ts",
  "src/app/components/diamond/shaders/diamondFragment.glsl",
  "src/app/components/diamond/shaders/diamondVertex.glsl",
  "src/app/components/diamond/shaders/sparkleFragment.glsl",
  "src/app/components/diamond/shaders/sparkleVertex.glsl"
];

async function fetchBytes(url) {
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) throw new Error("HTTP " + response.status + " while fetching " + url);
  return Buffer.from(await response.arrayBuffer());
}

async function save(url, path, expectedBytes) {
  const bytes = await fetchBytes(url);
  if (!bytes.length) throw new Error("Empty response: " + url);
  if (expectedBytes && bytes.length !== expectedBytes) {
    throw new Error("Unexpected size for " + url + ": " + bytes.length + " bytes; expected " + expectedBytes);
  }
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes);
  return bytes.length;
}

for (const name of FILES) {
  const size = await save("https://s.ton-connect.io/diamond/v1/" + name + ".bin", join(MODEL_DIR, name + ".bin"), EXPECTED_BYTES[name]);
  if (size % 4 !== 0) throw new Error(name + ".bin is not a Float32Array payload");
  console.log("Model file", name + ".bin", size, "bytes");
}

await save("https://raw.githubusercontent.com/ton-connect/sdk/" + SDK_REF + "/packages/ui/src/app/components/diamond/diamond.webp", join(ROOT, "assets/models/ton-diamond/diamond.webp"));
const sourceRoot = join(BUILD_DIR, "src/app/components/diamond");
for (const source of SOURCES) {
  const text = (await fetchBytes(SDK_ROOT + source)).toString("utf8");
  const destination = join(BUILD_DIR, source);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, text);
}

const rendererPath = join(sourceRoot, "renderer.ts");
let renderer = await readFile(rendererPath, "utf8");
renderer = renderer.replace("import { diamondCanvasClass } from './style';", "const diamondCanvasClass = 'rating-diamond-canvas';");
if (renderer.includes("from './style'")) throw new Error("Could not isolate TON Connect renderer from SolidJS styling");
await writeFile(rendererPath, renderer);

const scenePath = join(sourceRoot, "scene.ts");
let scene = await readFile(scenePath, "utf8");
scene = scene.replace("import { DIAMOND_MODEL_URL } from 'src/app/env/DIAMOND';", "const DIAMOND_MODEL_URL = new URL('./assets/models/ton-diamond/v1/', document.baseURI).href;");
if (scene.includes("src/app/env/DIAMOND")) throw new Error("Could not redirect model requests to local Finder assets");
await writeFile(scenePath, scene);

const performancePath = join(sourceRoot, "performance.ts");
let performance = await readFile(performancePath, "utf8");
performance = performance.replace("import { logDebug } from 'src/app/utils/log';", "const logDebug = (...args: unknown[]) => console.warn('[Finder TON diamond]', ...args);");
if (performance.includes("src/app/utils/log")) throw new Error("Could not isolate renderer performance module");
await writeFile(performancePath, performance);

const entryPath = join(BUILD_DIR, "entry.ts");
await writeFile(entryPath, "import { attachDiamond } from \"./src/app/components/diamond/renderer\";\n\nlet mountedStage: HTMLElement | null = null;\nlet mountedSize = 0;\n\nfunction getStage(): HTMLElement | null {\n  return document.querySelector(\"#screen-compare.active .rating-diamond-stage\");\n}\n\nfunction fadeStill(stage: HTMLElement): void {\n  const still = stage.querySelector<HTMLElement>(".rating-diamond");\n  if (!still) return;\n  still.style.transition = "opacity 200ms linear";\n  still.style.opacity = "0";\n  window.setTimeout(() => still.remove(), 220);\n}\n\nfunction mount(force = false): void {\n  const stage = getStage();\n  if (!stage) return;\n  const existing = stage.querySelector(\"canvas.rating-diamond-canvas\");\n  if (existing && !force) {\n    mountedStage = stage;\n    return;\n  }\n  const size = Math.min(Math.round(window.innerWidth * 0.66), 230);\n  if (mountedStage === stage && mountedSize === size && !force) return;\n  mountedStage = stage;\n  mountedSize = size;\n  attachDiamond(stage, { size, pressScale: 1.7 }, {\n    onFirstFrame: () => { stage.querySelector(\".rating-diamond\")?.remove(); },\n    onError: () => console.warn(\"[VPN Finder] Original TON Connect WebGL diamond could not be initialized.\"),\n    onDetach: () => {}\n  });\n  if (getIsDiamondDrawn()) fadeStill(stage);\n}\n\nfunction park(): void {\n  document.querySelector(\"#screen-compare .rating-diamond-stage canvas.rating-diamond-canvas\")?.remove();\n  mountedStage = null;\n}\n\nwindow.mountFinderTonDiamond = () => mount();\nwindow.parkFinderTonDiamond = park;\n\nconst screen = document.getElementById(\"screen-compare\");\nif (screen) {\n  new MutationObserver(() => {\n    if (screen.classList.contains(\"active\")) mount();\n    else park();\n  }).observe(screen, { attributes: true, attributeFilter: [\"class\"] });\n}\nwindow.addEventListener(\"resize\", () => { if (getStage()) mount(true); }, { passive: true });\n");

await save("https://raw.githubusercontent.com/ton-connect/sdk/" + SDK_REF + "/packages/ui/LICENSE", join(ROOT, "assets/models/ton-diamond/LICENSE"));
await writeFile(join(ROOT, "assets/models/ton-diamond/NOTICE.md"),
  "The 3D diamond renderer, shaders, still image, and model data in this directory are adapted from TON Connect SDK.\n" +
  "Upstream: https://github.com/ton-connect/sdk/tree/" + SDK_REF + "/packages/ui/src/app/components/diamond\n" +
  "Upstream revision: " + SDK_REF + "\nLicense: Apache License 2.0; see LICENSE in this directory.\n"
);

await build({
  entryPoints: [entryPath], bundle: true, format: "iife", platform: "browser",
  target: ["es2020"], outfile: OUTPUT, minify: true, legalComments: "none",
  loader: { ".glsl": "text" },
  plugins: [{
    name: "ton-connect-glsl-raw",
    setup(builder) {
      builder.onResolve({ filter: /\?raw$/ }, args => ({ path: join(args.resolveDir, args.path.slice(0, -4)) }));
    }
  }]
});
console.log("Built local TON Connect diamond renderer:", OUTPUT);
