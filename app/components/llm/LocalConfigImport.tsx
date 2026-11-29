// Copyright (c) 2026 Cloudflare, Inc.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

/**
 * 本机 AI 工具配置导入面板（Claude Code / Codex / OpenCode / Pi 等）。
 *
 * Server 扫描本机工具配置并去重出端点列表；密钥只以打码预览出现在
 * 这里，选中端点后由父级通过 localKeyRef 在服务端解析真实密钥。
 * 首次配置（onboarding）内联自动扫描，设置页（已配置态）放在手动
 * 「从本机导入」弹窗里复用同一个组件。
 */

import { CheckCircleIcon } from "@phosphor-icons/react/CheckCircle";
import { ArrowClockwiseIcon } from "@phosphor-icons/react/ArrowClockwise";
import { useEffect, useState } from "react";
import type { ScannedLocalEndpoint } from "~/services/api";
import { useScanLocalConfigs } from "~/queries/llmSettings";

const PROTOCOL_LABELS: Record<string, string> = {
	anthropic: "Anthropic",
	openai: "OpenAI 兼容",
};

export interface LocalConfigImportProps {
	/** 挂载后立即扫描（onboarding 内联场景）。弹窗场景打开时重新挂载即可。 */
	autoStart?: boolean;
	/** 当前选中的端点 id（受控）。 */
	selectedId: string | null;
	/** 用户点选某个端点（点选即回调；是否立即生效由父级决定）。 */
	onPick: (endpoint: ScannedLocalEndpoint) => void;
	/** 「不使用这些配置，手动填写」— 不传则不显示。 */
	onDismiss?: () => void;
}

export function LocalConfigImport({
	autoStart = true,
	selectedId,
	onPick,
	onDismiss,
}: LocalConfigImportProps) {
	const scan = useScanLocalConfigs();
	const [revealed, setRevealed] = useState(0);

	useEffect(() => {
		if (autoStart && scan.isIdle) scan.mutate();
		// eslint-disable-next-line react-hooks/exhaustive-deps -- scan on mount / rescan click only
	}, [autoStart]);

	const result = scan.data;
	const tools = result?.tools ?? [];
	// Scan returns everything at once; the per-tool rows reveal in a quick
	// stagger so the list reads as "checking each tool" instead of a pop-in.
	useEffect(() => {
		if (!result || revealed >= tools.length) return;
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			setRevealed(tools.length);
			return;
		}
		const timer = window.setTimeout(() => setRevealed((count) => count + 1), 110);
		return () => window.clearTimeout(timer);
	}, [result, revealed, tools.length]);

	const endpoints = result?.endpoints ?? [];
	const allRevealed = revealed >= tools.length;
	const usableCount = endpoints.filter((endpoint) => endpoint.hasKey).length;
	const keylessCount = endpoints.length - usableCount;
	const endpointCountFor = (tool: string) =>
		endpoints.filter((endpoint) => endpoint.sources.includes(tool)).length;

	const rescan = () => {
		scan.reset();
		setRevealed(0);
		scan.mutate();
	};

	return (
		<div className="rounded-xl border border-edge bg-paper p-4" aria-live="polite">
			<div className="flex items-center justify-between gap-3">
				<div className="min-w-0">
					<div className="text-sm font-semibold text-ink">
						{!result
							? "正在检测本机 AI 工具…"
							: usableCount > 0
								? "发现本机已有配置"
								: "本机未检测到可导入的配置"}
					</div>
					<div className="mt-0.5 text-xs text-ink-3">
						{!result
							? "读取常见 CLI 与编码工具的本地配置"
							: usableCount > 0
								? `已检测 ${tools.length} 个工具 · 去重后 ${usableCount} 个可用端点${keylessCount ? ` · ${keylessCount} 个缺密钥` : ""}。选中一个即可自动填入表单。`
								: "没有发现可用的端点配置，请手动填写。"}
					</div>
				</div>
				{result ? (
					<button
						type="button"
						onClick={rescan}
						className="flex shrink-0 items-center gap-1 text-xs font-medium text-coral hover:text-coral-2"
					>
						<ArrowClockwiseIcon size={12} />
						重新扫描
					</button>
				) : null}
			</div>

			{tools.length > 0 ? (
				<div className="mt-2" role="status">
					{tools.slice(0, revealed).map((tool) => {
						const count = endpointCountFor(tool.tool);
						return (
							<div key={tool.tool} className="flex items-center gap-2.5 py-1 text-sm">
								<span className="text-ink">{tool.tool}</span>
								<span className="min-w-0 flex-1 truncate font-mono text-xs text-ink-4">
									{tool.path}
								</span>
								{tool.status === "found" && count > 0 ? (
									<span className="flex shrink-0 items-center gap-1 text-xs text-green">
										<CheckCircleIcon size={12} weight="fill" />
										{count} 个端点
									</span>
								) : (
									<span className="shrink-0 text-xs text-ink-4">
										{tool.status === "found" || tool.status === "keyless" ? "无可用端点" : "未检测到"}
									</span>
								)}
							</div>
						);
					})}
				</div>
			) : null}

			{allRevealed && endpoints.length > 0 ? (
				<div className="mt-2 flex flex-col gap-2" role="radiogroup" aria-label="可导入的端点">
					{endpoints.map((endpoint) => (
						<EndpointCard
							key={endpoint.id}
							endpoint={endpoint}
							selected={selectedId === endpoint.id}
							onSelect={() => onPick(endpoint)}
						/>
					))}
				</div>
			) : null}

			{allRevealed && onDismiss ? (
				<div className="mt-3 text-right">
					<button type="button" onClick={onDismiss} className="text-xs text-ink-3 hover:text-ink">
						不使用这些配置，手动填写
					</button>
				</div>
			) : null}

			<p className="mt-3 border-t border-edge-3 pt-2.5 text-xs leading-5 text-ink-4">
				只读取本机 AI 工具的配置文件，密钥打码显示；不会联网，不会上传，密钥保存时进入系统加密存储。
			</p>
		</div>
	);
}

function EndpointCard({
	endpoint,
	selected,
	onSelect,
}: {
	endpoint: ScannedLocalEndpoint;
	selected: boolean;
	onSelect: () => void;
}) {
	const disabled = !endpoint.hasKey;
	return (
		<label
			className={`relative grid cursor-pointer grid-cols-[auto_1fr] items-start gap-3 rounded-lg border p-2.5 transition-colors ${
				disabled
					? "cursor-default border-edge bg-paper-2 opacity-55"
					: selected
						? "border-coral bg-paper-3"
						: "border-edge bg-paper-2 hover:border-edge-2 hover:bg-paper-3"
			}`}
		>
			<input
				type="radio"
				name="local-config-endpoint"
				value={endpoint.id}
				className="absolute opacity-0"
				disabled={disabled}
				checked={selected}
				onChange={onSelect}
			/>
			<span
				aria-hidden
				className={`mt-0.5 grid size-[15px] shrink-0 place-items-center rounded-full border-[1.5px] ${
					selected ? "border-coral" : "border-edge-2"
				}`}
			>
				<span
					className={`size-[7px] rounded-full bg-coral transition-transform ${
						selected ? "scale-100" : "scale-0"
					}`}
				/>
			</span>
			<span className="flex min-w-0 flex-col gap-1">
				<span className="flex min-w-0 items-center gap-2">
					<span className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-ink">{endpoint.baseUrl}</span>
					{endpoint.recommended ? (
						<span className="shrink-0 rounded-full border border-coral/35 bg-coral-bg px-2 py-px text-xs text-coral-2">
							推荐 · 最近修改
						</span>
					) : null}
					{endpoint.hasKey ? (
						<span className="shrink-0 font-mono text-xs text-ink-3">{endpoint.keyPreview}</span>
					) : null}
				</span>
				<span className="flex flex-wrap items-center gap-1">
					{endpoint.sources.map((source) => (
						<span key={source} className="rounded bg-paper-3 px-1.5 py-px text-xs text-ink-2">
							{source}
						</span>
					))}
					{endpoint.protocols.map((protocol) => (
						<span key={protocol} className="rounded-full border border-blue/30 bg-blue-bg px-2 py-px text-xs text-blue">
							{PROTOCOL_LABELS[protocol] ?? protocol}
						</span>
					))}
					{!endpoint.hasKey ? (
						<span className="text-xs text-ink-4">{endpoint.keyPreview}</span>
					) : null}
				</span>
			</span>
		</label>
	);
}
