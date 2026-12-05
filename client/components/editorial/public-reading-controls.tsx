"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

export function ReadingControls({
  url,
  showProgress,
}: {
  url: string;
  showProgress: boolean;
}) {
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState(0);
  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setMessage(label + " copied.");
    } catch {
      setMessage(
        "Could not copy the link. Copy the address from your browser.",
      );
    }
  }
  useEffect(() => {
    const article = document.getElementById("reading-article");
    if (!article) return;
    const blocks = Array.from(article.querySelectorAll("pre > code")).map(
      (code) => {
        const control = document.createElement("button");
        control.type = "button";
        control.className = "ds-label min-h-11 w-fit underline";
        control.textContent = "Copy code";
        const status = document.createElement("span");
        status.className = "ds-support";
        status.setAttribute("role", "status");
        const tools = document.createElement("div");
        tools.className = "flex flex-wrap items-center gap-x-3";
        tools.append(control, status);
        const click = async () => {
          try {
            await navigator.clipboard.writeText(code.textContent ?? "");
            status.textContent = "Code copied.";
          } catch {
            status.textContent =
              "Could not copy. Select the code to copy it manually.";
          }
        };
        control.addEventListener("click", click);
        code.parentElement?.before(tools);
        return () => tools.remove();
      },
    );
    if (!showProgress) return () => blocks.forEach((remove) => remove());
    let frame = 0;
    const update = () => {
      const { top, height } = article.getBoundingClientRect();
      const distance = Math.max(1, height - window.innerHeight);
      setProgress(
        Math.min(100, Math.max(0, Math.round((-top / distance) * 100))),
      );
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    schedule();
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", schedule);
    return () => {
      blocks.forEach((remove) => remove());
      cancelAnimationFrame(frame);
      removeEventListener("scroll", schedule);
      removeEventListener("resize", schedule);
    };
  }, [showProgress]);
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => void copy(url, "Link")}>
          Copy article link
        </Button>
        <a
          className="ds-label underline"
          href={"mailto:?body=" + encodeURIComponent(url)}
        >
          Share by email
        </a>
      </div>
      {showProgress && (
        <progress
          className="h-1 w-full accent-primary"
          aria-label="Reading progress"
          value={progress}
          max={100}
        />
      )}
      <p role="status" className="ds-support">
        {message}
      </p>
    </div>
  );
}
