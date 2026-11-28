// Copyright (c) 2026 Cloudflare, Inc.
// Modified for WeMail.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { create } from "zustand";

const STORAGE_KEY = "wemail.senderNames.v1";

/**
 * Address → best-known display name. The list query often only carries the
 * bare address while the detail fetch resolves the full display name; the
 * detail view writes here and every avatar/label upgrades list-wide.
 * Persisted to localStorage so the enrichment survives restarts.
 */
interface SenderNameCacheState {
	names: Record<string, string>;
	remember: (address: string, name: string) => void;
}

function readInitial(): Record<string, string> {
	if (typeof window === "undefined") return {};
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		return raw ? (JSON.parse(raw) as Record<string, string>) : {};
	} catch {
		return {};
	}
}

function persist(names: Record<string, string>) {
	try {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(names));
	} catch {
		// Best-effort enrichment cache.
	}
}

export const useSenderNameCache = create<SenderNameCacheState>((set, get) => ({
	names: readInitial(),
	remember: (address, name) => {
		const key = address.trim().toLowerCase();
		if (!key || !name) return;
		if (get().names[key] === name) return;
		const names = { ...get().names, [key]: name };
		set({ names });
		persist(names);
	},
}));
