// Copyright (c) 2026 Cloudflare, Inc.
// Modified for WeMail.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { useEffect, useRef, useState } from "react";
import { CircleNotchIcon } from "@phosphor-icons/react/CircleNotch";
import { PaperPlaneTiltIcon } from "@phosphor-icons/react/PaperPlaneTilt";
import { CheckIcon } from "@phosphor-icons/react/Check";
import { useSendStatusStore, type SendStatusPhase } from "~/hooks/useSendStatusStore";

/**
 * reference-style top-center send-status pill: spinner + 正在发送 + 撤销 during the
 * undo window, then paper-plane 正在发送, then ✓ 已发送 (green check).
 * Timings measured from reference @60fps (COMPETITOR-INTERACTION-ANALYSIS §7):
 * entry ≈150ms fade-in-place; phase swap = 120ms content crossfade (the reference client also
 * collapses pill width — skipped: contract animates transform/opacity only);
 * exit ≈250ms fade.
 */
export function SendStatusCapsule() {
	const phase = useSendStatusStore((s) => s.phase);
	const onUndo = useSendStatusStore((s) => s.onUndo);
	// Exit fade re-renders with phase null; show the last real frame instead
	// of falling through the null branch (which rendered a bogus 已发送).
	const lastPhaseRef = useRef<Exclude<SendStatusPhase, null>>("hold");
	if (phase) lastPhaseRef.current = phase;
	const shown = phase ?? lastPhaseRef.current;
	const [render, setRender] = useState<boolean | null>(null);
	const [entered, setEntered] = useState(false);

	useEffect(() => {
		if (phase) {
			setRender(true);
			const id = requestAnimationFrame(() => setEntered(true));
			return () => cancelAnimationFrame(id);
		}
		// phase → null: play the ~250ms exit fade, then unmount.
		setEntered(false);
		const t = render ? window.setTimeout(() => setRender(false), 250) : undefined;
		return () => window.clearTimeout(t);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [phase]);

	if (!render) return null;

	return (
		<div
			role="status"
			aria-live="polite"
			className="fixed left-1/2 top-3 z-[60] -translate-x-1/2"
			data-testid="send-status-capsule"
			data-phase={shown}
		>
			<div
				className={`flex items-center gap-2.5 rounded-full border border-edge bg-paper-2/95 px-4 py-2 text-ui shadow-[var(--shadow-3)] backdrop-blur
					transition-opacity duration-150 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none
					${entered ? "opacity-100" : "opacity-0"}`}
			>
				<span
					key={shown}
					className="flex items-center gap-2.5 motion-safe:animate-[wm-capsule-swap_120ms_cubic-bezier(.2,.8,.2,1)]"
				>
				{shown === "hold" ? (
					<>
						<CircleNotchIcon size={14} weight="bold" className="shrink-0 animate-spin motion-reduce:animate-none text-ink/60" />
						<span className="font-medium text-ink">正在发送</span>
						{onUndo ? (
							<>
								<span className="h-3.5 w-px bg-edge" aria-hidden />
								<button
									type="button"
									onClick={onUndo}
									className="rounded-full px-1 font-medium text-coral transition-transform duration-[90ms] hover:opacity-80 active:scale-[.985]"
									data-testid="send-undo"
								>
									撤销
								</button>
							</>
						) : null}
					</>
				) : (
					<>
						{/* enqueue ≠ SMTP accepted — the queue toast is the honest label */}
						{shown === "done" ? (
							<CheckIcon size={14} weight="bold" className="shrink-0 text-green" />
						) : (
							<PaperPlaneTiltIcon size={14} weight="fill" className="shrink-0 text-ink/60" />
						)}
						<span className="font-medium text-ink">{shown === "delivering" ? "正在发送" : "已加入发件队列"}</span>
					</>
				)}
				</span>
			</div>
		</div>
	);
}
