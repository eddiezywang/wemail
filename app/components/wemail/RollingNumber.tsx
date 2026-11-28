// Copyright (c) 2026 Cloudflare, Inc.
// Modified for WeMail.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/**
 * reference-style odometer roll for inline counts (greeting 数字滚动, analysis §3-2).
 * Each digit is a vertical strip translated to the current digit —
 * transform-only, 300ms contract ease, motion-reduce snaps.
 */
export function RollingNumber({ value }: { value: number }) {
	const safe = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
	return (
		<span className="inline-flex overflow-hidden align-top" aria-label={String(safe)} data-testid="rolling-number" data-value={safe}>
			{String(safe).split("").map((d, i) => (
				<span key={`${i}-${d === "0" ? "0" : String(safe).length}`} className="inline-block h-[1em] w-[0.62em] overflow-hidden" aria-hidden>
					<span
						className="flex flex-col tabular-nums transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
						style={{ transform: `translateY(-${Number(d)}em)` }}
					>
						{DIGITS.map((n) => (
							<span key={n} className="h-[1em] leading-[1em]">
								{n}
							</span>
						))}
					</span>
				</span>
			))}
		</span>
	);
}
