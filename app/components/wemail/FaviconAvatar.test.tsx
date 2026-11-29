import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { FaviconAvatar, senderDomain } from "./FaviconAvatar";

beforeEach(() => {
	// 每个用例独立验证 onError 回退，清掉会话级负缓存
	window.localStorage.clear();
});

describe("senderDomain", () => {
	it("extracts the domain from named and bare senders", () => {
		expect(senderDomain("少数派周刊 <news@sspai.com>")).toBe("sspai.com");
		expect(senderDomain("news@sspai.com")).toBe("sspai.com");
		expect(senderDomain("本地服务")).toBeNull();
	});
});

describe("FaviconAvatar", () => {
	it("renders the favicon service img for the sender domain", () => {
		render(<FaviconAvatar sender="news@sspai.com" size={18} />);
		const img = screen.getByTestId("favicon-avatar");
		expect(img.getAttribute("src")).toContain("domain=sspai.com");
		expect(img.getAttribute("width")).toBe("18");
	});

	it("steps s2 → direct favicon.ico → gradient letter on load errors", () => {
		render(<FaviconAvatar sender="news@sspai.com" size={18} />);
		expect(screen.getByTestId("favicon-avatar").getAttribute("data-stage")).toBe("s2");
		fireEvent.error(screen.getByTestId("favicon-avatar"));
		expect(screen.getByTestId("favicon-avatar").getAttribute("data-stage")).toBe("direct");
		expect(screen.getByTestId("favicon-avatar").getAttribute("src")).toContain("https://sspai.com/favicon.ico");
		fireEvent.error(screen.getByTestId("favicon-avatar"));
		expect(screen.queryByTestId("favicon-avatar")).toBeNull();
		expect(screen.getByTestId("sender-avatar")).toBeTruthy();
	});

	it("skips the favicon entirely for senders without a domain", () => {
		render(<FaviconAvatar sender="系统通知" size={18} />);
		expect(screen.queryByTestId("favicon-avatar")).toBeNull();
		expect(screen.getByTestId("sender-avatar")).toBeTruthy();
	});
});
