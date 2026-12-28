"use client";

import { useEffect, useRef } from "react";

// For a dialog that can go on to another record (Skip for now) while it's scrolled down. Put the ref
// on its scrolling element, which goes back to the top when `id` changes.
export function useScrollReset(id: number) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo(0, 0);
  }, [id]);
  return ref;
}
