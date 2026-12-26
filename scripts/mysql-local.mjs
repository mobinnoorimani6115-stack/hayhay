import { createHash, randomBytes } from "node:crypto";
import {
  createReadStream,
  createWriteStream,
  existsSync,
  readFileSync,
} from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { spawn, spawnSync } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "dotenv";

const project = fileURLToPath(new URL("../", import.meta.url));
const version = "8.4.13.1";
const filename = `mysql-${version}-winx64.zip`;
const downloadUrl = `https://cdn.mysql.com/Downloads/MySQL-8.4/${filename}`;
const expectedMd5 = "d05e97a33b1bb0f49d88f09447bc3f9c";
const root = path.join(process.env.LOCALAPPDATA ?? "", "NayPolika", "mysql");
const installationFile = path.join(root, "installation.json");
const installation = existsSync(installationFile)
  ? JSON.parse(readFileSync(installationFile, "utf8"))
  : { directory: `mysql-${version}-winx64` };
const bin = path.join(root, installation.directory, "bin");
const data = path.join(root, "data");
const configFile = path.join(root, "my.ini");
const envFile = path.join(project, ".env");
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function run(executable, args, options = {}) {
  const result = spawnSync(executable, args, {
    cwd: project,
    windowsHide: true,
    stdio: "pipe",
    encoding: "utf8",
    ...options,
  });
  if (result.error || result.status !== 0) {
    // Child errors can contain connection URLs or SQL. Keep credentials out of output.
    throw new Error(
      `${path.basename(executable)} failed; see local MySQL logs in ${root}.`,
    );
  }
  return result.stdout;
}

async function credentials() {
  const env = parse(await readFile(envFile));
  const url = new URL(env.DATABASE_URL);
  if (
    url.protocol !== "mysql:" ||
    url.hostname !== "127.0.0.1" ||
    url.port !== "3306" ||
    url.pathname !== "/naypolika" ||
    !env.MYSQL_ROOT_PASSWORD
  ) {
    throw new Error(
      "The existing .env does not match this local MySQL instance; it was left unchanged.",
    );
  }
  return env;
}

function query(sql, env, admin = false) {
  return run(
    path.join(bin, "mysql.exe"),
    [
      "--no-defaults",
      "--protocol=TCP",
      "--host=127.0.0.1",
      "--port=3306",
      "--connect-timeout=2",
      `--user=${admin ? "root" : env.MYSQL_USER}`,
      "--batch",
      "--skip-column-names",
    ],
    {
      input: sql,
      env: {
        ...process.env,
        MYSQL_PWD: admin ? env.MYSQL_ROOT_PASSWORD : env.MYSQL_PASSWORD,
      },
    },
  );
}

async function start(initFile) {
  const env = await credentials();
  try {
    query("SELECT 1;", env);
    console.log("MySQL is already running on 127.0.0.1:3306.");
    return;
  } catch {
    // Verify readiness after starting this specific instance.
  }
  const child = spawn(
    path.join(bin, "mysqld.exe"),
    [
      `--defaults-file=${configFile}`,
      "--no-monitor",
      ...(initFile ? [`--init-file=${initFile}`] : []),
    ],
    { detached: true, windowsHide: true, stdio: "ignore" },
  );
  let launchError;
  child.on("error", (error) => {
    launchError = error;
  });
  child.unref();
  for (let attempt = 0; attempt < 60; attempt++) {
    await pause(500);
    if (launchError)
      throw new Error("MySQL could not be launched; run db:setup first.");
    try {
      query("SELECT 1;", env);
      console.log("MySQL is running on 127.0.0.1:3306.");
      return;
    } catch {
      /* Server is still starting. */
    }
  }
  throw new Error(
    `MySQL is not ready; inspect ${path.join(root, "mysql-error.log")}.`,
  );
}

/** Start only the existing managed local instance; never provision or start a remote DB. */
async function ensureLocal() {
  if (
    process.platform !== "win32" ||
    !process.env.LOCALAPPDATA ||
    !existsSync(installationFile) ||
    !existsSync(configFile) ||
    !existsSync(envFile)
  )
    return;
  const env = parse(await readFile(envFile));
  let url;
  try {
    url = new URL(process.env.DATABASE_URL ?? env.DATABASE_URL);
  } catch {
    return;
  }
  if (
    url.protocol === "mysql:" &&
    url.hostname === "127.0.0.1" &&
    url.port === "3306" &&
    url.pathname === "/naypolika"
  )
    await start();
}

async function setup() {
  await mkdir(root, { recursive: true });
  // Runtime files and bootstrap SQL are readable only by this Windows user and SYSTEM.
  const identity = `${process.env.USERDOMAIN}\\${process.env.USERNAME}`;
  run("icacls.exe", [
    root,
    "/inheritance:r",
    "/grant:r",
    `${identity}:(OI)(CI)F`,
    "*S-1-5-18:(OI)(CI)F",
  ]);
  if (!existsSync(path.join(bin, "mysqld.exe"))) {
    const provided = process.argv.indexOf("--archive");
    if (provided >= 0 && !process.argv[provided + 1]) {
      throw new Error(
        "Pass the path of the official MySQL ZIP after --archive.",
      );
    }
    const archive =
      provided >= 0
        ? path.resolve(process.argv[provided + 1] ?? "")
        : path.join(root, filename);
    if (provided >= 0 && !existsSync(archive)) {
      throw new Error("The specified MySQL ZIP does not exist.");
    }
    if (!existsSync(archive)) {
      console.log(`Downloading official MySQL ${version}...`);
      const response = await fetch(downloadUrl, {
        signal: AbortSignal.timeout(120_000),
      });
      if (!response.ok)
        throw new Error(
          `MySQL download returned HTTP ${response.status}. Download ${filename} from https://dev.mysql.com/downloads/mysql/8.4.html and run: npm.cmd run db:setup -- --archive "C:\\path\\${filename}"`,
        );
      await pipeline(
        Readable.fromWeb(response.body),
        createWriteStream(archive, { flags: "wx" }),
      );
    }
    const hash = createHash("md5");
    for await (const chunk of createReadStream(archive)) hash.update(chunk);
    if (hash.digest("hex") !== expectedMd5)
      throw new Error(
        "MySQL ZIP checksum does not match the official download. Nothing was extracted.",
      );
    run("tar.exe", ["-xf", archive, "-C", root]);
  }
  if (existsSync(data)) {
    const pendingBootstrap = path.join(root, "bootstrap.sql");
    await start(existsSync(pendingBootstrap) ? pendingBootstrap : undefined);
    if (existsSync(pendingBootstrap)) await rm(pendingBootstrap);
  } else {
    if (existsSync(envFile))
      throw new Error(
        "An existing .env was found. Setup stopped without changing it or initializing a database.",
      );
    const forward = (value) => value.replaceAll("\\", "/");
    await writeFile(
      configFile,
      `[mysqld]\nbasedir="${forward(path.dirname(bin))}"\ndatadir="${forward(data)}"\nbind-address=127.0.0.1\nport=3306\nmysqlx=0\ncharacter-set-server=utf8mb4\ncollation-server=utf8mb4_unicode_ci\ndefault-time-zone=+00:00\nlog-error="${forward(path.join(root, "mysql-error.log"))}"\npid-file="${forward(path.join(root, "mysql.pid"))}"\n`,
    );
    run(path.join(bin, "mysqld.exe"), [
      `--defaults-file=${configFile}`,
      "--initialize-insecure",
    ]);
    const appPassword = randomBytes(32).toString("hex");
    const rootPassword = randomBytes(32).toString("hex");
    const template = await readFile(path.join(project, ".env.example"), "utf8");
    await writeFile(
      envFile,
      template
        .replaceAll("REPLACE_WITH_LOCAL_PASSWORD", appPassword)
        .replaceAll("REPLACE_WITH_SEPARATE_ROOT_PASSWORD", rootPassword),
      { flag: "wx" },
    );
    const initFile = path.join(root, "bootstrap.sql");
    await writeFile(
      initFile,
      `ALTER USER 'root'@'localhost' IDENTIFIED BY '${rootPassword}';\nCREATE DATABASE naypolika CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;\nCREATE USER 'naypolika'@'127.0.0.1' IDENTIFIED BY '${appPassword}';\nGRANT ALL PRIVILEGES ON naypolika.* TO 'naypolika'@'127.0.0.1';\n`,
    );
    await start(initFile);
    await rm(initFile);
  }
  run(process.execPath, [
    path.join(project, "node_modules/prisma/build/index.js"),
    "migrate",
    "deploy",
  ]);
  console.log(
    "Database naypolika is ready; migrations applied. Credentials are stored in the ignored .env file.",
  );
}

try {
  if (
    process.argv[2] !== "ensure" &&
    (process.platform !== "win32" || !process.env.LOCALAPPDATA)
  )
    throw new Error("This helper is for local MySQL on Windows.");
  switch (process.argv[2]) {
    case "ensure":
      await ensureLocal();
      break;
    case "setup":
      await setup();
      break;
    case "start":
      await start();
      break;
    case "status":
      console.log(
        query(
          "SELECT VERSION(), @@port, @@time_zone;",
          await credentials(),
        ).trim(),
      );
      break;
    case "stop":
      query("SHUTDOWN;", await credentials(), true);
      console.log("MySQL stopped; database files are preserved.");
      break;
    default:
      throw new Error("Use setup, start, status, ensure, or stop.");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
