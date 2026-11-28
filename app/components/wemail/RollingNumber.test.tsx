import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RollingNumber } from "./RollingNumber";

describe("RollingNumber", () => {
	it("renders one strip per digit and exposes the value accessibly", () => {
		render(<RollingNumber value={39} />);
		const el = screen.getByTestId("rolling-number");
		expect(el.getAttribute("aria-label")).toBe("39");
		expect(el.querySelectorAll("span[aria-hidden]").length).toBe(2);
	});

	it("positions strips at the current digit via transform", () => {
		const { rerender } = render(<RollingNumber value={6} />);
		const strip = document.querySelector('[data-testid="rolling-number"] span[aria-hidden] > span') as HTMLElement;
		expect(strip.style.transform).toBe("translateY(-6em)");
		rerender(<RollingNumber value={9} />);
		expect(strip.style.transform).toBe("translateY(-9em)");
	});

	it("clamps negatives and non-finite values to 0", () => {
		render(<RollingNumber value={-3} />);
		expect(screen.getByTestId("rolling-number").getAttribute("data-value")).toBe("0");
	});
});
