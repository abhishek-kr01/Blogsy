import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { prepareImage } from "../../src/modules/media/image.ts";
import { mediaCapacity } from "../../src/modules/media/service.ts";
import { testStorage } from "../../src/modules/media/test-storage.ts";

describe("private image processing", () => {
  it("rejects corrupt images, unsupported formats and MIME mismatches", async () => {
    const png = await sharp({
      create: { width: 24, height: 16, channels: 4, background: "#10305080" },
    })
      .png()
      .toBuffer();
    for (const [bytes, mime] of [
      [png, "image/jpeg"],
      [Buffer.from("corrupt"), "image/png"],
      [Buffer.from([0x4d, 0x5a, 0, 0]), "image/jpeg"],
      [
        Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"),
        "image/svg+xml",
      ],
    ] as const) {
      await expect(
        prepareImage({ bytes, mime, name: "test.png" }, false),
      ).rejects.toMatchObject({ code: "INVALID_IMAGE" });
    }
  });

  it("strips metadata, retains alpha and avoids upscaling", async () => {
    const bytes = await sharp({
      create: { width: 30, height: 20, channels: 4, background: "#12345680" },
    })
      .withMetadata()
      .png()
      .toBuffer();
    const result = await prepareImage(
      { bytes, mime: "image/png", name: "avatar.png" },
      true,
    );
    const original = await sharp(result.original).metadata();
    expect(original.exif).toBeUndefined();
    expect(original.icc).toBeUndefined();
    expect(result.widths).toEqual([30]);
    const output = await result.derivative(30);
    expect(await sharp(output.data).metadata()).toMatchObject({
      width: 30,
      height: 20,
      hasAlpha: true,
      format: "webp",
    });
  });

  it("bounds decoded pixels and supports each approved single-frame encoding", async () => {
    const image = sharp({
      create: { width: 18, height: 12, channels: 3, background: "#314159" },
    });
    for (const [format, mime] of [
      ["jpeg", "image/jpeg"],
      ["png", "image/png"],
      ["webp", "image/webp"],
      ["avif", "image/avif"],
    ] as const) {
      const result = await prepareImage(
        {
          bytes: await image.clone().toFormat(format).toBuffer(),
          mime,
          name: "fixture",
        },
        false,
      );
      expect(result.mime).toBe(mime);
    }
    const large = await sharp({
      create: { width: 6000, height: 5400, channels: 3, background: "#000000" },
    })
      .jpeg()
      .toBuffer();
    await expect(
      prepareImage({ bytes: large, mime: "image/jpeg", name: "large" }, false),
    ).rejects.toMatchObject({ code: "INVALID_IMAGE" });
  });

  it("limits the combined upload and processing work and releases capacity", async () => {
    const work = mediaCapacity({
      storage: testStorage(),
      timeout: 2000,
      concurrency: 1,
    });
    let finish!: () => void;
    const operation = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const first = work(() => operation);
    await expect(work(async () => "unexpected")).rejects.toMatchObject({
      code: "MEDIA_BUSY",
    });
    finish();
    await first;
    await expect(work(async () => "ready")).resolves.toBe("ready");
  });

  it("rejects animated WebP and applies orientation before stripping metadata", async () => {
    const frames = Buffer.concat([
      Buffer.alloc(12 * 10 * 3),
      Buffer.alloc(12 * 10 * 3, 90),
    ]);
    const animated = await sharp(frames, {
      raw: { width: 12, height: 20, channels: 3, pageHeight: 10 },
    })
      .webp({ delay: [100, 100], loop: 0 })
      .toBuffer();
    expect((await sharp(animated).metadata()).pages).toBe(2);
    await expect(
      prepareImage(
        { bytes: animated, mime: "image/webp", name: "fixture" },
        false,
      ),
    ).rejects.toMatchObject({ code: "INVALID_IMAGE" });

    const oriented = await sharp({
      create: { width: 320, height: 200, channels: 3, background: "#123456" },
    })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    const result = await prepareImage(
      { bytes: oriented, mime: "image/jpeg", name: "fixture" },
      true,
    );
    expect(result).toMatchObject({ width: 200, height: 320 });
    const derivative = await result.derivative(200);
    const meta = await sharp(derivative.data).metadata();
    expect(meta).toMatchObject({ width: 160, height: 256, format: "webp" });
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
  });
});
