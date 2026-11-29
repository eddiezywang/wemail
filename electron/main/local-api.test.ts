import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { startLocalApi } from "./local-api.js";
import { InProcessMailDatabaseClient } from "../../server/wemail/database/InProcessMailDatabaseClient.js";
import type { ManagedMcpCredential } from "../../server/wemail/mcp/ManagedMcpCredentialVault.js";
import { isWemailDaemonServing } from "../../server/wemail/mcp/daemonProbe.js";
import { FileSecretStore } from "../../server/wemail/security/SecretStore.js";
import { startHeadlessMcp } from "../../server/wemail/headless/mcp-main.js";

test("desktop cold start passes the configured port and managed token to its daemon", async (t) => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "wemail-desktop-mcp-"));
  const previousDataDir = process.env.WEMAIL_DATA_DIR;
  process.env.WEMAIL_DATA_DIR = dataDir;
  const port = 30_000 + Math.floor(Math.random() * 20_000);
  const initial = await startHeadlessMcp({ dataDir, port });
  t.after(async () => {
    await initial.close();
    if (previousDataDir === undefined) delete process.env.WEMAIL_DATA_DIR;
    else process.env.WEMAIL_DATA_DIR = previousDataDir;
    await fs.rm(dataDir, { recursive: true, force: true });
  });
  const emailAddress = "mcp-startup@example.test";
  const now = new Date().toISOString();
  await initial.composition.accountService.saveAccount({
    config: {
      id: "mcp-startup",
      emailAddress,
      imap: { host: "imap.example.test", port: 993, secure: true, username: emailAddress },
      smtp: { host: "smtp.example.test", port: 465, secure: true, username: emailAddress },
      createdAt: now,
      updatedAt: now,
    },
    secrets: { imapPassword: "test" },
  });
  const accountId = initial.composition.accountService.getCurrentAccount()!.id;
  const token = initial.composition.mcp.tokens.prepareManaged(accountId);
  token.commit();
  const credential: ManagedMcpCredential = {
    version: 1, accountId, tokenId: token.created.id, token: token.created.token,
  };
  // Simulate the child becoming reachable during ensure, with real authenticated MCP.
  let probed = false;
  const api = await startLocalApi({
    mailDatabase: new InProcessMailDatabaseClient(initial.composition.db).asClient(),
    secretStore: new FileSecretStore({ baseDir: path.join(dataDir, "secrets") }),
    managedMcpCredentials: {
      isAvailable: () => true,
      read: (id) => id === accountId ? credential : null,
      save: () => assert.fail("should not replace the existing token"),
      delete: () => assert.fail("should not remove the existing token"),
    },
    daemon: {
      ensure: async (probe) => {
        assert.equal(probe?.port, port);
        probed = await isWemailDaemonServing(probe);
        return probed;
      },
      restart: async () => false,
      stop: () => false,
    },
  });
  try {
    assert.equal(probed, true);
    assert.equal(api.mcpController.view().listenerState, "attached");
  } finally {
    await api.stop();
  }
});
