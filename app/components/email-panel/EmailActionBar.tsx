// Copyright (c) 2026 Cloudflare, Inc.
// Modified for WeMail.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { useEffect, useState } from "react";
import SnoozeMenu from "~/components/SnoozeMenu";

interface EmailActionBarProps {
	onDone: () => void;
	onLater: (at: Date) => void;
	onStar: () => void;
	starred?: boolean;
	onReply: () => void;
}

/**
 * reference-style bottom-center reader action pill: 完成(E)│稍后(L)│星标(S)│回复(R),
 * each key shown as a corner badge. Enters once on mount (200ms, UI ease);
 * buttons press scale .985; transform/opacity only.
 */
export default function EmailActionBar({ onDone, onLater, onStar, starred, onReply }: EmailActionBarProps) {
	const [entered, setEntered] = useState(false);

	useEffect(() => {
		const id = requestAnimationFrame(() => setEntered(true));
		return () => cancelAnimationFrame(id);
	}, []);

	const item =
		"group relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-ui font-medium text-ink transition-colors duration-150 hover:bg-ink/5 active:scale-[.985] transition-transform motion-reduce:active:scale-none";
	const kbd =
		"inline-flex h-4 min-w-4 items-center justify-center rounded border border-edge px-0.5 text-[10px] font-normal leading-none text-ink/45 group-hover:text-ink/70 transition-colors duration-150";

	return (
		<div
			className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center"
			data-testid="email-action-bar"
		>
			<div
				className={`pointer-events-auto flex items-center gap-0.5 rounded-full border border-edge bg-paper-2/95 py-1 shadow-[var(--shadow-3)] pl-1.5 pr-2 backdrop-blur
					transition-[opacity,transform] duration-200 ease-[cubic-bezier(.2,.8,.2,1)]
					motion-reduce:transition-none ${entered ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"}`}
			>
				<button type="button" className={item} onClick={onDone} data-testid="action-bar-done">
					完成
					<span className={kbd}>E</span>
				</button>
				<SnoozeMenu title="稍后处理" align="center" onPick={onLater}>
					<button type="button" className={item} data-testid="action-bar-later">
						稍后
						<span className={kbd}>L</span>
					</button>
				</SnoozeMenu>
				<button type="button" className={item} onClick={onStar} data-testid="action-bar-star">
					{starred ? "取消星标" : "星标"}
					<span className={kbd}>S</span>
				</button>
				<span className="mx-0.5 h-4 w-px bg-edge" aria-hidden />
				<button type="button" className={item} onClick={onReply} data-testid="action-bar-reply">
					回复
					<span className={kbd}>R</span>
				</button>
			</div>
		</div>
	);
}
