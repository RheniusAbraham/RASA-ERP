// Fails when a raw colour (hex, rgb(), hsl(), white, black) is used outside the theme tokens, because it would not
// follow dark mode. Use a token from the top of src/app/globals.css instead (var(--card-bg), var(--primary), ...).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../src", import.meta.url));
// self-contained illustrations and animated accent colours that look right on any background
const ALLOWED = ["components/fleet/TyreLayoutDiagram.tsx", "components/ui/SlideToConfirm.tsx"];
const RAW = /#[0-9a-fA-F]{3,8}\b|\brgba?\((?!\s*var\()|\bhsla?\(|(?<![\w-])(?:white|black)(?![\w-])(?!\s*-)/;

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(css|tsx|ts)$/.test(name)) files.push(path);
  }
})(root);

let bad = 0;
for (const file of files) {
  const rel = relative(root, file).replaceAll("\\", "/");
  if (ALLOWED.includes(rel)) continue;
  let inTokens = false;
  readFileSync(file, "utf8").split(/\r?\n/).forEach((line, i) => {
    if (rel === "app/globals.css") {
      if (/^:root(\[data-theme="dark"\])?\s*\{/.test(line)) inTokens = true;
      else if (inTokens && /^\}/.test(line)) inTokens = false;
      if (inTokens) return;
    }
    const code = line.replace(/\/\*.*?\*\//g, "").replace(/white-space|rgb\(var\(--[\w-]+\)[^)]*\)/g, "");
    if (RAW.test(code)) {
      bad++;
      console.error(`${rel}:${i + 1}: raw colour, use a theme token: ${line.trim().slice(0, 90)}`);
    }
  });
}
if (bad) {
  console.error(`\n${bad} raw colour(s). Add a token in globals.css (light + dark) and use var(--name).`);
  process.exit(1);
}
console.log("check:colors OK, no raw colours outside the theme tokens");
