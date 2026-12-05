"use client";

import { useEffect, useRef } from "react";

export function ArticleView({ id }: { id: string }) {
  const sent = useRef(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    function visibility() {
      clearTimeout(timer);
      if (sent.current || document.visibilityState !== "visible") return;
      timer = setTimeout(() => {
        if (document.visibilityState !== "visible") return;
        sent.current = true;
        void fetch("/api/v1/articles/" + id + "/view", {
          method: "POST",
          credentials: "omit",
          keepalive: true,
        }).catch(() => {});
      }, 2000);
    }
    visibility();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [id]);
  return null;
}
