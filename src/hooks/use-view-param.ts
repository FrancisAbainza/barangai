"use client";

import { useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { VIEW_SEARCH_PARAM } from "@/features/assistant/portal-dialogs";

/**
 * `useState`-like id of the record whose Submission Info dialog is open, stored in the
 * URL as `?view=<id>`. This lets links from elsewhere (e.g. the home page's Needs
 * Attention queue) land on a page with that record's dialog already open.
 *
 * Like `useDialogParam`, it uses `window.history.replaceState` instead of a router
 * navigation. Next.js still holds that change back while server actions are running, such as
 * the lists loading again after a save, so the id is also kept in state. Otherwise the dialog
 * would stay open until they're done.
 *
 * `param` names a different search param for another dialog that shows a record by id,
 * e.g. `?business=<id>` for a business's details (`BUSINESS_SEARCH_PARAM`).
 */
export function useViewParam(param = VIEW_SEARCH_PARAM): [number | null, (id: number | null) => void] {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const raw = searchParams.get(param);
  const parsed = raw === null ? NaN : Number(raw);
  const urlId = Number.isInteger(parsed) && parsed > 0 ? parsed : null;

  const [viewId, setViewIdState] = useState(urlId);
  const [lastUrlId, setLastUrlId] = useState(urlId);
  if (urlId !== lastUrlId) {
    setLastUrlId(urlId);
    setViewIdState(urlId);
  }

  const setViewId = (id: number | null) => {
    setViewIdState(id);
    const params = new URLSearchParams(searchParams);
    if (id !== null) params.set(param, String(id));
    else params.delete(param);

    const query = params.toString();
    window.history.replaceState(null, "", query ? `${pathname}?${query}` : pathname);
  };

  return [viewId, setViewId];
}
