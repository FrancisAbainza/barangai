import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

// next-themes 0.4.6 renders its anti-flash script as a React node on both the
// server and client. React 19.2 warns when that script is rendered client-side.
// Keep the server-rendered script (it applies the theme before first paint), but
// make the component return null during client renders. Upstream fix: PR #386.
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const scriptPattern = "=>{let p=JSON.stringify([";
const clientGuard = '=>{if(typeof window!=="undefined")return null;let p=JSON.stringify([';

for (const file of ["dist/index.mjs", "dist/index.js"]) {
  const packageFile = path.join(projectRoot, "node_modules", "next-themes", file);
  const contents = await readFile(packageFile, "utf8");
  if (contents.includes(clientGuard)) continue;
  if (!contents.includes(scriptPattern)) {
    throw new Error(`Could not apply the React 19 script fix to ${packageFile}; next-themes may have changed.`);
  }
  await writeFile(packageFile, contents.replace(scriptPattern, clientGuard));
}
