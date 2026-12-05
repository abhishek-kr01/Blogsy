import { stat } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { parseArgs } from "node:util";
import { mongo } from "mongoose";
import { loadEnv } from "./config/env.ts";
import { provisionOwner, recoverOwner } from "./modules/auth/owner.ts";
import { loadAuthSettings } from "./modules/auth/settings.ts";
import { migrateAuth } from "./modules/auth/store.ts";

async function run() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      env: { type: "string" },
      backup: { type: "string" },
      "reset-mfa": { type: "boolean" },
    },
  });
  const [action] = positionals;
  if (
    positionals.length !== 1 ||
    (action !== "bootstrap" && action !== "recover")
  )
    throw new Error("Select the bootstrap or recover command.");
  if (
    !values.env ||
    !["dev", "test", "prod"].includes(values.env) ||
    process.env.APP_ENV !== values.env
  )
    throw new Error(
      "Select --env dev, test or prod and ensure it matches explicit APP_ENV.",
    );
  if (action === "bootstrap" && (values.backup || values["reset-mfa"]))
    throw new Error(
      "Recovery options are only accepted by the recover command.",
    );
  const env = loadEnv(process.env, false);
  if (!env.mongoUri)
    throw new Error("Configure an environment-scoped MongoDB URI.");
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Error("Use an interactive terminal for secure input.");
  if (action === "recover") {
    const backup =
      values.backup && (await stat(values.backup).catch(() => undefined));
    if (!backup || !backup.isFile() || backup.size === 0)
      throw new Error("Supply an operator-verified backup file with --backup.");
  }
  const settings = loadAuthSettings(process.env, env.appEnv === "prod", true);
  if (!settings.totp)
    throw new Error("Configure the dedicated Studio TOTP encryption key.");
  let hide = false;
  const output = new Writable({
    write(chunk: Buffer, _encoding, done) {
      if (!hide) process.stdout.write(chunk);
      done();
    },
  });
  const terminal = createInterface({
    input: process.stdin,
    output,
    terminal: true,
    historySize: 0,
  });
  terminal.on("SIGINT", () => terminal.close());
  try {
    const email = await terminal.question("Owner email: ");
    const operation =
      action === "bootstrap"
        ? "BOOTSTRAP"
        : values["reset-mfa"]
          ? "RECOVER AND RESET MFA"
          : "RECOVER PASSWORD";
    const expected = operation + " " + env.database;
    if (
      (await terminal.question(
        "Confirm the authorized operation by typing " + expected + ": ",
      )) !== expected
    )
      throw new Error("Confirmation did not match.");
    async function hidden(prompt: string) {
      process.stdout.write(prompt);
      hide = true;
      try {
        return await terminal.question("");
      } finally {
        hide = false;
        process.stdout.write("\n");
      }
    }
    const password = await hidden("New owner password: ");
    if (password !== (await hidden("Repeat new owner password: ")))
      throw new Error("Passwords did not match.");
    const client = new mongo.MongoClient(env.mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    try {
      await client.connect();
      const db = client.db(env.database);
      const hello = await db.command({ hello: 1 });
      if (!hello.setName && hello.msg !== "isdbgrid")
        throw new Error("Use transaction-capable MongoDB.");
      if (action === "bootstrap") {
        await migrateAuth(db);
        await provisionOwner(db, client, settings, { email, password });
      } else {
        await recoverOwner(db, client, settings, {
          email,
          password,
          resetMfa: !!values["reset-mfa"],
        });
      }
      process.stdout.write(
        "Owner operation complete. Sign in to Studio to continue.\n",
      );
    } finally {
      await client.close();
    }
  } finally {
    terminal.close();
  }
}

run().catch(() => {
  // Driver and validation errors may contain secrets or operator-provided input.
  console.error(
    "Owner operation failed. Check the selected environment, confirmation, backup, input and database access.",
  );
  process.exitCode = 1;
});
