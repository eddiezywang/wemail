import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SendStatusCapsule } from "./SendStatusCapsule";
import { useSendStatusStore } from "~/hooks/useSendStatusStore";

beforeEach(() => {
	vi.useFakeTimers();
	useSendStatusStore.setState({ phase: null, endsAt: 0, onUndo: null });
});

afterEach(() => {
	vi.useRealTimers();
});

describe("SendStatusCapsule", () => {
	it("hold: renders spinner + 撤销 and wires undo", () => {
		const onUndo = vi.fn();
		useSendStatusStore.setState({ phase: "hold", onUndo });
		render(<SendStatusCapsule />);

		expect(screen.getByText("正在发送")).toBeTruthy();
		fireEvent.click(screen.getByTestId("send-undo"));
		expect(onUndo).toHaveBeenCalledTimes(1);
	});

	it("done: shows ✓ 已发送 (green check), not 已加入发件队列", () => {
		useSendStatusStore.setState({ phase: "done" });
		render(<SendStatusCapsule />);

		expect(screen.getByText("已发送")).toBeTruthy();
		expect(screen.queryByText("已加入发件队列")).toBeNull();
		// green check icon present (Fog 实测: ✓ 已发送, ~1.4s hold)
		expect(document.querySelector("[data-phase='done'] svg.text-green")).toBeTruthy();
	});

	it("delivering: paper-plane 正在发送 without undo", () => {
		useSendStatusStore.setState({ phase: "delivering" });
		render(<SendStatusCapsule />);

		expect(screen.getByText("正在发送")).toBeTruthy();
		expect(screen.queryByTestId("send-undo")).toBeNull();
	});

	it("phase → null: plays ~250ms exit fade before unmount", () => {
		useSendStatusStore.setState({ phase: "done" });
		render(<SendStatusCapsule />);

		act(() => {
			useSendStatusStore.getState().close();
		});
		// still mounted during the exit fade
		expect(screen.getByTestId("send-status-capsule")).toBeTruthy();
		act(() => {
			vi.advanceTimersByTime(260);
		});
		expect(screen.queryByTestId("send-status-capsule")).toBeNull();
	});
});
