import { app } from "electron";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  isWemailDaemonServing,
  type WemailDaemonProbeOptions,
} from "../../server/wemail/mcp/daemonProbe.js";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Everything the GUI needs to probe/spawn/stop the persistent daemon. */
export interface DaemonOrchestration {
  ensure: (probe: WemailDaemonProbeOptions) => Promise<boolean>;
  stop: () => boolean;
  restart: (probe: WemailDaemonProbeOptions) => Promise<boolean>;
}

/** Spawn `--mcp-daemon` (same exe, detached — it must outlive the GUI) and
 *  wait until it actually serves. False = it died or never started listening;
 *  the caller falls back to a self-hosted listener. */
async function ensureDaemon(probe: WemailDaemonProbeOptions): Promise<boolean> {
  if (!probe.fetchToken()) return false;
  if (await isWemailDaemonServing(probe)) return true;
  const child = spawn(
    process.execPath,
    app.isPackaged
      ? ["--mcp-daemon"]
      : [app.getAppPath(), "--mcp-daemon"],
    { detached: true, stdio: "ignore", windowsHide: true },
  );
  child.unref();
  child.on("error", () => {}); // the daemon logs its own failures
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await sleep(500);
    if (await isWemailDaemonServing(probe)) return true;
    if (child.exitCode != null) return false;
  }
  return false;
}

/** Kill the daemon via its pidfile — works across GUI sessions. Returns
 *  whether a daemon was found and signalled. */
function stopDaemon(dataDir: string): boolean {
  const pidFile = path.join(dataDir, "mcp-daemon.pid");
  let pid = 0;
  try {
    pid = Number(fs.readFileSync(pidFile, "utf8").trim());
  } catch {
    return false; // no pidfile: no daemon to stop
  }
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid);
  } catch {
    // already gone — fall through to pidfile cleanup
  }
  try {
    fs.unlinkSync(pidFile);
  } catch {
    // pidfile already removed by the daemon's own shutdown
  }
  return true;
}

/** Settings changed (or migration finished): daemon must reload — kill and
 *  respawn so it picks up the new port/settings from the shared database. */
export function createDaemonOrchestration(dataDir: () => string): DaemonOrchestration {
  return {
    ensure: ensureDaemon,
    stop: () => stopDaemon(dataDir()),
    restart: async (probe) => {
      stopDaemon(dataDir());
      await sleep(300); // let the port actually release
      return ensureDaemon(probe);
    },
  };
}
