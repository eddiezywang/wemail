// Copyright (c) 2026 Cloudflare, Inc.
// Modified for WeMail.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import CommandPalette from "./CommandPalette";
import { useUIStore } from "~/hooks/useUIStore";
import {
	_clearAllCommandsForTesting,
	registerCommand,
} from "~/lib/commandPalette";
import api from "~/services/api";
import { useCurrentAccount } from "~/queries/currentAccount";

vi.mock("~/services/api", () => ({
	default: { searchEmails: vi.fn(), getEmail: vi.fn() },
}));
vi.mock("~/queries/currentAccount", () => ({
	useCurrentAccount: () => ({ data: { account: { id: "acct-1" } } }),
}));

function renderPalette(ui: React.ReactElement) {
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false } },
	});
	return render(
		<MemoryRouter initialEntries={["/"]}>
			<QueryClientProvider client={client}>{ui}</QueryClientProvider>
		</MemoryRouter>,
	);
}

describe("CommandPalette", () => {
	beforeEach(() => {
		_clearAllCommandsForTesting();
		Element.prototype.scrollIntoView = vi.fn();
		useUIStore.setState({ isCommandPaletteOpen: true });
	});

	afterEach(() => {
		_clearAllCommandsForTesting();
		useUIStore.setState({ isCommandPaletteOpen: false });
	});

	it("queries mail groups by keyword (params.query) and resolves attachment filenames from details", async () => {
		// Integration contract: searchDesktopEmails reads params.query (not "q"),
		// and search summaries carry no attachment names — the palette must
		// fetch details to name attachments.
		vi.mocked(api.searchEmails).mockImplementation((async (_mailboxId: string, params: Record<string, string>) => {
			expect(params.query).toBe("发票");
			return { emails: [{ id: "mail-att-1", sender: "Bill <billing@corp.com>", subject: "月度账单", attachments: [] }], totalCount: 1, unreadCount: 0, hasMore: false, nextCursor: undefined };
		}) as never);
		vi.mocked(api.getEmail).mockResolvedValue({
			id: "mail-att-1",
			sender: "Bill <billing@corp.com>",
			subject: "月度账单",
			attachments: [{ id: "a1", filename: "发票-2026.pdf", size: 1024, contentType: "application/pdf" }],
		} as never);

		renderPalette(<CommandPalette />);
		fireEvent.change(screen.getByTestId("command-palette-input"), {
			target: { value: "发票" },
		});
		expect(await screen.findByText(/发票-2026.pdf/)).toBeInTheDocument();
		expect(vi.mocked(api.getEmail)).toHaveBeenCalledWith("acct-1", "mail-att-1", expect.anything());
		const searchCalls = vi.mocked(api.searchEmails).mock.calls;
		expect(searchCalls.length).toBeGreaterThan(0);
		for (const call of searchCalls) {
			expect(call[1].query).toBe("发票");
			expect(call[1].q).toBeUndefined();
		}
	});

	it("runs the command for the clicked row", async () => {
		const first = vi.fn();
		const second = vi.fn();
		registerCommand({
			id: "test.first",
			title: "First command",
			section: "Test",
			handler: first,
		});
		registerCommand({
			id: "test.second",
			title: "Second command",
			section: "Test",
			handler: second,
		});

		renderPalette(<CommandPalette />);

		// Non-empty query shows the 命令 group with the registered commands.
		fireEvent.change(screen.getByTestId("command-palette-input"), {
			target: { value: "command" },
		});

		act(() => {
			fireEvent.click(screen.getByRole("option", { name: "Second command" }));
		});

		await waitFor(() => expect(second).toHaveBeenCalledTimes(1));
		expect(first).not.toHaveBeenCalled();
	});

	it("does not run a command while Enter commits IME input", async () => {
		const handler = vi.fn();
		registerCommand({ id: "test.search", title: "搜索邮件", handler });
		renderPalette(<CommandPalette />);
		const input = screen.getByRole("combobox", { name: "搜索命令" });
		// A query is needed so the 命令 group (and its runnable row) exists; the
		// search anchor is row 0, so move down to the command first.
		fireEvent.change(input, { target: { value: "搜索" } });
		fireEvent.keyDown(input, { key: "ArrowDown" });
		fireEvent.keyDown(input, { key: "Enter", isComposing: true });
		expect(handler).not.toHaveBeenCalled();
		expect(input).toBeInTheDocument();
		fireEvent.keyDown(input, { key: "Enter" });
		await waitFor(() => expect(handler).toHaveBeenCalledTimes(1));
	});

	it("highlights direct substring matches in coral", () => {
		registerCommand({
			id: "test.search",
			title: "搜索邮件",
			section: "Test",
			handler: vi.fn(),
		});

		renderPalette(<CommandPalette />);
		fireEvent.change(screen.getByTestId("command-palette-input"), {
			target: { value: "邮件" },
		});

		const mark = document.querySelector("mark");
		expect(mark).not.toBeNull();
		expect(mark).toHaveTextContent("邮件");
	});

	it("shows a rich empty state whose suggestions run real commands", async () => {
		const handler = vi.fn();
		registerCommand({
			id: "test.search",
			title: "搜索邮件",
			section: "Test",
			handler,
		});

		renderPalette(<CommandPalette />);
		fireEvent.change(screen.getByTestId("command-palette-input"), {
			target: { value: "zzz不存在" },
		});

		const empty = screen.getByTestId("command-palette-empty");
		expect(empty).toHaveTextContent("试试这些");
		const suggestion = within(empty).getAllByRole("button")[0];
		expect(suggestion).toHaveTextContent("搜索邮件");

		await act(async () => {
			fireEvent.click(suggestion);
		});
		await waitFor(() => expect(handler).toHaveBeenCalledTimes(1));
	});

	it("shows the search-mail anchor row first for any query", async () => {
		renderPalette(<CommandPalette />);
		fireEvent.change(screen.getByTestId("command-palette-input"), {
			target: { value: "fog" },
		});

		const anchor = await screen.findByText(/搜索邮件 “fog”/);
		expect(anchor).toBeInTheDocument();
		// The anchor is the first selectable row.
		expect(document.querySelector('[data-cmd-index="0"]')).toHaveTextContent("搜索邮件");
	});

	it("empty query shows the GoTo navigation group", async () => {
		registerCommand({
			id: "goto.inbox",
			title: "收件箱",
			section: "直达",
			handler: vi.fn(),
		});
		registerCommand({
			id: "test.other",
			title: "其他命令",
			section: "Test",
			handler: vi.fn(),
		});

		renderPalette(<CommandPalette />);

		// 直达 group visible; Test-section commands stay hidden at empty query.
		expect(screen.getByRole("option", { name: "收件箱" })).toBeInTheDocument();
		expect(screen.queryByRole("option", { name: "其他命令" })).toBeNull();
	});
});
