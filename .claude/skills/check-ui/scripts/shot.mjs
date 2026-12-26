// Screenshots a page in headless Chrome and reports horizontal overflow and console errors.
//
//   node shot.mjs <url> <out.png> [--width 1280] [--height 800] [--full] [--dark] [--wait 1500] [--eval "js"]
//
// --full captures the whole page, --dark switches <html> to the dark theme, and --eval runs
// JavaScript in the page before the capture (e.g. a click) and prints its result.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";

const { positionals, values: options } = parseArgs({
  allowPositionals: true,
  options: {
    width: { type: "string", default: "1280" },
    height: { type: "string", default: "800" },
    wait: { type: "string", default: "1500" },
    full: { type: "boolean", default: false },
    dark: { type: "boolean", default: false },
    eval: { type: "string" },
  },
});
const [url, out] = positionals;
if (!url || !out) {
  console.error('Usage: node shot.mjs <url> <out.png> [--width 1280] [--height 800] [--full] [--dark] [--wait 1500] [--eval "js"]');
  process.exit(1);
}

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
  let onLoad;
  const loaded = new Promise((resolve) => (onLoad = resolve));
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    } else if (message.method === "Page.loadEventFired") onLoad();
    else if (message.method === "Runtime.exceptionThrown") {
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
  // An exact width: --window-size can't go below about 500px, which cuts off phone layouts.
  const resize = (height) =>
    send("Emulation.setDeviceMetricsOverride", { width: Number(options.width), height, deviceScaleFactor: 1, mobile: false });

  await send("Page.enable");
  await send("Runtime.enable");
  await resize(Number(options.height));
  const { errorText } = await Promise.race([
    send("Page.navigate", { url }).then(async (result) => {
      if (!result.errorText) await loaded;
      return result;
    }),
    sleep(60_000).then(() => {
      throw new Error("The page took over 60 seconds to load. Check the server's output.");
    }),
  ]);
  if (errorText) throw new Error(`${url}: ${errorText}`);
  await sleep(Number(options.wait));

  if (options.dark) await evaluate(`document.documentElement.classList.remove("light"); document.documentElement.classList.add("dark")`);
  if (options.eval) {
    console.log("eval:", await evaluate(options.eval));
    await sleep(500);
  }
  if (options.full) {
    // Scrolls through first, since images below the fold load only once they come into view.
    await evaluate(`(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight) {
        scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
      scrollTo(0, 0);
    })()`);
    // A taller viewport instead of captureBeyondViewport, which restarts Recharts' animations.
    await resize(await evaluate("document.documentElement.scrollHeight"));
    await sleep(1500);
  }

  const page = await evaluate(`({
    url: location.href,
    title: document.title,
    overflow: document.documentElement.scrollWidth - innerWidth,
    widest: [...document.querySelectorAll("body *")]
      .filter((element) => element.getBoundingClientRect().right > innerWidth + 1)
      .slice(0, 5)
      .map((element) => element.tagName.toLowerCase() + "." + String(element.getAttribute("class") ?? "").slice(0, 80)),
  })`);
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(out, Buffer.from(data, "base64"));

  console.log(`${page.title} (${page.url}) -> ${out}`);
  if (page.overflow > 0) console.log(`Horizontal overflow: ${page.overflow}px`, page.widest);
  else console.log("No horizontal overflow");
  console.log(errors.length ? `Console errors:\n- ${errors.join("\n- ")}` : "No console errors");
} finally {
  if (send) send("Browser.close").catch(() => {});
  else chrome.kill();
  await Promise.race([exited, sleep(5000).then(() => chrome.kill())]);
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
process.exit(0);
