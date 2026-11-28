import "dotenv/config";
import { randomBytes } from "node:crypto";
import { mkdir, open, unlink } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { emitKeypressEvents } from "node:readline";
import { createInterface as promptInterface } from "node:readline/promises";
import {
  createInitialAdmin,
  resetAdminPassword,
} from "../src/server/modules/identity";
import { getDb } from "../src/server/db";
import { ApplicationError } from "../src/server/shared/errors";

function hiddenPassword(prompt: string): Promise<string> {
  if (!process.stdin.isTTY)
    throw new Error(
      "Run this command in an interactive terminal, or use --generate.",
    );
  process.stdout.write(prompt);
  emitKeypressEvents(process.stdin);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  return new Promise((resolve, reject) => {
    let value = "";
    function finish() {
      process.stdin.off("keypress", onKey);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write("\n");
    }
    function onKey(
      text: string | undefined,
      key: { name?: string; ctrl?: boolean },
    ) {
      if (key.ctrl && key.name === "c") {
        finish();
        reject(new Error("Cancelled."));
      } else if (key.name === "return" || key.name === "enter") {
        finish();
        resolve(value);
      } else if (key.name === "backspace")
        value = [...value].slice(0, -1).join("");
      else if (text && !key.ctrl && !/[\x00-\x1f\x7f]/.test(text))
        value += text;
    }
    process.stdin.on("keypress", onKey);
  });
}

async function main() {
  const action = process.argv[2];
  if (action !== "create" && action !== "password")
    throw new Error("Choose create or password.");
  let mobile = process.env.ADMIN_MOBILE;
  if (!mobile) {
    if (!process.stdin.isTTY)
      throw new Error("Configure ADMIN_MOBILE in the private .env file first.");
    const prompt = promptInterface({
      input: process.stdin,
      output: process.stdout,
    });
    mobile = await prompt.question("شماره موبایل مدیر: ");
    prompt.close();
  }
  const generate = process.argv.includes("--generate");
  const password = generate
    ? randomBytes(24).toString("base64url")
    : await hiddenPassword("رمز جدید (حداقل ۱۲ نویسه، مخفی): ");
  if (!generate && password !== (await hiddenPassword("تکرار رمز: ")))
    throw new Error("Passwords do not match.");
  let privateFile: string | undefined;
  if (generate) {
    const directory = path.join(
      process.env.LOCALAPPDATA ?? path.join(os.homedir(), ".local", "share"),
      "NayPolika",
      "mysql",
    );
    await mkdir(directory, { recursive: true, mode: 0o700 });
    privateFile = path.join(directory, "admin-login.txt");
    const file = await open(privateFile, "wx", 0o600);
    try {
      await file.writeFile(
        `Admin panel: http://localhost:3000/admin/login\nMobile: ${mobile}\nPassword: ${password}\nKeep this file private. Change the password with npm.cmd run admin:password.\n`,
      );
    } finally {
      await file.close();
    }
  }
  try {
    if (action === "create")
      await createInitialAdmin({
        mobile,
        fullName: process.env.ADMIN_NAME || "مدیر فروشگاه",
        password,
      });
    else await resetAdminPassword({ mobile, password });
  } catch (error) {
    if (privateFile) await unlink(privateFile);
    throw error;
  }
  console.log(
    action === "create"
      ? "Admin account created."
      : "Admin password changed; existing sessions revoked.",
  );
  if (privateFile)
    console.log(`Credentials saved privately to: ${privateFile}`);
}

async function run() {
  try {
    await main();
  } catch (error) {
    if (error instanceof ApplicationError) console.error(error.message);
    else if (
      error instanceof Error &&
      [
        "Cancelled.",
        "Passwords do not match.",
        "Run this command in an interactive terminal, or use --generate.",
        "Configure ADMIN_MOBILE in the private .env file first.",
      ].includes(error.message)
    )
      console.error(error.message);
    else
      console.error(
        "Admin setup failed. Check MySQL and the private credential file; no password was printed.",
      );
    process.exitCode = 1;
  } finally {
    await getDb().$disconnect();
  }
}
void run();
