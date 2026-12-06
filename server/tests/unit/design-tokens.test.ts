import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(
  new URL("../../../client/app/globals.css", import.meta.url),
  "utf8",
);

function luminance(hex: string) {
  const channels = hex
    .slice(1)
    .match(/../g)
    ?.map((value) => {
      const s = Number.parseInt(value, 16) / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
  if (!channels || channels.length !== 3)
    throw new Error("Expected an opaque sRGB token");
  return channels.reduce(
    (sum, channel, index) =>
      sum + channel * ([0.2126, 0.7152, 0.0722][index] ?? 0),
    0,
  );
}

function contrast(first: string, second: string) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const light = css.match(/:root \{([\s\S]*?)\}/)?.[1] ?? "";
const dark = css.match(/\.dark \{([\s\S]*?)\}/)?.[1] ?? "";
const pairs = [
  ["foreground", "background", 4.5],
  ["muted-foreground", "card", 4.5],
  ["primary-foreground", "primary", 4.5],
  ["primary", "background", 4.5],
  ["accent-foreground", "accent", 4.5],
  ["input", "card", 3],
  ["ring", "card", 3],
  ["success", "success-background", 4.5],
  ["warning", "warning-background", 4.5],
  ["destructive", "destructive-background", 4.5],
  ["destructive-foreground", "destructive", 4.5],
  ["info", "info-background", 4.5],
  ["disabled-foreground", "disabled", 4.5],
  ["code-foreground", "code-background", 4.5],
] as const;

describe.each([
  ["light", light],
  ["dark", dark],
])("M1A %s semantic colors", (_name, theme) => {
  it.each(pairs)(
    "%s on %s meets %d contrast",
    (foreground, background, minimum) => {
      const get = (name: string) =>
        (theme + light).match(new RegExp("--" + name + ": (#\\w{6});"))?.[1] ??
        "";
      expect(contrast(get(foreground), get(background))).toBeGreaterThanOrEqual(
        minimum,
      );
    },
  );
});
