// Copyright (c) 2026 Cloudflare, Inc.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { describe, expect, it } from "vitest";
import { layoutVirtualMailRows } from "./_workbench";
import type { Email } from "~/types";

function email(partial: Partial<Email> & { id: string; date: string }): Email {
	return {
		subject: "Subject",
		sender: "张三 <zhang@example.com>",
		read: false,
		starred: false,
		...partial,
	} as Email;
}

// 待读 = newsletter hints;来信 = person-like sender;通知 = bare/no-reply + read
const letters = [
	email({ id: "l1", date: "2026-11-20T10:00:00Z" }),
	email({ id: "l2", date: "2026-11-21T10:00:00Z" }),
];
const readingAcrossMonths = [
	email({ id: "r-new", date: "2026-11-18T10:00:00Z", sender: "Weekly Digest <news@example.com>" }),
	email({ id: "r-old", date: "2026-09-02T10:00:00Z", sender: "Weekly Digest <news@example.com>" }),
];
const notifications = [
	email({ id: "n1", date: "2026-11-19T10:00:00Z", sender: "no-reply@service.com" }),
];

describe("layoutVirtualMailRows — 待读区按月归档 (对标 5.B-14)", () => {
	it("leaves no triage section when all inbox notifications are read", () => {
		const { rows } = layoutVirtualMailRows(
			notifications.map((notification) => ({ ...notification, read: true })),
			new Set(),
			false,
			{ grouping: "zone", greeting: true, internalMode: true },
		);
		expect(rows.map((row) => row.kind)).toEqual(["greeting"]);
	});
	it("splits the reading zone into month sub-headers when it spans months", () => {
		const { rows } = layoutVirtualMailRows(
			[...letters, ...readingAcrossMonths, ...notifications],
			new Set(),
			false,
			{ grouping: "zone" },
		);
		const headers = rows.filter((r) => r.kind === "header");
		const labels = headers.map((h) => h.label);
		// zone headers stay: 来信 / 待读 / 通知
		expect(labels).toContain("来信");
		expect(labels).toContain("待读");
		expect(labels).toContain("通知");
		// month sub-headers exist under 待读 (十一月 + 九月), no month headers under 来信/通知
		const monthHeaders = headers.filter((h) => h.bucketKey.startsWith("zone:reading:"));
		expect(monthHeaders.length).toBe(2);
		expect(monthHeaders.map((h) => h.bucketKey)).toEqual([
			expect.stringMatching(/zone:reading:\d{4}-10$/),
			expect.stringMatching(/zone:reading:\d{4}-8$/),
		]);
		// no month sub-headers for other zones
		expect(headers.some((h) => h.bucketKey.startsWith("zone:letters:"))).toBe(false);
		expect(headers.some((h) => h.bucketKey.startsWith("zone:notifications:"))).toBe(false);
		// mails stay present under both months
		expect(rows.some((r) => r.kind === "mail" && r.email.id === "r-new")).toBe(true);
		expect(rows.some((r) => r.kind === "mail" && r.email.id === "r-old")).toBe(true);
	});

	it("keeps the reading zone flat when it sits in a single month", () => {
		const { rows } = layoutVirtualMailRows(
			[
				email({ id: "r1", date: "2026-11-05T10:00:00Z", sender: "Weekly Digest <news@example.com>" }),
				email({ id: "r2", date: "2026-11-12T10:00:00Z", sender: "Weekly Digest <news@example.com>" }),
			],
			new Set(),
			false,
			{ grouping: "zone" },
		);
		expect(rows.some((r) => r.kind === "header" && r.bucketKey.startsWith("zone:reading:"))).toBe(false);
		expect(rows.filter((r) => r.kind === "mail").length).toBe(2);
	});

	it("hides a collapsed month's mails but keeps the zone", () => {
		const emails = [...readingAcrossMonths];
		const { rows } = layoutVirtualMailRows(emails, new Set(), false, { grouping: "zone" });
		const monthHeaders = rows.filter(
			(r) => r.kind === "header" && r.bucketKey.startsWith("zone:reading:"),
		) as Extract<(typeof rows)[number], { kind: "header" }>[];
		const november = monthHeaders.find((h) => h.bucketKey.endsWith("-10"))!;
		const { rows: collapsedRows } = layoutVirtualMailRows(
			emails,
			new Set([november.bucketKey]),
			false,
			{ grouping: "zone" },
		);
		const ids = collapsedRows.filter((r) => r.kind === "mail").map((r) => (r as { email: Email }).email.id);
		expect(ids).not.toContain("r-new");
		expect(ids).toContain("r-old");
	});
});
