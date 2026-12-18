import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
export const dir = mkdtempSync(join(tmpdir(), "od-")),
  port = 32000 + Math.floor(Math.random() * 20000),
  origin = "http://127.0.0.1:" + port;
export async function run() {
  const child = spawn(process.execPath, ["server.js"], {
    env: {
      ...process.env,
      DATA_DIR: dir,
      SEED_PASSWORD: "local-test",
      PORT: String(port),
      HOST: "127.0.0.1",
      ORIGIN: origin,
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await Promise.race([
    once(child.stdout, "data"),
    once(child, "exit").then(() => {
      throw Error("startup failed");
    }),
  ]);
  return child;
}
