// Copyright (c) 2026 Cloudflare, Inc.
// Modified for WeMail.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { useState } from "react";
import { SenderAvatar } from "./SenderAvatar";

/** Domains whose favicon failed this session — don't re-request them. */
const failedDomains = new Set<string>();

/** sender ("Name <a@b.c>" or "a@b.c") → registrable domain for the favicon service. */
export function senderDomain(sender: string): string | null {
	const addr = sender.match(/<([^>]+)>/)?.[1]?.trim() ?? sender.trim();
	const domain = addr.split("@").pop()?.trim().toLowerCase() ?? "";
	return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain) ? domain : null;
}

/**
 * Brand-icon avatar for greeting badges: renders the sender domain's favicon
 * (public favicon service; the public account's network decides reachability)
 * and falls back to the deterministic gradient+initial avatar on failure.
 * Display-only <img> — no byte fetching, no proxy needed. Internal accounts
 * never mount this (internal mode renders no badges at all).
 */
export function FaviconAvatar({ sender, size = 18, className }: { sender: string; size?: number; className?: string }) {
	const domain = senderDomain(sender);
	const [failed, setFailed] = useState(() => (domain ? failedDomains.has(domain) : true));

	if (!domain || failed) return <SenderAvatar sender={sender} size={size} className={className} />;

	return (
		<img
			src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`}
			width={size}
			height={size}
			alt=""
			loading="lazy"
			data-testid="favicon-avatar"
			data-domain={domain}
			className={`rounded-full object-cover ring-1 ring-paper-2 bg-paper-2 ${className ?? ""}`}
			onError={() => {
				failedDomains.add(domain);
				setFailed(true);
			}}
		/>
	);
}
