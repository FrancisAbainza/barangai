import { isPortalHref } from "@/features/assistant/portal-navigation";

// A complete markdown link, with any bold around it. Tools escape brackets in the label (markdownLink).
const LINK_PATTERN = /(\*\*)?\[((?:\\.|[^[\]\\])+)\]\(([^()\s]+)\)(\*\*)?/g;

// The portal path a reply's link goes to, or null if it isn't one. The model sometimes puts a made-up
// website address in front ("https://barangaymaduya.com/portal/news"), so that's dropped.
export function getPortalPath(href: string): string | null {
  if (!URL.canParse(href, "http://localhost")) return null;
  const url = new URL(href, "http://localhost");
  const path = url.pathname + url.search;
  return isPortalHref(path) ? path : null;
}

// Puts the reply's portal links, which show as buttons, at the end, once each. The prompt asks for that,
// but the model sometimes writes one inside a step ("1. Buksan ang [File a Complaint](...)."), so its
// label stays there in bold.
export function moveLinksToEnd(text: string): string {
  const links = new Map<string, string>();

  const lines = text.split("\n").flatMap((line) => {
    let hasLink = false;
    const withoutLinks = line.replace(LINK_PATTERN, (match, _open, label: string, href: string) => {
      const path = getPortalPath(href);
      if (!path) return match;
      hasLink = true;
      const plainLabel = label.replaceAll("**", "");
      if (!links.has(path)) links.set(path, `[${plainLabel}](${path})`);
      return `**${plainLabel}**`;
    });
    if (!hasLink) return [line];
    // A line with only links, which may be bulleted, has nothing left to say.
    const rest = line.replace(LINK_PATTERN, "").replace(/^\s*[-*]\s/, "");
    return /[\p{L}\p{N}]/u.test(rest) ? [withoutLinks] : [];
  });

  if (links.size === 0) return text;
  return `${lines.join("\n").trimEnd()}\n\n${[...links.values()].join("\n")}`.trimStart();
}
