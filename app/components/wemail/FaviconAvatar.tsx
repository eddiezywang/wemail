// Copyright (c) 2026 Cloudflare, Inc.
// Modified for WeMail.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { useState } from "react";
import { SenderAvatar } from "./SenderAvatar";

/** favicon 拉取阶段：s2 → 域名直连 favicon.ico → 渐变首字母。 */
type Stage = "s2" | "direct" | "fallback";
/** 完全失败的域名（两个源都 404）——本会话不再重试。 */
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
	const [stage, setStage] = useState<Stage>(() => (domain && failedDomains.has(domain) ? "fallback" : "s2"));

	if (!domain || stage === "fallback") return <SenderAvatar sender={sender} size={size} className={className} />;

	const src =
		stage === "s2"
			? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`
			: `https://${domain}/favicon.ico`;

	return (
		<img
			src={src}
			width={size}
			height={size}
			alt=""
			loading="lazy"
			data-testid="favicon-avatar"
			data-domain={domain}
			data-stage={stage}
			className={`rounded-full object-cover ring-1 ring-paper-2 bg-paper-2 ${className ?? ""}`}
			onError={() => {
				if (stage === "s2") setStage("direct");
				else {
					failedDomains.add(domain);
					setStage("fallback");
				}
			}}
		/>
	);
}
