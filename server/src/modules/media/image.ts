import sharp from "sharp";
import { AccountError } from "../auth/account.ts";

export const maxPixels = 32_000_000;
const output = { quality: 82, effort: 3 };
const invalidImage = () =>
  new AccountError(
    422,
    "INVALID_IMAGE",
    "Choose a single, valid JPEG, PNG, WebP or AVIF image.",
  );
const formats = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
} as const;
export type Upload = { bytes: Buffer; name: string; mime: string };
sharp.cache(false);
sharp.concurrency(1);

function animatedPng(bytes: Buffer) {
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString("ascii", offset + 4, offset + 8);
    if (type === "acTL") return true;
    if (type === "IEND") return false;
    offset += length + 12;
  }
  return false;
}

export async function prepareImage(input: Upload, avatar: boolean) {
  const image = sharp(input.bytes, {
    limitInputPixels: maxPixels,
    failOn: "warning",
    sequentialRead: true,
  });
  try {
    const meta = await image.metadata();
    const format =
      meta.format === "heif" && meta.compression === "av1"
        ? "avif"
        : meta.format;
    if (
      !format ||
      !Object.hasOwn(formats, format) ||
      formats[format as keyof typeof formats] !== input.mime ||
      !meta.width ||
      !meta.height ||
      meta.width > 12_000 ||
      meta.height > 12_000 ||
      meta.width * meta.height > maxPixels ||
      (meta.pages ?? 1) > 1 ||
      (format === "png" && animatedPng(input.bytes))
    )
      throw invalidImage();
    const rotated = image.autoOrient();
    // Normalize the reusable private source without the full-size WebP/AVIF encoder cost.
    const sourceFormat = meta.hasAlpha ? "png" : "jpeg";
    const original = await rotated
      .clone()
      .toColourspace("srgb")
      .toFormat(sourceFormat, sourceFormat === "jpeg" ? { quality: 92 } : {})
      .toBuffer({ resolveWithObject: true });
    const widths = avatar
      ? [Math.min(256, original.info.width)]
      : [
          ...new Set(
            [480, 960, 1600].map((width) =>
              Math.min(width, original.info.width),
            ),
          ),
        ];
    return {
      width: original.info.width,
      height: original.info.height,
      original: original.data,
      mime: input.mime,
      sourceMime: formats[sourceFormat],
      widths,
      async derivative(width: number) {
        const { data, info } = await sharp(original.data, {
          limitInputPixels: maxPixels,
          sequentialRead: true,
        })
          .resize({
            width,
            height: avatar ? 256 : 3200,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp(output)
          .toBuffer({ resolveWithObject: true });
        return { data, width: info.width, height: info.height };
      },
    };
  } catch {
    throw invalidImage();
  }
}
