"use client";

import { useEffect } from "react";
import { APP_HREF, OLD_APP_ANCHORS } from "./links.ts";

export function OldLinkRedirect() {
  useEffect(() => {
    const { hash, search } = window.location;
    if (OLD_APP_ANCHORS.includes(hash)) window.location.replace(`${APP_HREF}${search}${hash}`);
  }, []);
  return null;
}
