---
name: check-ui
description: Screenshot and test this app's pages in headless Chrome to confirm a UI change works, at phone and desktop widths, in light and dark mode. Use after changing a component, page or styles, or when asked to check, screenshot or debug how something looks. Covers portal pages behind the Clerk sign-in, charts, drag and drop, stale dev CSS and phone notifications.
---

# Check the UI

## Take a screenshot

1. Use the dev server on http://localhost:3000 if it's running. The user often has one open, so check before starting another, and never stop one you didn't start.
2. Run the script. Save screenshots outside the repo, in the session's temporary folder.

```bash
node .claude/skills/check-ui/scripts/shot.mjs http://localhost:3000/about-us <folder>/about.png --width 390 --height 844 --full
```

3. Open the image and look at it. The script also reports horizontal overflow (with the elements causing it) and console errors.

| Option | Use |
|---|---|
| `--width`, `--height` | Viewport size, 1280 × 800 by default. Check 390 × 844 for phones. |
| `--full` | Captures the whole page and loads images below the fold. |
| `--dark` | Switches to dark mode. |
| `--wait 3000` | Milliseconds to wait after load, 1500 by default. Raise it for charts and maps. |
| `--eval "js"` | Runs JavaScript before the capture, such as a click, and prints the result. |

The first load of a page in dev compiles it, so it can take a while. A server action's first call can also take about 5 seconds.

## Portal pages

`/portal/*` needs a Clerk sign-in, which the script doesn't have. Pick the first option that covers the change:

1. **Check the component on a public page.** `/`, `/news`, `/transparency` and `/about-us` share components with the portal. A public page about 1100px wide has roughly the portal's content width on a 1280px screen.
2. **Use a temporary route.** Create a page such as `src/app/ui-check/page.tsx` that renders the real component, and delete it when done. Server actions that need a sign-in fail there with "Unauthorized", which is handy for checking error states. To show data, fill React Query first with `queryClient.setQueryData(<the page's query key>, data)`.
3. **Ask the user to check it** when it depends on a real account.

Never put real residents' data in a temporary route or a screenshot.

## Known problems

- **Dark mode** exists only in the portal. Public pages set `class="light"` on `<html>`, and the `dark:` variant ignores anything inside `.light`, so wrapping a component in `.dark` does nothing. `--dark` handles this.
- **A CSS change doesn't show up:** the dev server sometimes keeps serving old CSS after `globals.css` changes. Confirm with a production build, which doesn't use the dev cache:
  ```bash
  npm run build
  node node_modules/next/dist/bin/next start -p 3001
  ```
  Start it with `node`, not `npx`. Stopping an `npx` process leaves the server holding the port. If the build is right, ask the user to stop `npm run dev`, delete `.next/dev/cache` and start it again.
- **Pages hang or Turbopack reports "Insufficient system resources":** the user's PC has little memory. Run a dev server, a build or this script one at a time, not alongside other heavy checks.
- **Radix tabs** respond to `mousedown`, not `click`.
- **Recharts tooltips** need a `mousemove` event on `.recharts-wrapper` with `clientX` and `clientY`.
- **Drag and drop** (the officials list) needs real input events, so extend a copy of the script with CDP `Input.dispatchMouseEvent`: press on the handle, move in small steps past 5px, then release.
- **Phone notifications** can be tested on `localhost`. Grant permission with CDP `Browser.grantPermissions`, then trigger `public/sw.js` with `ServiceWorker.deliverPushMessage`. Notification clicks can't be simulated.

## Before finishing

Delete temporary routes and scripts, stop only the servers you started, and check that `git status` shows nothing unexpected.
