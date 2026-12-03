import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import type { Email } from "~/types";
import SingleMessageView, { SingleMessageActions } from "./SingleMessageView";

vi.mock("~/components/EmailAttachmentList", () => ({
	default: (props: { attachments?: Email["attachments"] }) => (
		<div data-testid="attachment-list" data-count={props.attachments?.length ?? 0} />
	),
}));

vi.mock("~/components/email-panel/EmailBodyRenderer", () => ({
	default: () => <iframe title="mail body" />,
}));

vi.mock("~/components/SnoozeMenu", () => ({
	default: ({ children }: { children: React.ReactNode }) => children,
}));

const email: Email = {
	id: "message-1",
	subject: "Subject",
	sender: "sender@example.com",
	recipient: "me@example.com",
	date: "2026-07-17T10:00:00.000Z",
	read: true,
	starred: false,
	body: "<p>Hello</p>",
	bodyHtml: "<p>Hello</p>",
	attachments: [],
};

describe("SingleMessageView content layout", () => {
	test("renders attachments before the message body without duplicating header metadata", () => {
		render(
			<SingleMessageView
				email={email}
				mailboxId="mailbox-1"
				onPreviewImage={vi.fn()}
			/>,
		);

		const attachments = screen.getByTestId("attachment-list");
		const body = screen.getByTitle("mail body");
		expect(screen.queryByTestId("single-message-primary-meta")).not.toBeInTheDocument();
		expect(
			attachments.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
	});

	test("renders and invokes the reply-all action when supplied", () => {
		const onReplyAll = vi.fn();
		render(<SingleMessageActions onReplyAll={onReplyAll} />);

		fireEvent.click(screen.getByRole("button", { name: "回复所有人" }));
		expect(onReplyAll).toHaveBeenCalledOnce();
	});
});

describe("embedded forwarded message cards", () => {
	const forwardedEmail: Email = {
		...email,
		attachments: [
			{ id: "att-1", filename: "forwarded.eml", mimetype: "message/rfc822", size: 120 },
		],
		embeddedMessages: [{
			attachmentId: "att-1",
			from: { name: "张三", email: "zhang@example.com" },
			to: [{ email: "me@example.com" }],
			date: "2026-05-01T08:00:00.000Z",
			subject: "内部主题",
			preview: "内部预览文本，折叠时单行显示，展开后完整展示。",
		}],
	};

	test("collapsed by default, expands in place, and hides the duplicate .eml chip", () => {
		render(
			<SingleMessageView
				email={forwardedEmail}
				mailboxId="mailbox-1"
				onPreviewImage={vi.fn()}
			/>,
		);

		const card = screen.getByLabelText("展开转发的邮件");
		expect(card.getAttribute("aria-expanded")).toBe("false");
		expect(screen.getByText(/张三/)).toBeInTheDocument();
		expect(screen.getByText(/内部主题/)).toBeInTheDocument();
		expect(screen.queryByText("下载原始邮件 (.eml)")).not.toBeInTheDocument();
		// The raw .eml must not appear twice: card + attachment strip chip.
		expect(screen.getByTestId("attachment-list").getAttribute("data-count")).toBe("0");

		fireEvent.click(card);

		expect(screen.getByLabelText("收起转发的邮件").getAttribute("aria-expanded")).toBe("true");
		expect(
			screen.getByText("内部预览文本，折叠时单行显示，展开后完整展示。"),
		).toBeInTheDocument();
		expect(screen.getByText("下载原始邮件 (.eml)")).toBeInTheDocument();
	});
});
