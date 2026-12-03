// Copyright (c) 2026 Cloudflare, Inc.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import type { MailReceiptStatus } from "../../../shared/wemail/mail";

function pad2(n: number): string {
	return n.toString().padStart(2, "0");
}

/**
 * Quiet status text for a sent mail's receipt: `已读 · 12/04 09:12` when a
 * displayed MDN exists, `已送达` / `送达失败` for DSN outcomes. Handled-but-
 * unread MDNs (deleted/processed) and unknown values surface nothing — no
 * noise for states the task doesn't ask to show.
 */
export function mailReceiptLabel(receipt: MailReceiptStatus | null | undefined): string {
	if (!receipt) return "";
	if (receipt.action === "displayed") {
		const date = new Date(receipt.receivedAt);
		if (!Number.isNaN(date.getTime())) {
			return `已读 · ${pad2(date.getMonth() + 1)}/${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
		}
		return "已读";
	}
	if (receipt.action === "delivered") return "已送达";
	if (receipt.action === "failed") return "送达失败";
	return "";
}

/** Same quiet pill style as the 稍后回来 list chip — no new colours. */
export function MailReceiptChip({ receipt, className }: {
	receipt: MailReceiptStatus | null | undefined;
	className?: string;
}) {
	const label = mailReceiptLabel(receipt);
	if (!label) return null;
	return (
		<span
			data-testid="mail-receipt-chip"
			className={className ?? "shrink-0 rounded-full border border-edge px-1.5 text-meta leading-4 text-ink-3"}
		>
			{label}
		</span>
	);
}
