import { Node, mergeAttributes } from "@tiptap/core";
import {
	NodeViewContent,
	NodeViewWrapper,
	ReactNodeViewRenderer,
} from "@tiptap/react";
import { CaretDownIcon } from "@phosphor-icons/react/CaretDown";
import { DotsThreeIcon } from "@phosphor-icons/react/DotsThree";
import { DownloadSimpleIcon } from "@phosphor-icons/react/DownloadSimple";
import { useState } from "react";
import { toast } from "sonner";
import { downloadFile } from "~/lib/utils";
import { getUserFacingError } from "~/lib/user-facing-error";

const FORWARD_DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	hour: "2-digit",
	minute: "2-digit",
});

export interface ForwardedMessageCardProps {
	from: string;
	date?: string;
	subject: string;
	preview: string;
	filename: string;
	downloadUrl?: string;
}

/**
 * Presentational card for an embedded forwarded message
 * (`message/rfc822`) in the message detail: collapsed by default with
 * `发件人 · 日期 · 主题` + a one-line preview; click expands the preview
 * text in place plus the raw `.eml` download (existing attachment route).
 */
export function ForwardedMessageCard({
	from,
	date,
	subject,
	preview,
	filename,
	downloadUrl,
}: ForwardedMessageCardProps) {
	const [expanded, setExpanded] = useState(false);
	const handleDownload = () => {
		if (!downloadUrl) return;
		void downloadFile(downloadUrl, filename)
			.then(() => toast.success("附件下载已开始"))
			.catch((err) => toast.error(getUserFacingError(err, "附件下载失败，请稍后重试。")));
	};
	const dateText = date && !Number.isNaN(new Date(date).getTime())
		? FORWARD_DATE_FORMATTER.format(new Date(date))
		: "";

	return (
		<div
			data-wemail-forwarded-message-card="true"
			data-expanded={expanded ? "true" : "false"}
			className="my-2 overflow-hidden rounded-xl bg-summary-surface px-3.5 py-2.5"
		>
			<button
				type="button"
				aria-expanded={expanded}
				aria-label={expanded ? "收起转发的邮件" : "展开转发的邮件"}
				title={expanded ? "收起转发的邮件" : "展开转发的邮件"}
				onClick={() => setExpanded((current) => !current)}
				className="flex w-full items-center gap-2 text-left"
			>
				<span className="min-w-0 flex-1">
					<span className="block truncate text-sm text-ink">
						{[from, dateText, subject || "（无主题）"].filter(Boolean).join(" · ")}
					</span>
					{!expanded && preview ? (
						<span className="mt-0.5 block truncate text-xs text-ink-3">{preview}</span>
					) : null}
				</span>
				<CaretDownIcon
					size={14}
					weight="bold"
					className={`shrink-0 text-ink-3 transition-transform ${expanded ? "rotate-180" : ""}`}
				/>
			</button>
			{expanded ? (
				<div className="mt-2 border-t border-edge-3 pt-2">
					<p className="whitespace-pre-wrap break-words text-xs leading-5 text-ink-2">
						{preview || "（无正文预览）"}
					</p>
					<button
						type="button"
						onClick={handleDownload}
						className="mt-2 inline-flex items-center gap-1 text-xs text-ink-3 transition-colors hover:text-ink"
					>
						<DownloadSimpleIcon size={12} />
						下载原始邮件 (.eml)
					</button>
				</div>
			) : null}
		</div>
	);
}

function ForwardedMessageView() {
	const [expanded, setExpanded] = useState(false);

	return (
		<NodeViewWrapper
			data-wemail-forwarded-message="true"
			className="my-2"
		>
			<button
				type="button"
				contentEditable={false}
				aria-expanded={expanded}
				aria-label={expanded ? "收起转发的邮件内容" : "展开转发的邮件内容"}
				title={expanded ? "收起转发的邮件内容" : "展开转发的邮件内容"}
				onClick={() => setExpanded((current) => !current)}
				className="inline-flex h-6 min-w-7 items-center justify-center rounded-[var(--radius-pill)] border border-edge bg-paper-2 px-1.5 text-ink-3 transition-colors hover:border-edge-2 hover:bg-paper-3 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
			>
				<DotsThreeIcon size={14} weight="bold" />
			</button>
			<NodeViewContent
				className={expanded ? "mt-3 border-t border-edge-3 pt-3" : "hidden"}
			/>
		</NodeViewWrapper>
	);
}

export const ForwardedMessage = Node.create({
	name: "forwardedMessage",
	group: "block",
	content: "block+",
	defining: true,
	isolating: true,

	addAttributes() {
		return {
			"data-wemail-forwarded-message": {
				default: "true",
			},
		};
	},

	parseHTML() {
		return [{ tag: 'div[data-wemail-forwarded-message="true"]' }];
	},

	renderHTML({ HTMLAttributes }) {
		return [
			"div",
			mergeAttributes(HTMLAttributes, {
				"data-wemail-forwarded-message": "true",
			}),
			0,
		];
	},

	addNodeView() {
		return ReactNodeViewRenderer(ForwardedMessageView);
	},
});
