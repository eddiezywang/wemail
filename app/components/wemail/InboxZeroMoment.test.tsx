import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InboxZeroMoment } from "./InboxZeroMoment";
import { useAccountTodos } from "~/queries/todos";
import { useCurrentAccount } from "~/queries/currentAccount";

vi.mock("~/queries/todos", () => ({
	useAccountTodos: vi.fn(),
}));
vi.mock("~/queries/currentAccount", () => ({
	useCurrentAccount: vi.fn(),
}));

const mockedTodos = vi.mocked(useAccountTodos);
const mockedAccount = vi.mocked(useCurrentAccount);

beforeEach(() => {
	mockedAccount.mockReturnValue({ data: { account: { id: "acct-1", displayName: "edd", emailAddress: "edd@163.com" } } } as never);
	mockedTodos.mockReturnValue({ data: { pages: [{ totalCount: 0, todos: [], hasMore: false }], todos: [], hasMore: false } } as never);
});

// Router probe: the todo hint must navigate (a plain hash href silently did nothing).
function LocationProbe() {
	return <div data-testid="location-probe">{useLocation().pathname}</div>;
}
const renderMoment = (ui: React.ReactElement) =>
	render(<MemoryRouter><LocationProbe />{ui}</MemoryRouter>);

const folders = [
	{ id: "银行", name: "银行", unreadCount: 32 },
	{ id: "广告邮件", name: "广告邮件", unreadCount: 30 },
];

describe("InboxZeroMoment", () => {
	it("renders the calm headline and one primary CTA carrying the folder total", () => {
		renderMoment(<InboxZeroMoment accountName="edd" otherFolders={folders} onOpenFolder={vi.fn()} />);
		expect(screen.getByText("今天很干净。")).toBeTruthy();
		const cta = screen.getByTestId("inbox-zero-cta");
		expect(cta.textContent).toContain("62");
	});

	it("omits the CTA when other folders hold no unread", () => {
		renderMoment(<InboxZeroMoment accountName="edd" otherFolders={[]} />);
		expect(screen.queryByTestId("inbox-zero-cta")).toBeNull();
	});

	it("CTA opens All Mail via onOpenFolder", () => {
		const onOpenFolder = vi.fn();
		renderMoment(<InboxZeroMoment accountName="edd" otherFolders={folders} onOpenFolder={onOpenFolder} />);
		fireEvent.click(screen.getByTestId("inbox-zero-cta"));
		expect(onOpenFolder).toHaveBeenCalledWith("all-mail");
	});

	it("shows the AI todo hint only when open todos exist", () => {
		mockedTodos.mockReturnValue({ data: { pages: [{ totalCount: 2, todos: [], hasMore: false }], todos: [], hasMore: false } } as never);
		const { unmount } = renderMoment(<InboxZeroMoment accountName="edd" otherFolders={[]} />);
		expect(screen.getByTestId("inbox-zero-ai-hint")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "查看" }));
		expect(screen.getByTestId("location-probe")).toHaveTextContent("/todos");
		unmount();

		mockedTodos.mockReturnValue({ data: { pages: [{ totalCount: 0, todos: [], hasMore: false }], todos: [], hasMore: false } } as never);
		renderMoment(<InboxZeroMoment accountName="edd" otherFolders={[]} />);
		expect(screen.queryByTestId("inbox-zero-ai-hint")).toBeNull();
	});
});
