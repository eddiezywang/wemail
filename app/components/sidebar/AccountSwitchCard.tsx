// Copyright (c) 2026 Cloudflare, Inc.
// Modified for WeMail.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { useEffect, useState } from "react";
import { SenderAvatar } from "~/components/wemail/SenderAvatar";
import { useAccountTransitionStore } from "~/hooks/useAccountTransitionStore";

/**
 * reference-style previous-account identity card: slides in from the lower-left
 * (200ms / 6px, UI ease) right after an account switch, lingers 1.6s, then
 * fades back (120ms). Also renders the one-shot crossfade veil.
 */
export function AccountSwitchCard() {
	const previous = useAccountTransitionStore((s) => s.previous);
	const epoch = useAccountTransitionStore((s) => s.epoch);
	const veilEpoch = useAccountTransitionStore((s) => s.veilEpoch);
	const [entered, setEntered] = useState(false);
	const [leaving, setLeaving] = useState(false);

	useEffect(() => {
		if (!previous) return;
		setEntered(false);
		setLeaving(false);
		const enter = requestAnimationFrame(() => setEntered(true));
		const linger = window.setTimeout(() => setLeaving(true), 1600);
		return () => {
			cancelAnimationFrame(enter);
			window.clearTimeout(linger);
		};
	}, [epoch, previous]);

	// Crossfade veil: remounts on veilEpoch, fades out over 200ms.
	const [veilVisible, setVeilVisible] = useState(false);
	useEffect(() => {
		if (veilEpoch === 0) return;
		setVeilVisible(true);
		const raf = requestAnimationFrame(() => setVeilVisible(false));
		return () => cancelAnimationFrame(raf);
	}, [veilEpoch]);

	if (!previous && veilEpoch === 0) return null;

	return (
		<>
			{veilEpoch > 0 ? (
				<div
					key={veilEpoch}
					aria-hidden
					className={`pointer-events-none fixed inset-0 z-[55] bg-paper-2 transition-opacity duration-200 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:hidden ${veilVisible ? "opacity-100" : "opacity-0"}`}
					data-testid="account-switch-veil"
				/>
			) : null}
			{previous ? (
				<div
					key={epoch}
					className="fixed bottom-16 left-4 z-[56]"
					data-testid="account-switch-card"
				>
					<div
						className={`flex items-center gap-2.5 rounded-xl border border-edge bg-paper-2/95 px-3.5 py-2.5 shadow-[var(--shadow-3)] backdrop-blur
							transition-[opacity,transform] ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none
							${leaving ? "opacity-0 duration-[120ms]" : entered ? "opacity-100 translate-x-0 duration-200" : "opacity-0 -translate-x-2 duration-200"}`}
					>
						<SenderAvatar sender={previous.emailAddress || previous.name} displayName={previous.name} size={30} />
						<span className="min-w-0">
							<span className="block truncate text-sm font-medium text-ink">{previous.name}</span>
							<span className="block truncate text-meta text-ink-3">{previous.emailAddress}</span>
						</span>
					</div>
				</div>
			) : null}
		</>
	);
}
