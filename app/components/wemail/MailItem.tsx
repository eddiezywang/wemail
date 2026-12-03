// Copyright (c) 2026 Cloudflare, Inc.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { DotsThreeIcon } from "@phosphor-icons/react/DotsThree";
import { PaperclipIcon } from "@phosphor-icons/react/Paperclip";
import { WarningCircleIcon } from "@phosphor-icons/react/WarningCircle";
import { StarIcon } from "@phosphor-icons/react/Star";
import { ArchiveIcon } from "@phosphor-icons/react/Archive";
import { EnvelopeOpenIcon } from "@phosphor-icons/react/EnvelopeOpen";
import { EnvelopeSimpleIcon } from "@phosphor-icons/react/EnvelopeSimple";
import { TrashIcon } from "@phosphor-icons/react/Trash";
import { memo, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "~/lib/cn";
import SenderAvatar, { useSenderLabel } from "~/components/wemail/SenderAvatar";
import { Checkbox } from "~/components/ui/checkbox";
import type { MailMenuAnchor } from "./MailContextMenu";
import { TagPin, type TagPinVariant } from "./TagPin";
import { MailReceiptChip } from "./MailReceiptStatus";
import type { MailReceiptStatus } from "../../../shared/wemail/mail";

export type MailItemAIStatus = "summarized" | "pending" | "none";

export type MailItemAccent = "coral" | "blue" | "amber" | "green" | "red";

export interface MailItemTag {
	label: string;
	variant?: TagPinVariant;
}

export interface MailItemProps {
	id: string;
	className?: string;
	style?: CSSProperties;
	sender: string;
	/** 原始 sender（含 <addr>）——头像散列用；缺省回退 sender 显示名。 */
	senderKey?: string;
	subject: string;
	snippet: string;
	highlightTerms?: string[];
	date: string | Date;
	/** Present-and-past ⇒ row renders the 稍后回来 (back from later) label. */
	snoozedUntil?: string;
	/** Read/delivery receipt status for sent mail (MDN/DSN correlation). */
	receipt?: MailReceiptStatus;
	unread?: boolean;
	/** 自动回复 / 外出自动答复（MIME 头信号），复用现有 meta chip 样式。 */
	isAutoReply?: boolean;
	/** 内部模式关闭头像列（系统通知账号无品牌 icon）。 */
	showAvatar?: boolean;
	hasAttachment?: boolean;
	aiStatus?: MailItemAIStatus;
	tags?: MailItemTag[];
	selected?: boolean;
	selectable?: boolean;
	checkboxSelected?: boolean;
	onToggleSelect?: (id: string, next: boolean) => void;
	starred?: boolean;
	onToggleStar?: (id: string, next: boolean) => void;
	onArchive?: (id: string) => void;
	onDelete?: (id: string) => void;
	onToggleRead?: (id: string, next: boolean) => void;
	onContextMenu?: (id: string, anchor: MailMenuAnchor) => void;
	menuOpen?: boolean;
	/** Optional left-edge importance/category accent stripe. */
	accent?: MailItemAccent;
	/**
	 * Inline failure strip (S7): an optimistic action on this row failed.
	 * Renders reason + Retry as an overlay at the row's bottom edge — the
	 * row height never changes, so the list never jumps.
	 */
	actionError?: { message: string; onRetry: () => void };
	onClick?: (id: string) => void;
}

const AI_BADGE_LABEL: Record<Exclude<MailItemAIStatus, "none">, string> = {
	summarized: "AI",
	pending: "AI...",
};

const AI_BADGE_CLASS: Record<Exclude<MailItemAIStatus, "none">, string> = {
	summarized: "bg-blue-bg text-blue",
	pending: "bg-paper-3 text-ink-3 animate-pulse motion-reduce:animate-none",
};

const ACCENT_CLASS: Record<MailItemAccent, string> = {
	coral: "bg-coral",
	blue: "bg-blue",
	amber: "bg-amber",
	green: "bg-green",
	red: "bg-red",
};

function formatDate(date: string | Date): string {
	if (date instanceof Date) {
		return date.toLocaleDateString(undefined, {
			month: "short",
			day: "numeric",
		});
	}
	return date;
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderHighlightedText(text: string, terms: string[] | undefined): ReactNode {
	if (!terms || terms.length === 0) return text;
	const normalized = Array.from(
		new Set(terms.map((term) => term.trim()).filter(Boolean)),
	).sort((a, b) => b.length - a.length);
	if (normalized.length === 0) return text;
	const lowered = new Set(normalized.map((term) => term.toLocaleLowerCase()));
	const pattern = new RegExp(`(${normalized.map(escapeRegExp).join("|")})`, "giu");
	const parts = text.split(pattern);
	if (parts.length === 1) return text;
	return parts.map((part, index) =>
		lowered.has(part.toLocaleLowerCase()) ? (
			<mark
				key={`${part}-${index}`}
				className="rounded-sm bg-amber/35 px-0.5 text-inherit"
			>
				{part}
			</mark>
		) : (
			part
		),
	);
}

/**
 * Compact mail list item: when the detail pane is closed, rows keep sender +
 * subject on one line; opening the detail pane switches every row to a second
 * subject line.
 * Message body text never appears in the list row.
 */
function MailItemBase({
	id,
	className,
	style,
	sender,
	senderKey,
	subject,
	highlightTerms,
	date,
	snoozedUntil,
	isAutoReply,
	receipt,
	showAvatar = true,
	unread,
	hasAttachment,
	aiStatus = "none",
	tags,
	selected,
	selectable = false,
	checkboxSelected,
	onToggleSelect,
	starred,
	onToggleStar,
	onArchive,
	onDelete,
	onToggleRead,
	onContextMenu,
	menuOpen,
	accent,
	actionError,
	onClick,
}: MailItemProps) {
	const isCheckboxSelected = checkboxSelected ?? selected ?? false;
	const hasSignals = Boolean(hasAttachment || isAutoReply || aiStatus !== "none" || (tags && tags.length > 0));
	const [isHovered, setIsHovered] = useState(false);
	const senderLabel = useSenderLabel(senderKey ?? sender);

	const handleActivate = () => {
		onClick?.(id);
	};
	// A returned snooze keeps its past snoozedUntil
	// (reads expire it without a cleanup write), so past-date + present ⇒ label.
	const backFromLater = !!snoozedUntil && new Date(snoozedUntil).getTime() <= Date.now();
	const backFromLaterLabel = backFromLater ? (
		<span
			data-testid="mail-item-back-from-later"
			className="shrink-0 rounded-full border border-edge px-1.5 text-meta leading-4 text-ink-3"
		>
			稍后回来
		</span>
	) : null;
	const receiptChip = <MailReceiptChip receipt={receipt} />;
	const renderSignals = () => {
		if (!hasSignals) return null;
		return (
			<div className="flex shrink-0 items-center gap-1.5 overflow-hidden whitespace-nowrap">
				{hasAttachment ? (
					<span data-testid="mail-item-attachment" aria-label="含附件" className="text-ink-3">
						<PaperclipIcon size={14} weight="regular" />
					</span>
				) : null}
				{isAutoReply ? (
					<span
						data-testid="mail-item-auto-reply"
						aria-label="自动回复"
						className="shrink-0 rounded-full border border-edge px-1.5 text-meta leading-4 text-ink-3"
					>
						自动回复
					</span>
				) : null}
				{aiStatus !== "none" ? (
					<span
						data-testid="mail-item-ai-status"
						data-status={aiStatus}
						className={`inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium ${AI_BADGE_CLASS[aiStatus]}`}
					>
						{AI_BADGE_LABEL[aiStatus]}
					</span>
				) : null}
				{tags && tags.length > 0 ? (
					<div data-testid="mail-item-tags" className="flex shrink-0 items-center gap-2 overflow-hidden whitespace-nowrap">
						{tags.map((t) => (
							<TagPin key={t.label} label={t.label} variant={t.variant} />
						))}
					</div>
				) : null}
			</div>
		);
	};

	return (
		<div
			data-testid="mail-item"
			data-id={id}
			data-unread={unread ? "true" : "false"}
			data-selected={selected || isCheckboxSelected ? "true" : "false"}
			data-accent={accent ?? "none"}
			role="group"
			tabIndex={-1}
			onClick={handleActivate}
			onContextMenu={onContextMenu ? (event) => {
				event.preventDefault();
				event.stopPropagation();
				onContextMenu(id, {
					element: event.currentTarget,
					point: event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : undefined,
				});
			} : undefined}
			onKeyDown={(event) => {
				const target = event.target;
				if (!(target instanceof HTMLElement) || (target !== event.currentTarget && target.dataset.openMail === undefined)) return;
				if (onContextMenu && (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10"))) {
					event.preventDefault();
					onContextMenu(id, { element: target });
				}
			}}
			className={cn(
				"relative flex cursor-pointer items-stretch overflow-hidden border-b border-edge-2 transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
				selected
					? "bg-paper-3/80"
					: isCheckboxSelected
						? "bg-paper-3/45"
						: "hover:bg-paper-3/60",
				className,
			)}
			style={style}
			onMouseEnter={() => setIsHovered(true)}
			onMouseLeave={() => setIsHovered(false)}
		>
			<button type="button" data-open-mail aria-label={`打开邮件：${subject || "（无主题）"}，${sender}`} title={subject}
				className="absolute inset-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
			/>
			{accent && !selected ? (
				<span
					aria-hidden
					className={`pointer-events-none absolute left-0 top-2 bottom-2 w-1 rounded-r ${ACCENT_CLASS[accent]}`}
				/>
			) : null}
			{selectable ? (
				<div className="relative flex w-5 shrink-0 items-center justify-center">
					<Checkbox
						checked={isCheckboxSelected}
						onChange={(next) => onToggleSelect?.(id, next)}
						onClick={(event) => event.stopPropagation()}
						onKeyDown={(event) => event.stopPropagation()}
						label={isCheckboxSelected ? "取消选择邮件" : "选择邮件"}
						size={14}
						boxClassName="rounded-sm border-edge-3 focus-visible:ring-offset-1"
					/>
				</div>
			) : null}
			<div className="flex min-w-0 flex-1 items-center px-2 py-2.5 text-left">
				{showAvatar ? (
					<SenderAvatar sender={senderKey ?? sender} size={28} className="mr-2" />
				) : null}
				<div className="flex min-w-0 flex-1 flex-col gap-0.5">
					<div className="flex min-w-0 items-center gap-2">
						<span
							data-testid="mail-item-unread"
							aria-hidden={!unread}
							className={`shrink-0 rounded-full ${
								unread ? "h-2 w-2 bg-coral" : "h-0 w-0 bg-transparent"
							}`}
						/>
						<span
							className={`mail-item-sender truncate text-ui ${
								unread ? "font-semibold text-ink" : "font-medium text-ink-2"
							}`}
						>
							{renderHighlightedText(senderLabel, highlightTerms)}
						</span>
						<span
								data-testid="mail-item-subject"
								className={`mail-item-subject-inline min-w-0 flex-1 truncate text-ui ${
									unread ? "font-semibold text-ink" : "text-ink-2"
								}`}
							>
								{renderHighlightedText(subject, highlightTerms)}
						</span>
						{backFromLaterLabel}
						{receiptChip}
						<span className="mail-item-signals-inline contents">{renderSignals()}</span>
						<div className="pointer-events-none relative shrink-0">
							<span className={`text-meta tabular-nums transition-opacity ${unread ? "text-ink-2" : "text-ink-3"} ${onToggleStar || onArchive || onDelete || onToggleRead ? isHovered ? "opacity-0" : "" : ""}`}>
								{formatDate(date)}
							</span>
							{onToggleStar || onArchive || onDelete || onToggleRead ? (
								<div className={`absolute right-0 top-1/2 flex -translate-y-1/2 items-center gap-1 transition-opacity ${isHovered ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0 focus-within:opacity-100"}`}>
									{onToggleStar ? (
										<button type="button" data-testid="mail-item-star" className={`inline-flex h-7 w-7 items-center justify-center rounded-md bg-transparent transition-colors hover:bg-transparent ${starred ? "text-amber" : "text-ink-3"}`} onClick={(event) => { event.stopPropagation(); onToggleStar(id, !starred); }} aria-label={starred ? "取消星标" : "加星标"} title={starred ? "取消星标" : "加星标"}>
											<StarIcon size={14} weight={starred ? "fill" : "regular"} />
										</button>
									) : null}
									{onArchive ? (
										<button type="button" className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-transparent text-ink-3 transition-colors hover:bg-transparent hover:text-ink" onClick={(event) => { event.stopPropagation(); onArchive(id); }} aria-label="归档" title="归档"><ArchiveIcon size={14} /></button>
									) : null}
									{onDelete ? (
										<button type="button" className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-transparent text-ink-3 transition-colors hover:bg-transparent hover:text-red" onClick={(event) => { event.stopPropagation(); onDelete(id); }} aria-label="移到回收站" title="移到回收站"><TrashIcon size={14} /></button>
									) : null}
									{onToggleRead ? (
										<button type="button" className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-transparent text-ink-3 transition-colors hover:bg-transparent hover:text-ink" onClick={(event) => { event.stopPropagation(); onToggleRead(id, !unread); }} aria-label={unread ? "标记为已读" : "标记为未读"} title={unread ? "标记为已读" : "标记为未读"}>{unread ? <EnvelopeOpenIcon size={14} /> : <EnvelopeSimpleIcon size={14} />}</button>
									) : null}
								</div>
							) : null}
						</div>
					</div>
					<div className="mail-item-subject-detail flex min-w-0 items-center gap-1.5 overflow-hidden">
							<div
								data-testid="mail-item-subject"
								className={`min-w-0 flex-1 truncate text-ui ${
									unread ? "font-semibold text-ink" : "text-ink-2"
								}`}
							>
								{renderHighlightedText(subject, highlightTerms)}
							</div>
							{backFromLaterLabel}
							{receiptChip}
							{renderSignals()}
					</div>
				</div>
			</div>
			{onContextMenu ? (
				<button type="button" aria-label="更多邮件操作" aria-haspopup="dialog"
					aria-expanded={!!menuOpen} aria-controls={menuOpen ? "mail-actions-menu" : undefined}
					onClick={(event) => {
						event.stopPropagation();
						onContextMenu(id, { element: event.currentTarget });
					}}
					className="relative my-auto mr-0.5 inline-flex h-11 w-9 shrink-0 items-center justify-center rounded-md text-ink-3 hover:bg-paper-3 hover:text-ink focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [@media(pointer:coarse)]:w-11"
				>
					<DotsThreeIcon size={19} weight="bold" aria-hidden />
				</button>
			) : null}
			{actionError ? (
				<div
					data-testid="mail-item-error"
					role="alert"
					className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 border-t border-red/20 bg-red-bg px-2 py-0.5 text-xs text-red"
				>
					<WarningCircleIcon size={12} weight="fill" className="shrink-0" />
					<span className="min-w-0 flex-1 truncate">{actionError.message}</span>
					<button
						type="button"
						data-testid="mail-item-error-retry"
						className="shrink-0 font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
						onClick={(event) => {
							event.stopPropagation();
							actionError.onRetry();
						}}
					>
						重试
					</button>
				</div>
			) : null}
		</div>
	);
}

function mailItemTagsEqual(
	a: MailItemTag[] | undefined,
	b: MailItemTag[] | undefined,
): boolean {
	if (a === b) return true;
	const aLen = a ? a.length : 0;
	const bLen = b ? b.length : 0;
	if (aLen !== bLen) return false;
	if (aLen === 0) return true;
	return a!.every(
		(t, i) => t.label === b![i]!.label && t.variant === b![i]!.variant,
	);
}

/**
 * Value-based prop comparison so a row skips re-rendering when nothing visually
 * changed — even though `style` / `tags` arrive as fresh objects each render.
 * Callbacks are intentionally NOT compared: callers pass stable identities
 * (useCallback, no selectedEmailId capture), so skipping them is safe.
 */
function mailItemPropsEqual(prev: MailItemProps, next: MailItemProps): boolean {
	return (
		prev.id === next.id &&
		prev.selected === next.selected &&
		prev.checkboxSelected === next.checkboxSelected &&
		prev.starred === next.starred &&
		prev.unread === next.unread &&
		prev.hasAttachment === next.hasAttachment &&
		prev.isAutoReply === next.isAutoReply &&
		prev.aiStatus === next.aiStatus &&
		prev.accent === next.accent &&
		prev.selectable === next.selectable &&
		prev.onContextMenu === next.onContextMenu &&
		prev.menuOpen === next.menuOpen &&
		prev.className === next.className &&
		prev.sender === next.sender &&
		prev.senderKey === next.senderKey &&
		prev.subject === next.subject &&
		prev.snippet === next.snippet &&
		prev.date === next.date &&
		prev.snoozedUntil === next.snoozedUntil &&
		prev.receipt === next.receipt &&
		prev.showAvatar === next.showAvatar &&
		prev.highlightTerms === next.highlightTerms &&
		prev.style?.top === next.style?.top &&
		prev.style?.height === next.style?.height &&
		mailItemTagsEqual(prev.tags, next.tags)
	);
}

export const MailItem = memo(MailItemBase, mailItemPropsEqual);
export default MailItem;
