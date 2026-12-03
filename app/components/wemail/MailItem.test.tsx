// Copyright (c) 2026 Cloudflare, Inc.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MailItem } from "./MailItem";

const baseProps = {
	id: "msg-1",
	sender: "Alice",
	subject: "Q3 plan",
	snippet: "Here is the rough outline for the…",
	date: "Apr 25",
};

describe("MailItem", () => {
	it("renders sender, subject and date without exposing body text", () => {
		render(<MailItem {...baseProps} />);
		const row = screen.getByTestId("mail-item");
		expect(row).toHaveTextContent("Alice");
		expect(row).toHaveTextContent("Q3 plan");
		expect(row).not.toHaveTextContent("Here is the rough outline");
		expect(row).toHaveTextContent("Apr 25");
		expect(row).toHaveAttribute("data-selected", "false");
	});

	it("marks the row whose detail is open as selected", () => {
		render(<MailItem {...baseProps} selected />);
		const row = screen.getByTestId("mail-item");
		expect(row).toHaveAttribute("data-selected", "true");
	});

	it("exposes data-testid='mail-item' and forwards id", () => {
		render(<MailItem {...baseProps} />);
		const row = screen.getByTestId("mail-item");
		expect(row).toHaveAttribute("data-id", "msg-1");
	});

	it("applies virtual positioning to the interactive row", () => {
		render(
			<MailItem
				{...baseProps}
				className="absolute left-0 right-0"
				style={{ top: 148, height: 104 }}
			/>,
		);
		const row = screen.getByTestId("mail-item");
		expect(row).toHaveClass("absolute", "left-0", "right-0");
		expect(row).toHaveStyle({ top: "148px", height: "104px" });
	});

	it("shows unread indicator when unread is true", () => {
		render(<MailItem {...baseProps} unread />);
		const dot = screen.getByTestId("mail-item-unread");
		expect(dot.className).toMatch(/bg-coral/);
		expect(screen.getByTestId("mail-item")).toHaveAttribute(
			"data-unread",
			"true",
		);
	});

	it("hides unread indicator when unread is false", () => {
		render(<MailItem {...baseProps} unread={false} />);
		const dot = screen.getByTestId("mail-item-unread");
		expect(dot.className).toMatch(/bg-transparent/);
		expect(dot).toHaveClass("h-0", "w-0");
	});

	it("does not render a snippet line", () => {
		render(<MailItem {...baseProps} snippet="" />);
		expect(screen.getByTestId("mail-item")).not.toHaveTextContent(
			"Here is the rough outline",
		);
	});

	it("renders attachment marker when hasAttachment is true", () => {
		render(<MailItem {...baseProps} hasAttachment />);
		// Signals render in both the compact and expanded row layouts; the CSS
		// `data-detail-open` container toggles which one is visible.
		expect(screen.getAllByTestId("mail-item-attachment")).toHaveLength(2);
	});

	it("omits attachment marker when hasAttachment is false", () => {
		render(<MailItem {...baseProps} />);
		expect(screen.queryByTestId("mail-item-attachment")).toBeNull();
	});

	it("renders AI badge when aiStatus is provided (non-none)", () => {
		render(<MailItem {...baseProps} aiStatus="summarized" />);
		const badges = screen.getAllByTestId("mail-item-ai-status");
		expect(badges).toHaveLength(2);
		expect(badges[0]).toHaveAttribute("data-status", "summarized");
		expect(badges[0]).toHaveTextContent("AI");
	});

	it("omits AI badge when aiStatus is 'none'", () => {
		render(<MailItem {...baseProps} aiStatus="none" />);
		expect(screen.queryByTestId("mail-item-ai-status")).toBeNull();
	});

	it("renders tag chips", () => {
		render(
			<MailItem
				{...baseProps}
				tags={[
					{ label: "work", variant: "blue" },
					{ label: "urgent", variant: "coral" },
				]}
			/>,
		);
		// Two layouts, each rendering the same chips (see attachment marker test).
		const tags = screen.getAllByTestId("tag-pin");
		expect(tags).toHaveLength(4);
		expect(tags[0]).toHaveTextContent("work");
		expect(tags[1]).toHaveTextContent("urgent");
		const tagRow = screen.getAllByTestId("mail-item-tags")[0];
		expect(tagRow).not.toHaveClass("flex-wrap");
		expect(tagRow).toHaveClass("overflow-hidden", "whitespace-nowrap");
	});

	it("invokes onClick with id when clicked", async () => {
		const user = userEvent.setup();
		const onClick = vi.fn();
		render(<MailItem {...baseProps} onClick={onClick} />);
		await user.click(screen.getByTestId("mail-item"));
		expect(onClick).toHaveBeenCalledWith("msg-1");
	});

	it("shows an inline failure strip with reason and Retry without changing the row (S7)", async () => {
		const user = userEvent.setup();
		const onRetry = vi.fn();
		const onClick = vi.fn();
		render(
			<MailItem
				{...baseProps}
				onClick={onClick}
				actionError={{ message: "星标状态未能保存", onRetry }}
				style={{ top: 0, height: 48 }}
				className="absolute left-0 right-0"
			/>,
		);
		const alert = screen.getByTestId("mail-item-error");
		expect(alert).toHaveAttribute("role", "alert");
		expect(alert).toHaveTextContent("星标状态未能保存");
		// Row keeps its virtual height — the strip is an overlay, no layout shift.
		expect(screen.getByTestId("mail-item")).toHaveStyle({ height: "48px" });

		await user.click(screen.getByTestId("mail-item-error-retry"));
		expect(onRetry).toHaveBeenCalledTimes(1);
		// Retrying the row error must not open the mail underneath.
		expect(onClick).not.toHaveBeenCalled();
	});

	it("renders no failure strip by default", () => {
		render(<MailItem {...baseProps} />);
		expect(screen.queryByTestId("mail-item-error")).not.toBeInTheDocument();
	});
});

describe("MailItem sender avatar", () => {
	it("renders a deterministic fallback avatar in the row", async () => {
		const { MailItem } = await import("./MailItem");
		const { default: SenderAvatar, senderGradientKey } = await import("./SenderAvatar");
		const { render, screen } = await import("@testing-library/react");
		const render1 = render(<MailItem id="a" sender="张三 <zhang@example.com>" subject="Hi" date="10月20日" />);
		const av1 = screen.getAllByTestId("sender-avatar")[0];
		expect(av1).toBeTruthy();
		expect(av1.textContent).toBe("张"); // display-name initial preferred
		expect(av1.getAttribute("data-sender-hash")).toBe(String(senderGradientKey("张三 <zhang@example.com>")));
		render1.unmount();
		// same sender, different props → same hash
		const render2 = render(<MailItem id="b" sender="张三 <zhang@example.com>" subject="Yo" date="10月21日" />);
		expect(screen.getAllByTestId("sender-avatar")[0].getAttribute("data-sender-hash")).toBe(
			String(senderGradientKey("张三 <zhang@example.com>")),
		);
		render2.unmount();
		void SenderAvatar;
	});

	it("renders a readable domain label for bare machine addresses", async () => {
		const { MailItem } = await import("./MailItem");
		const { senderLabel } = await import("./SenderAvatar");
		const { render, screen } = await import("@testing-library/react");
		// pure helper contract: label and avatar initial share the domain brand
		expect(senderLabel("noreply@em.openai.com")).toBe("openai.com");
		expect(senderLabel("云上贵州 <icloud@example.com>")).toBe("云上贵州");
		expect(senderLabel("no @ at all")).toBe("no @ at all");
		const { senderInitial } = await import("./SenderAvatar");
		expect(senderInitial("noreply_at_email_openai_com_x@privaterelay.appleid.com")).toBe("A");
		expect(senderInitial("noreply@em.openai.com")).toBe("O");
		expect(senderInitial("张三 <zhang@example.com>")).toBe("张");
		expect(senderInitial("17371292896@163.com")).toBe("1"); // 个人数字地址不做域名兜底
		const render1 = render(
			<MailItem
				id="c"
				sender="noreply_at_email_openai_com_p626@privaterelay.appleid.com"
				subject="Hi"
				date="10月20日"
			/>,
		);
		expect(screen.getByTestId("mail-item")).toHaveTextContent("appleid.com");
		expect(screen.getAllByTestId("sender-avatar")[0].textContent).toBe("A");
		render1.unmount();
	});

	describe("稍后回来 label (Back from later)", () => {
		it("renders the label when snoozedUntil is in the past", () => {
			const past = new Date(Date.now() - 60_000).toISOString();
			render(<MailItem {...baseProps} snoozedUntil={past} />);
			// inline + detail rows both carry it; CSS shows exactly one at a time
			expect(screen.getAllByTestId("mail-item-back-from-later").length).toBeGreaterThan(0);
		});

		it("hides the label while snoozedUntil is in the future or absent", () => {
			const future = new Date(Date.now() + 60_000).toISOString();
			const { unmount } = render(<MailItem {...baseProps} snoozedUntil={future} />);
			expect(screen.queryByTestId("mail-item-back-from-later")).toBeNull();
			unmount();
			render(<MailItem {...baseProps} />);
			expect(screen.queryByTestId("mail-item-back-from-later")).toBeNull();
		});
	});
	describe("showAvatar (内部模式无头像列)", () => {
		it("hides the avatar column when showAvatar is false", () => {
			render(<MailItem {...baseProps} showAvatar={false} />);
			expect(screen.queryByTestId("sender-avatar")).toBeNull();
			expect(screen.getByText("Alice")).toBeTruthy();
		});

		it("keeps the avatar by default", () => {
			render(<MailItem {...baseProps} />);
			expect(screen.getByTestId("sender-avatar")).toBeTruthy();
		});
	});
});
	it("renders a quiet 自动回复 chip when isAutoReply is set", () => {
		render(<MailItem {...baseProps} isAutoReply />);
		const chips = screen.getAllByTestId("mail-item-auto-reply");
		expect(chips.length).toBeGreaterThan(0);
		for (const chip of chips) {
			expect(chip).toHaveTextContent("自动回复");
			expect(chip.className).toMatch(/border-edge/);
		}
		expect(screen.getByTestId("mail-item")).not.toHaveTextContent("外出至");
	});

	it("omits the auto-reply chip for ordinary mail", () => {
		render(<MailItem {...baseProps} />);
		expect(screen.queryByTestId("mail-item-auto-reply")).toBeNull();
	});
