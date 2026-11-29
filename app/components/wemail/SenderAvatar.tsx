// Copyright (c) 2026 Cloudflare, Inc.
// Modified for WeMail.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

/**
 * Deterministic fallback avatar for senders without a real photo. Identity
 * = the EMAIL ADDRESS (so "Qoder <notice@qoder.com>" and the bare
 * "notice@qoder.com" render the same avatar), pastel gradient hashed from
 * the address, letter from the local part. Same sender → same avatar
 * everywhere (list rows, greeting badges, palette, reader header).
 * Gradients avoid violet hues per the design contract.
 */

import { useSenderNameCache } from "~/hooks/useSenderNameCache";

const PALETTE: ReadonlyArray<readonly [string, string]> = [
	["#7dd3c8", "#3fb8a3"], // mint
	["#8fc9f0", "#4d9de0"], // sky
	["#f5c98a", "#e8a04c"], // amber
	["#f4a6a0", "#e2706b"], // coral
	["#9ad5b5", "#5cae8c"], // green
	["#f3b7c6", "#e284a0"], // rose
	["#f7d9a0", "#ecb56a"], // peach
	["#a5d8e6", "#63b6cb"], // cyan
	["#c3dfa0", "#93c46c"], // lime
	["#f0b9d8", "#d98cc0"], // pink
	["#aecbe8", "#7ea6cc"], // steel blue
	["#d9c9a8", "#b39c72"], // sand
];

/** The email address part of `"Name" <a@b.c>` / `Name <a@b.c>` / bare forms. */
export function senderAddress(sender: string): string {
	const angled = sender.match(/<([^>]+)>/);
	if (angled) return angled[1].trim().toLowerCase();
	if (sender.includes("@")) return sender.trim().toLowerCase();
	return sender.trim().toLowerCase();
}

export function senderGradientKey(sender: string): number {
	let hash = 5381;
	const s = senderAddress(sender);
	for (let i = 0; i < s.length; i++) {
		hash = ((hash << 5) + hash + s.charCodeAt(i)) | 0;
	}
	return Math.abs(hash) % PALETTE.length;
}

export function senderInitial(sender: string, cachedName?: string): string {
	// Display name wins: cached enrichment first (the detail view teaches the
	// list), then the string's own name; bare addresses fall back to the
	// local part ("17371292896" → 1).
	const named = cachedName ?? sender.match(/^\s*"?([^"<]+?)"?\s*</)?.[1]?.trim();
	if (named) {
		const ch = Array.from(named).find((c) => /\p{L}|\p{N}/u.test(c));
		if (ch) return ch.toLocaleUpperCase();
	}
	const address = senderAddress(sender);
	// Bare machine addresses: derive from the domain (same brand word as
	// senderLabel), never from mangled local parts (noreply_at_... → N).
	// Digit-leading locals are personal identities (17371292896@163.com,
	// 10086@qq.com) — the domain brand would read as a wrong letter (C!).
	if (address.includes("@")) {
		const local = address.split("@")[0] ?? "";
		if (/^\d/.test(local)) {
			const digit = Array.from(local).find((c) => /\p{N}/u.test(c));
			if (digit) return digit.toLocaleUpperCase();
		}
		const domain = address.split("@").pop() ?? "";
		if (domain.includes(".")) {
			const brand = domain.split(".").slice(-2).join(".");
			const ch = Array.from(brand).find((c) => /\p{L}/u.test(c));
			if (ch) return ch.toLocaleUpperCase();
		}
	}
	const local = address.split("@")[0] ?? "";
	const ch = Array.from(local).find((c) => /\p{L}|\p{N}/u.test(c));
	return (ch ?? "?").toLocaleUpperCase();
}

/**
 * Human-readable sender text: display name wins; bare machine addresses
 * (noreply@em.openai.com) degrade to the registrable domain instead of a
 * raw mangled local part. the reference client uses fallback avatars + aggregation; this is
 * our readable equivalent for the text slot.
 */
export function senderLabel(sender: string, cachedName?: string): string {
	const named = cachedName ?? sender.match(/^\s*"?([^"<]+?)"?\s*</)?.[1]?.trim();
	if (named) return named;
	const address = senderAddress(sender);
	const domain = address.split("@").pop() ?? "";
	if (address.includes("@") && domain.includes(".")) {
		const labels = domain.split(".");
		return labels.slice(-2).join(".");
	}
	return sender.trim();
}

/** Reactive variant: reads the sender-name cache (list rows / reader header). */
export function useSenderLabel(sender: string): string {
	const cachedName = useSenderNameCache((s) => s.names[senderAddress(sender)]);
	return senderLabel(sender, cachedName);
}

interface SenderAvatarProps {
	sender: string;
	/** Known display name (e.g. the account profile name) — wins over every
	 * derivation; the identity hash still keys on the email address. */
	displayName?: string;
	size?: number;
	className?: string;
}

export function SenderAvatar({ sender, displayName: knownName, size = 28, className }: SenderAvatarProps) {
	const address = senderAddress(sender);
	const cachedName = useSenderNameCache((s) => s.names[address]);
	const [from, to] = PALETTE[senderGradientKey(sender)];
	const initial = senderInitial(sender, cachedName ?? knownName);
	return (
		<span
			aria-hidden
			className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-medium ${className ?? ""}`}
			style={{
				width: size,
				height: size,
				background: `linear-gradient(135deg, ${from}, ${to})`,
				fontSize: Math.max(10, Math.round(size * 0.42)),
				color: "rgba(28, 25, 23, 0.62)",
			}}
			data-testid="sender-avatar"
			data-sender-hash={senderGradientKey(sender)}
		>
			{initial}
		</span>
	);
}

export default SenderAvatar;
