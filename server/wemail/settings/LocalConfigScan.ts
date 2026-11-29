// Copyright (c) 2026 Cloudflare, Inc.
// Licensed under the Apache-2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

/**
 * Scan local AI CLI/IDE tool configs for endpoint + API key pairs so WeMail
 * can offer one-click import during onboarding and in Settings → AI 模型.
 *
 * Security model:
 *  - Only fixed paths under the user's home directory are read (no env
 *    overrides in P0), there is no network I/O, and raw API keys never
 *    leave this module. The route response carries masked previews only;
 *    `saveLlmSettings` / `discoverLlmModels` resolve a scan result through
 *    a short-lived `localKeyRef` issued here.
 *  - Scanning is explicit (route-triggered), never automatic background
 *    work, and only the listed tool files are touched.
 *
 * Extraction rules mirror the tools' real on-disk formats (verified against
 * the Magpie adapters in sub2agent and actual local configs):
 *  - Claude Code  ~/.claude/settings.json           env.ANTHROPIC_BASE_URL/_AUTH_TOKEN
 *  - Codex        ~/.codex/config.toml + auth.json  openai_base_url / model_providers.*.base_url + OPENAI_API_KEY
 *  - OpenCode     ~/.config/opencode/opencode.json  provider.*.options.baseURL + .apiKey
 *  - Pi           ~/.pi/agent/models.json           providers.*.baseUrl + .apiKey + .api
 *  - DeepSeek     ~/.dsh/config.yaml                best-effort baseURL/apiKey line pairs
 *  - CodeBuddy    ~/.codebuddy/models.json          buddy array entries .url + .apiKey
 *  - WorkBuddy    ~/.workbuddy/models.json          buddy array entries .url + .apiKey
 *  - ZCode        ~/.zcode/v2/config.json           provider.*.options.baseURL/.apiKey or .api.baseUrl + .access.apiKey
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parse as parseToml } from "smol-toml";

export interface ScannedLocalTool {
	tool: string;
	path: string;
	status: "found" | "missing" | "keyless";
}

export interface ScannedLocalEndpoint {
	id: string;
	baseUrl: string;
	sources: string[];
	hasKey: boolean;
	keyPreview: string;
	protocols: string[];
	recommended?: boolean;
}

export interface LocalConfigScanResult {
	tools: ScannedLocalTool[];
	endpoints: ScannedLocalEndpoint[];
}

interface ExtractedEntry {
	baseUrl: string;
	apiKey?: string;
	protocol: "anthropic" | "openai";
	source: string;
}

interface StoredEndpoint {
	baseUrl: string;
	apiKey: string;
	sources: string[];
	expiresAt: number;
}

const SCAN_TTL_MS = 15 * 60 * 1000;
const MAX_STORED_ENDPOINTS = 64;

/**
 * Keys hold two lives: returned to the renderer as masked previews and kept
 * here so a later save/discovery can resolve them through localKeyRef. The
 * map is small (≤64 entries), entries expire on their own, and a rescan
 * rotates ids — deliberate shortcut, a persistent store would be a second
 * secret surface for no user-visible gain.
 */
const endpointStore = new Map<string, StoredEndpoint>();

function readTextFile(file: string): string | null {
	try {
		return fs.readFileSync(file, "utf8");
	} catch {
		return null;
	}
}

function readJson(file: string): unknown {
	const raw = readTextFile(file);
	if (raw === null) return null;
	try {
		return JSON.parse(raw) as unknown;
	} catch {
		return null;
	}
}

function readToml(file: string): unknown {
	const raw = readTextFile(file);
	if (raw === null) return null;
	try {
		return parseToml(raw) as unknown;
	} catch {
		return null;
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | undefined {
	return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function maskKey(key: string): string {
	const trimmed = key.trim();
	if (trimmed.length <= 12) return `${trimmed.slice(0, 2)}••••`;
	return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`;
}

/**
 * Dedupe key for an endpoint. Same gateway shows up without `/v1` (Anthropic
 * protocol) in Claude Code and with `/v1` (OpenAI protocol) in OpenCode/Pi;
 * WeMail's probe auto-detects dual protocols, so merge to one record.
 */
function normalizeEndpointKey(rawUrl: string): string | null {
	let url: URL;
	try {
		url = new URL(rawUrl.trim());
	} catch {
		return null;
	}
	if (url.protocol !== "http:" && url.protocol !== "https:") return null;
	if (url.username || url.password || url.search || url.hash) return null;
	const tail = url.pathname.replace(/\/+$/, "").replace(/\/(v1|chat\/completions|messages)$/i, "").replace(/\/+$/, "");
	return `${url.protocol}//${url.host.toLowerCase()}${tail}`;
}

function asRecordArray(value: unknown): Record<string, unknown>[] {
	return Array.isArray(value) ? value.filter(isRecord) : [];
}

/** Buddy-family models.json (WorkBuddy / CodeBuddy): a plain array of custom models. */
function extractBuddyModels(file: string, source: string): ExtractedEntry[] {
	const parsed = readJson(file);
	return asRecordArray(parsed).flatMap((entry) => {
		const baseUrl = nonEmptyString(entry.url);
		if (!baseUrl) return [];
		return [{ baseUrl, apiKey: nonEmptyString(entry.apiKey), protocol: "openai" as const, source }];
	});
}

function extractClaudeCode(home: string): ExtractedEntry[] {
	const parsed = readJson(path.join(home, ".claude", "settings.json"));
	const env = isRecord(parsed) && isRecord(parsed.env) ? parsed.env : undefined;
	const baseUrl = nonEmptyString(env?.ANTHROPIC_BASE_URL);
	if (!baseUrl) return [];
	return [{
		baseUrl,
		apiKey: nonEmptyString(env?.ANTHROPIC_AUTH_TOKEN),
		protocol: "anthropic",
		source: "Claude Code",
	}];
}

function extractCodex(home: string): ExtractedEntry[] {
	const entries: ExtractedEntry[] = [];
	const config = readToml(path.join(home, ".codex", "config.toml"));
	if (!isRecord(config)) return entries;
	const auth = readJson(path.join(home, ".codex", "auth.json"));
	const openAiKey = isRecord(auth) ? nonEmptyString(auth.OPENAI_API_KEY) : undefined;
	const activeProvider = nonEmptyString(config.model_provider);
	const providers = isRecord(config.model_providers) ? config.model_providers : {};

	for (const [id, table] of Object.entries(providers)) {
		if (!isRecord(table)) continue;
		const baseUrl = nonEmptyString(table.base_url);
		if (!baseUrl) continue;
		// A provider can point its key at an env var; the literal key then is
		// not importable, and the endpoint lands as keyless instead.
		const literalKey = nonEmptyString(table.api_key)
			?? (activeProvider === id ? openAiKey : undefined);
		entries.push({
			baseUrl,
			apiKey: literalKey ?? undefined,
			protocol: "openai",
			source: "Codex",
		});
	}

	// Top-level legacy shape: model_provider = "openai" + openai_base_url.
	const topBaseUrl = nonEmptyString(config.openai_base_url);
	const topCovered = Object.values(providers).some(
		(table) => isRecord(table) && nonEmptyString(table.base_url) === topBaseUrl,
	);
	if (topBaseUrl && !topCovered && (activeProvider === "openai" || activeProvider === undefined)) {
		entries.push({
			baseUrl: topBaseUrl,
			apiKey: activeProvider === "openai" ? openAiKey : undefined,
			protocol: "openai",
			source: "Codex",
		});
	}
	return entries;
}

function opencodeProtocol(npm: unknown): "anthropic" | "openai" {
	return nonEmptyString(npm) === "@ai-sdk/anthropic" ? "anthropic" : "openai";
}

function extractOpenCode(home: string): ExtractedEntry[] {
	const parsed = readJson(path.join(home, ".config", "opencode", "opencode.json"));
	const providers = isRecord(parsed) && isRecord(parsed.provider) ? parsed.provider : {};
	return Object.values(providers).flatMap((provider) => {
		if (!isRecord(provider) || !isRecord(provider.options)) return [];
		const baseUrl = nonEmptyString(provider.options.baseURL);
		if (!baseUrl) return [];
		return [{
			baseUrl,
			apiKey: nonEmptyString(provider.options.apiKey),
			protocol: opencodeProtocol(provider.npm),
			source: "OpenCode",
		}];
	});
}

function piProtocol(api: unknown): "anthropic" | "openai" {
	return nonEmptyString(api) === "anthropic-messages" ? "anthropic" : "openai";
}

function extractPi(home: string): ExtractedEntry[] {
	const parsed = readJson(path.join(home, ".pi", "agent", "models.json"));
	const providers = isRecord(parsed) && isRecord(parsed.providers) ? parsed.providers : {};
	return Object.values(providers).flatMap((provider) => {
		if (!isRecord(provider)) return [];
		const baseUrl = nonEmptyString(provider.baseUrl);
		if (!baseUrl) return [];
		return [{
			baseUrl,
			apiKey: nonEmptyString(provider.apiKey),
			protocol: piProtocol(provider.api),
			source: "Pi",
		}];
	});
}

/**
 * DeepSeek Harness keeps a YAML config. P0 reads only the two keys we need,
 * pairing each baseURL with the following apiKey line — a deliberate
 * best-effort: the file is rare, and discovery + the user's confirmation
 * catch anything the lite parse gets wrong. A real YAML parser is not
 * worth the dependency until dsh adoption shows up.
 */
function extractDeepSeekHarness(home: string): ExtractedEntry[] {
	const raw = readTextFile(path.join(home, ".dsh", "config.yaml"));
	if (raw === null) return [];
	const entries: ExtractedEntry[] = [];
	let pendingUrl: string | null = null;
	for (const line of raw.split(/\r?\n/)) {
		const url = line.match(/^\s*-?\s*base(?:URL|url)\s*:\s*"?([^"\s#]+)"?/);
		const key = line.match(/^\s*-?\s*api[_-]?key\s*:\s*"?([^"\s#]+)"?/i);
		if (url && !key) {
			pendingUrl = url[1]!.trim();
		} else if (key && pendingUrl) {
			entries.push({ baseUrl: pendingUrl, apiKey: key[1]!.trim(), protocol: "openai", source: "DeepSeek Harness" });
			pendingUrl = null;
		}
	}
	return entries;
}

function extractZCode(home: string): ExtractedEntry[] {
	const parsed = readJson(path.join(home, ".zcode", "v2", "config.json"));
	const providers = isRecord(parsed) && isRecord(parsed.provider) ? parsed.provider : {};
	return Object.values(providers).flatMap((provider) => {
		if (!isRecord(provider)) return [];
		// Two shapes exist: options.{baseURL,apiKey} and the anthropic-style
		// api.{type,baseUrl} + access.{type:"api-key",apiKey}.
		if (isRecord(provider.options)) {
			const baseUrl = nonEmptyString(provider.options.baseURL);
			if (baseUrl) {
				return [{
					baseUrl,
					apiKey: nonEmptyString(provider.options.apiKey),
					protocol: "openai" as const,
					source: "ZCode",
				}];
			}
		}
		const api = provider.api;
		if (isRecord(api) && isRecord(provider.access)) {
			const baseUrl = nonEmptyString(api.baseUrl);
			if (baseUrl) {
				return [{
					baseUrl,
					apiKey: nonEmptyString(provider.access.apiKey),
					protocol: piProtocol(api.type),
					source: "ZCode",
				}];
			}
		}
		return [];
	});
}

interface ToolSpec {
	name: string;
	paths: (home: string) => string[];
	extract: (home: string) => ExtractedEntry[];
}

const TOOL_SPECS: ToolSpec[] = [
	{ name: "Claude Code", paths: (h) => [path.join(h, ".claude", "settings.json")], extract: extractClaudeCode },
	{ name: "Codex", paths: (h) => [path.join(h, ".codex", "config.toml"), path.join(h, ".codex", "auth.json")], extract: extractCodex },
	{ name: "OpenCode", paths: (h) => [path.join(h, ".config", "opencode", "opencode.json")], extract: extractOpenCode },
	{ name: "Pi", paths: (h) => [path.join(h, ".pi", "agent", "models.json")], extract: extractPi },
	{ name: "DeepSeek Harness", paths: (h) => [path.join(h, ".dsh", "config.yaml")], extract: extractDeepSeekHarness },
	{ name: "CodeBuddy", paths: (h) => [path.join(h, ".codebuddy", "models.json")], extract: (h) => extractBuddyModels(path.join(h, ".codebuddy", "models.json"), "CodeBuddy") },
	{ name: "WorkBuddy", paths: (h) => [path.join(h, ".workbuddy", "models.json")], extract: (h) => extractBuddyModels(path.join(h, ".workbuddy", "models.json"), "WorkBuddy") },
	{ name: "ZCode", paths: (h) => [path.join(h, ".zcode", "v2", "config.json")], extract: extractZCode },
]

interface MergedEndpoint {
	baseUrl: string;
	sources: Set<string>;
	protocols: Set<string>;
	apiKey?: string;
}

function pruneStore(now: number): void {
	for (const [id, entry] of endpointStore) {
		if (entry.expiresAt <= now) endpointStore.delete(id);
	}
}

/**
 * Resolve a short-lived import reference to the endpoint + key captured by
 * the last scan. Returns undefined once expired or unknown — callers turn
 * that into an "import expired, enter the key manually" error.
 */
export function resolveLocalKeyRef(ref: string, now: number = Date.now()): { baseUrl: string; apiKey: string } | undefined {
	pruneStore(now);
	const entry = endpointStore.get(ref);
	if (!entry || entry.expiresAt <= now) return undefined;
	return { baseUrl: entry.baseUrl, apiKey: entry.apiKey };
}

export function scanLocalConfigs(options: { home?: string; now?: number } = {}): LocalConfigScanResult {
	const home = options.home ?? os.homedir();
	const now = options.now ?? Date.now();
	pruneStore(now);

	const tools: ScannedLocalTool[] = [];
	const merged = new Map<string, MergedEndpoint>();
	const sourceFiles: Array<{ url: string; file: string }> = [];

	for (const spec of TOOL_SPECS) {
		const primary = spec.paths(home)[0]!;
		const entries = spec.extract(home);
		if (!entries.length) {
			const anyFileExists = spec.paths(home).some((file) => fs.existsSync(file));
			tools.push({ tool: spec.name, path: primary, status: anyFileExists ? "keyless" : "missing" });
			continue;
		}
		tools.push({ tool: spec.name, path: primary, status: "found" });
		for (const entry of entries) {
			const key = normalizeEndpointKey(entry.baseUrl);
			if (!key) continue;
			const existing = merged.get(key);
			const file = spec.paths(home).find((candidate) => fs.existsSync(candidate)) ?? primary;
			if (existing) {
				existing.sources.add(entry.source);
				existing.protocols.add(entry.protocol);
				if (!existing.apiKey && entry.apiKey) existing.apiKey = entry.apiKey;
				sourceFiles.push({ url: key, file });
			} else {
				merged.set(key, {
					baseUrl: entry.baseUrl,
					sources: new Set([entry.source]),
					protocols: new Set([entry.protocol]),
					apiKey: entry.apiKey,
				});
				sourceFiles.push({ url: key, file });
			}
		}
	}

	const endpoints: ScannedLocalEndpoint[] = [...merged.entries()].map(([, endpoint], index) => {
		const id = `lc_${now.toString(36)}_${index}_${Math.random().toString(36).slice(2, 6)}`;
		if (endpoint.apiKey && endpointStore.size < MAX_STORED_ENDPOINTS) {
			endpointStore.set(id, {
				baseUrl: endpoint.baseUrl,
				apiKey: endpoint.apiKey,
				sources: [...endpoint.sources],
				expiresAt: now + SCAN_TTL_MS,
			});
		}
		return {
			id,
			baseUrl: endpoint.baseUrl,
			sources: [...endpoint.sources],
			hasKey: Boolean(endpoint.apiKey),
			keyPreview: endpoint.apiKey ? maskKey(endpoint.apiKey) : "密钥在环境变量或未配置",
			protocols: [...endpoint.protocols],
		};
	});

	// Keyless endpoints sink to the bottom. "推荐" mirrors the newest config
	// touch overall: the most recently edited tool's file marks the endpoint
	// the user is actually using (single winner; shared files resolve to the
	// endpoint they were scanned for).
	let bestKey: string | null = null;
	let bestMtime = -1;
	for (const { url, file } of sourceFiles) {
		let mtime = 0;
		try {
			mtime = fs.statSync(file).mtimeMs;
		} catch {
			// unreadable stat loses the recency race; fine
		}
		if (mtime > bestMtime) {
			bestMtime = mtime;
			bestKey = url;
		}
	}
	const keyedCount = endpoints.filter((item) => item.hasKey).length;
	for (const endpoint of endpoints) {
		if (!endpoint.hasKey || keyedCount < 2) continue;
		if (bestKey && normalizeEndpointKey(endpoint.baseUrl) === bestKey) {
			endpoint.recommended = true;
		}
	}
	endpoints.sort((a, b) => Number(b.hasKey) - Number(a.hasKey));

	return { tools, endpoints };
}
