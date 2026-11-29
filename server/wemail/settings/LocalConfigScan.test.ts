// Copyright (c) 2026 Cloudflare, Inc.
// Licensed under the Apache-2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { resolveLocalKeyRef, scanLocalConfigs } from "./LocalConfigScan.js";

const SECRET_A = "sk-aaaabbbbccccdddd";
const SECRET_B = "magpie-secret-token-9999";

interface FixtureTool {
	url?: string;
	key?: string;
	providerTable?: string;
}

function makeHome(tools: {
	claude?: FixtureTool;
	codex?: FixtureTool;
	opencode?: FixtureTool;
	pi?: FixtureTool;
	workbuddy?: FixtureTool;
	dsh?: FixtureTool;
}): string {
	const home = fs.mkdtempSync(path.join(os.tmpdir(), "wemail-scan-"));
	const write = (relative: string, content: string) => {
		const file = path.join(home, relative);
		fs.mkdirSync(path.dirname(file), { recursive: true });
		fs.writeFileSync(file, content);
	};
	if (tools.claude) {
		write(".claude/settings.json", JSON.stringify({
			env: { ANTHROPIC_BASE_URL: tools.claude.url, ANTHROPIC_AUTH_TOKEN: tools.claude.key ?? SECRET_B },
		}));
	}
	if (tools.codex) {
		write(".codex/config.toml", [
			"model_provider = \"openai\"",
			`openai_base_url = "${tools.codex.url}"`,
			...(tools.codex.providerTable
				? [`[model_providers.custom]`, `base_url = "${tools.codex.providerTable}"`, `env_key = "CUSTOM_KEY"`]
				: []),
			"",
		].join("\n"));
		write(".codex/auth.json", JSON.stringify({ OPENAI_API_KEY: tools.codex.key ?? SECRET_A }));
	}
	if (tools.opencode) {
		write(".config/opencode/opencode.json", JSON.stringify({
			provider: {
				magpie: {
					npm: "@ai-sdk/openai-compatible",
					options: { baseURL: tools.opencode.url, apiKey: tools.opencode.key ?? "sub2agent" },
				},
			},
		}));
	}
	if (tools.pi) {
		write(".pi/agent/models.json", JSON.stringify({
			providers: {
				main: { baseUrl: tools.pi.url, apiKey: tools.pi.key ?? SECRET_A, api: "openai-completions" },
			},
		}));
	}
	if (tools.workbuddy) {
		write(".workbuddy/models.json", JSON.stringify([
			{ id: "m1", url: tools.workbuddy.url, apiKey: tools.workbuddy.key ?? SECRET_A },
		]));
	}
	if (tools.dsh) {
		write(".dsh/config.yaml", `llm:\n  providers:\n    - baseURL: ${tools.dsh.url}\n      apiKey: ${tools.dsh.key ?? SECRET_A}\n`);
	}
	return home;
}

function cleanup(home: string) {
	fs.rmSync(home, { recursive: true, force: true });
}

test("scan merges the same gateway across tools, stripping /v1 for the dedupe key", () => {
	const home = makeHome({
		claude: { url: "http://127.0.0.1:8989" },
		opencode: { url: "http://127.0.0.1:8989/v1" },
		pi: { url: "http://127.0.0.1:8989/v1" },
		workbuddy: { url: "http://192.0.2.10:8317/v1" },
	});
	try {
		const result = scanLocalConfigs({ home });
		assert.equal(result.endpoints.length, 2);
		const gateway = result.endpoints.find((endpoint) => endpoint.baseUrl.includes("127.0.0.1:8989"))!;
		assert.deepEqual(gateway.sources.sort(), ["Claude Code", "OpenCode", "Pi"]);
		assert.deepEqual(gateway.protocols.sort(), ["anthropic", "openai"]);
		assert.equal(gateway.hasKey, true);
		assert.ok(!JSON.stringify(result).includes(SECRET_B), "raw key must never leave the scan result");
		assert.ok(gateway.keyPreview.includes("••••"));
		const remote = result.endpoints.find((endpoint) => endpoint.baseUrl.includes("8317"))!;
		assert.deepEqual(remote.sources, ["WorkBuddy"]);
	} finally {
		cleanup(home);
	}
});

test("scan reports missing tools, keyless endpoints, and masks codex auth", () => {
	const home = makeHome({
		codex: { url: "http://192.0.2.10:8317/v1" },
	});
	try {
		const result = scanLocalConfigs({ home });
		const codex = result.tools.find((tool) => tool.tool === "Codex")!;
		assert.equal(codex.status, "found");
		const zcode = result.tools.find((tool) => tool.tool === "ZCode")!;
		assert.equal(zcode.status, "missing");
		assert.equal(result.endpoints.length, 1);
		assert.equal(result.endpoints[0]!.hasKey, true);
		assert.ok(!JSON.stringify(result).includes(SECRET_A));
	} finally {
		cleanup(home);
	}
});

test("codex provider tables with env keys land as keyless", () => {
	const home = makeHome({
		codex: { url: "http://192.0.2.10:8317/v1", providerTable: "http://127.0.0.1:3425" },
	});
	try {
		const result = scanLocalConfigs({ home });
		assert.equal(result.endpoints.length, 2);
		const tabled = result.endpoints.find((endpoint) => endpoint.baseUrl.includes(":3425"))!;
		assert.equal(tabled.hasKey, false);
		// Keyless endpoints sink below keyed ones.
		assert.equal(result.endpoints[result.endpoints.length - 1]!.hasKey, false);
	} finally {
		cleanup(home);
	}
});

test("dsh yaml lite parse pairs baseURL with the following apiKey", () => {
	const home = makeHome({ dsh: { url: "http://127.0.0.1:3425", key: "dsh-key-123456" } });
	try {
		const result = scanLocalConfigs({ home });
		const endpoint = result.endpoints.find((endpoint) => endpoint.baseUrl.includes(":3425"));
		assert.ok(endpoint);
		assert.deepEqual(endpoint!.sources, ["DeepSeek Harness"]);
		assert.equal(endpoint!.hasKey, true);
	} finally {
		cleanup(home);
	}
});

test("localKeyRef resolves the stored key and expires", () => {
	const home = makeHome({
		claude: { url: "http://127.0.0.1:8989" },
	});
	const now = 1_700_000_000_000;
	try {
		const result = scanLocalConfigs({ home, now });
		const endpoint = result.endpoints[0]!;
		const resolved = resolveLocalKeyRef(endpoint.id, now + 1000);
		assert.ok(resolved);
		assert.equal(resolved!.baseUrl, "http://127.0.0.1:8989");
		assert.equal(resolved!.apiKey, SECRET_B);
		assert.equal(resolveLocalKeyRef(endpoint.id, now + 16 * 60 * 1000), undefined);
		assert.equal(resolveLocalKeyRef("lc_missing", now), undefined);
	} finally {
		cleanup(home);
	}
});

test("a rescan issues fresh ids so the UI can distinguish stale picks", () => {
	const home = makeHome({ claude: { url: "http://127.0.0.1:8989" } });
	const now = 1_700_000_000_000;
	try {
		const first = scanLocalConfigs({ home, now });
		const second = scanLocalConfigs({ home, now });
		assert.notEqual(first.endpoints[0]!.id, second.endpoints[0]!.id);
	} finally {
		cleanup(home);
	}
});
