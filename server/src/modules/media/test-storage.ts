import type { Storage } from "./storage.ts";

export function testStorage(): Storage {
  const objects = new Map<string, Buffer>();
  let size = 0;
  return {
    async put(key, bytes) {
      if (objects.has(key)) throw new Error("Fixture media key exists");
      if (size + bytes.length > 128 * 1024 * 1024)
        throw new Error("Fixture storage capacity reached");
      objects.set(key, Buffer.from(bytes));
      size += bytes.length;
    },
    async get(key, _signal, expectedBytes) {
      const object = objects.get(key);
      if (
        !object?.length ||
        (expectedBytes !== undefined && expectedBytes !== object.length)
      )
        throw new Error("Fixture media is missing");
      return Buffer.from(object);
    },
    async remove(key) {
      size -= objects.get(key)?.length ?? 0;
      objects.delete(key);
    },
    async seal(key) {
      size -= objects.get(key)?.length ?? 0;
      objects.set(key, Buffer.alloc(0));
    },
  };
}
