// Retakes the user manual's screenshots with the dev server on http://localhost:3000 running.
//
//   node .claude/skills/update-user-manual/user-manual/capture.mjs [name ...]
//
// Without names, it takes all of them. Each shot opens a screen of sample-page.tsx, runs its steps,
// and saves images/<name>.png. `clip` crops it to an element.
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const folder = path.dirname(fileURLToPath(import.meta.url));
const route = path.join(folder, "../../../../src/app/ui-check");

const phone = { width: 390, height: 844 };
const desktop = { width: 1280, height: 800 };
const tall = { width: 1280, height: 960 };
const dialog = "[role=dialog]";
const button = (label) => `[...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent).trim().startsWith("${label}")).click()`;
const typeIn = (selector, text) => `const field = document.querySelector("${selector}"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, "${text}"); field.dispatchEvent(new Event("input", { bubbles: true }))`;
// Radix tabs react to mousedown, not click.
const tab = (label) => `[...document.querySelectorAll("[role=tab]")].find((t) => t.textContent.includes("${label}")).dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))`;
const card = (title) => `[...document.querySelectorAll("[data-slot=card]")].find((c) => c.textContent.startsWith("${title}"))`;
const prefill = encodeURIComponent(JSON.stringify({ date: "2027-01-09", purpose: "Basketball practice", startTime: "16:00", durationHours: 2 }));
const SHOTS = {
  menu: { path: "/", steps: [button("Open menu")], ...phone },
  verify: { path: "verify", ...phone },
  sidebar: { path: "home", steps: [button("Toggle sidebar")], ...phone },
  clearance: { path: "documents&dialog=clearance-request", ...phone },
  gcash: { path: "documents&dialog=clearance-request", steps: [`for (const e of document.querySelectorAll("${dialog}, ${dialog} *")) if (/auto|scroll/.test(getComputedStyle(e).overflowY)) e.scrollTop = 9999`], ...phone },
  "request-info": { path: "documents&view=12", ...phone },
  "complaint-form": { path: "complaint&dialog=report-complaint", wait: 5000, ...phone },
  "court-form": { path: `court&dialog=court-reservation&prefill=${prefill}`, ...phone },
  "ayuda-info": { path: "ayuda&view=3", ...phone },
  notifications: { path: "notifications", ...phone },
  assistant: { path: "home", steps: [button("Open AI Assistant"), button("Show example")], ...phone },

  "admin-home": { path: "admin-home", ...desktop },
  "admin-documents": { path: "admin-documents", ...desktop },
  "admin-walk-in": { path: "admin-documents&dialog=encode-walk-in-request", wait: 4000, steps: [typeIn("#walk-in-search", "cruz")], clip: dialog, ...desktop },
  "admin-status": { path: "admin-documents&view=31", steps: [tab("Set Status")], clip: dialog, ...desktop },
  "admin-payment": { path: "admin-documents&view=31", clip: dialog, ...desktop },
  "admin-complaint": { path: "admin-complaint", ...desktop },
  "admin-court": { path: "admin-court", ...desktop },
  "admin-businesses": { path: "admin-businesses", ...desktop },
  "admin-ayuda": { path: "admin-ayuda", ...tall },
  "admin-release": { path: "admin-ayuda", steps: [button("Release")], clip: dialog, ...desktop },
  "admin-news-form": { path: "admin-news", steps: [button("Create News")], clip: dialog, ...desktop },
  "admin-users": { path: "admin-users", ...desktop },
  "admin-pricing": { path: "admin-settings", clipTo: card("Document Pricing"), ...desktop },
  "admin-rbim": { path: "admin-settings", clipTo: card("Registry of Barangay"), ...desktop },
  "admin-analytics": { path: "admin-analytics", wait: 4000, ...tall },
  "admin-audit": { path: "admin-audit", ...desktop },
};

const chromePath = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((file) => file && existsSync(file));
if (!chromePath) throw new Error("Chrome wasn't found. Set CHROME_PATH.");

// Its own profile, so it never touches the browser the user has open.
const profile = mkdtempSync(path.join(tmpdir(), "check-ui-"));
const chrome = spawn(
  chromePath,
  ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "about:blank"],
  { stdio: "ignore" }
);
const exited = new Promise((resolve) => chrome.once("exit", resolve));
let send;

try {
  cpSync(path.join(folder, "sample-page.tsx"), path.join(route, "page.tsx"));
  const portFile = path.join(profile, "DevToolsActivePort");
  for (let i = 0; !existsSync(portFile) || !readFileSync(portFile, "utf8").includes("\n"); i++) {
    if (i > 100) throw new Error("Chrome didn't start.");
    await sleep(100);
  }
  const port = readFileSync(portFile, "utf8").split("\n")[0];
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const socket = new WebSocket(targets.find((target) => target.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error("Couldn't connect to Chrome."));
  });

  const pending = new Map();
  const errors = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    } else if (message.method === "Runtime.exceptionThrown") {
      const { exception, text } = message.params.exceptionDetails;
      errors.push(exception?.description ?? text);
    } else if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
      errors.push(message.params.args.map((arg) => arg.value ?? arg.description).join(" "));
    }
  };
  let nextId = 0;
  send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      pending.set(++nextId, { resolve, reject });
      socket.send(JSON.stringify({ id: nextId, method, params }));
    });
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  await send("Page.enable");
  await send("Runtime.enable");
  const names = process.argv.slice(2);
  for (const [name, shot] of Object.entries(SHOTS)) {
    if (names.length && !names.includes(name)) continue;
    errors.length = 0;
    // Twice the pixels, so it's sharp in print.
    await send("Emulation.setDeviceMetricsOverride", { width: shot.width, height: shot.height, deviceScaleFactor: 2, mobile: false });
    await send("Page.navigate", { url: shot.path === "/" ? "http://localhost:3000/" : `http://localhost:3000/ui-check?screen=${shot.path}` });
    for (let i = 0; i < 80; i++) {
      await sleep(500);
      // The dev server can answer "Page not found" until it notices the temporary route.
      if (await evaluate(`document.title.includes("404") || document.body.innerText.includes("Page not found")`).catch(() => false)) {
        await send("Page.reload");
        continue;
      }
      if (await evaluate(`document.readyState === "complete" && !!document.querySelector("main") && !document.querySelector("[data-slot=skeleton]")`).catch(() => false)) break;
    }
    await sleep(shot.wait ?? 1500);
    for (const step of shot.steps ?? []) {
      await evaluate(`{ ${step} }`).catch((error) => console.log(`${name}: ${error.message.split("\n")[0]}`));
      await sleep(900);
    }
    const target = shot.clipTo ?? (shot.clip && `document.querySelector("${shot.clip}")`);
    // The avatar comes from Clerk, which has no user here, so it's drawn instead. The dev tools' badge is removed.
    await evaluate(`{
      document.querySelectorAll("nextjs-portal").forEach((e) => e.remove());
      for (const [name, initials] of [["Juan Dela Cruz", "JD"], ["Maria Santos", "MS"]]) {
        const label = [...document.querySelectorAll("[data-slot=sidebar-footer] p")].find((p) => p.textContent === name);
        label?.parentElement.insertAdjacentHTML("beforebegin", '<span style="display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#fff;color:#2d539f;font-size:11px;font-weight:700">' + initials + "</span>");
      }
      ${shot.clipTo ? `document.querySelector("[aria-label='Open AI Assistant']").remove();` : ""}
      ${target ? `${target}.scrollIntoView({ block: "start" });` : ""}
    }`);
    await sleep(300);
    const clip = target
      ? await evaluate(`(() => { const r = ${target}.getBoundingClientRect(); return { x: r.x, y: Math.max(r.y, 0), width: r.width, height: Math.min(r.bottom, innerHeight) - Math.max(r.y, 0), scale: 1 }; })()`)
      : undefined;
    const { data } = await send("Page.captureScreenshot", { format: "png", clip });
    writeFileSync(path.join(folder, "images", `${name}.png`), Buffer.from(data, "base64"));
    console.log(name, errors.length ? errors.map((error) => String(error).slice(0, 160)) : "");
  }
} finally {
  rmSync(route, { recursive: true, force: true });
  if (send) send("Browser.close").catch(() => {});
  else chrome.kill();
  await Promise.race([exited, sleep(5000).then(() => chrome.kill())]);
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
process.exit(0);
