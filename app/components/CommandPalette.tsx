// Copyright (c) 2026 Cloudflare, Inc.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

/**
 * Command palette modal (⌘+K). Lists every command in the registry,
 * filters by a simple `includes` match against the title/section, and
 * runs the selected command on Enter.
 *
 * The shell deliberately does not depend on `cmdk` or any other new
 * package — Radix Dialog + a plain input + a flat list is enough to
 * cover the upstream behaviour we care about.
 */

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/MagnifyingGlass";
import { PaperclipIcon } from "@phosphor-icons/react/Paperclip";
import { cn } from "~/lib/cn";
import api from "~/services/api";
import SenderAvatar from "~/components/wemail/SenderAvatar";
import { useCurrentAccount } from "~/queries/currentAccount";
import { queryKeys } from "~/queries/keys";
import type { Email } from "~/types";
import {
	listCommands,
	subscribe,
	type Command,
} from "~/lib/commandPalette";
import { useUIStore } from "~/hooks/useUIStore";

function getSnapshot(): Command[] {
	return listCommands();
}

function getServerSnapshot(): Command[] {
	return [];
}

function useCommands(): Command[] {
	return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

function isMacPlatform(): boolean {
	if (typeof navigator === "undefined") return false;
	return /Mac|iPhone|iPad/i.test(navigator.platform);
}

/**
 * Render a normalised shortcut string ("mod+shift+t") as a row of
 * keycaps. Keeps the tokeniser identical to `useGlobalShortcuts`.
 */
function ShortcutHint({ shortcut }: { shortcut: string }) {
	const isMac = isMacPlatform();
	const tokens = shortcut
		.toLowerCase()
		.split("+")
		.map((t) => t.trim())
		.filter(Boolean)
		.map((token) => {
			if (token === "mod") return isMac ? "⌘" : "Ctrl";
			if (token === "cmd" || token === "meta") return "⌘";
			if (token === "ctrl" || token === "control") return "Ctrl";
			if (token === "shift") return "⇧";
			if (token === "alt" || token === "option") return isMac ? "⌥" : "Alt";
			if (token === "enter") return "↵";
			if (token === "backspace") return "⌫";
			if (token === "escape" || token === "esc") return "Esc";
			if (token === "space") return "Space";
			if (token === "arrowup") return "↑";
			if (token === "arrowdown") return "↓";
			if (token === "arrowleft") return "←";
			if (token === "arrowright") return "→";
			if (token === ",") return ",";
			if (token === "`") return "`";
			return token.length === 1 ? token.toUpperCase() : token;
		});
	return (
		<span className="flex items-center gap-1">
			{tokens.map((tok, idx) => (
				<span
					key={idx}
					className="inline-flex min-h-7 min-w-7 items-center justify-center rounded border border-edge bg-paper px-1.5 text-xs font-medium text-ink-3"
				>
					{tok}
				</span>
			))}
		</span>
	);
}

interface FilteredItem {
	command: Command;
	enabled: boolean;
}

/**
 * Highlight the directly-matched substring of the query inside a title
 * (approved design section 07). Fuzzy subsequence matches pass through
 * unhighlighted — only plain substring hits get the coral mark.
 */
function highlightTitle(title: string, query: string): React.ReactNode {
	const needle = query.trim().toLowerCase();
	if (!needle) return title;
	const index = title.toLowerCase().indexOf(needle);
	if (index < 0) return title;
	return (
		<>
			{title.slice(0, index)}
			<mark className="rounded-[3px] bg-coral-bg px-0.5 text-coral-2">
				{title.slice(index, index + needle.length)}
			</mark>
			{title.slice(index + needle.length)}
		</>
	);
}

/**
 * Curated fallbacks for the rich empty state: prefer the high-value
 * entry commands by title keyword, then any enabled command, capped at
 * four so the empty state stays a nudge, not a wall.
 */
const EMPTY_STATE_PREFERRED = ["搜索", "撰写", "摘要", "自动化"];

function pickEmptyStateCommands(commands: Command[]): FilteredItem[] {
	const enabled = commands.filter((command) => (command.when ? command.when() : true));
	const preferred: FilteredItem[] = [];
	for (const keyword of EMPTY_STATE_PREFERRED) {
		const match = enabled.find(
			(command) => !preferred.some((item) => item.command.id === command.id) && command.title.includes(keyword),
		);
		if (match) preferred.push({ command: match, enabled: true });
	}
	for (const command of enabled) {
		if (preferred.length >= 4) break;
		if (!preferred.some((item) => item.command.id === command.id)) {
			preferred.push({ command, enabled: true });
		}
	}
	return preferred.slice(0, 4);
}

interface FilteredGroup {
	section: string;
	items: FilteredItem[];
}

type PaletteRow =
	| { kind: "section"; label: string }
	| { kind: "command"; item: FilteredItem; index: number }
	| { kind: "anchor"; query: string; index: number }
	| { kind: "mail"; email: Email; index: number }
	| { kind: "sender"; label: string; address: string; index: number }
	| { kind: "attachment"; email: Email; filename: string; index: number };

function senderLabelOf(sender: string | undefined): string {
	if (!sender) return "";
	const quoted = sender.match(/"([^"]+)"/);
	if (quoted) return quoted[1];
	const angled = sender.match(/^([^<]*)</);
	if (angled && angled[1].trim()) return angled[1].trim();
	const at = sender.indexOf("@");
	return at > 0 ? sender.slice(0, at) : sender;
}

function senderAddressOf(sender: string | undefined): string {
	if (!sender) return "";
	const angled = sender.match(/<([^>]+)>/);
	if (angled) return angled[1].trim();
	return sender.trim();
}

function rowDomId(row: PaletteRow): string {
	switch (row.kind) {
		case "command":
			return row.item.command.id;
		case "anchor":
			return "search-anchor";
		case "mail":
			return row.email.id;
		case "sender":
			return `sender:${row.address}`;
		case "attachment":
			return `att:${row.email.id}:${row.filename}`;
		default:
			return "command-option";
	}
}

interface PaletteResultButtonProps {
	id: string;
	active: boolean;
	index: number;
	onActivate: () => void;
	children: React.ReactNode;
}

function PaletteResultButton({ id, active, index, onActivate, children }: PaletteResultButtonProps) {
	return (
		<button
			id={id}
			role="option"
			aria-selected={active}
			type="button"
			data-cmd-index={index}
			onMouseEnter={() => {
				// handled by parent via setActiveIndex
			}}
			onClick={onActivate}
			className={cn(
				"flex min-h-11 w-full items-center gap-2.5 px-4 py-2 text-left text-sm transition-colors motion-reduce:transition-none sm:min-h-0",
				active ? "bg-paper-3 text-ink" : "text-ink-2 hover:bg-paper-3",
			)}
		>
			{children}
		</button>
	);
}

function fuzzyMatch(haystack: string, needle: string): boolean {
	if (!needle) return true;
	const h = haystack.toLowerCase();
	const n = needle.toLowerCase();
	if (h.includes(n)) return true;
	// Subsequence fallback: every character of the query must appear in
	// order somewhere in the haystack. Keeps the matcher useful for
	// abbreviations like "rop" -> "Reply Open Panel" without dragging in
	// a fuzzy-search dependency.
	let i = 0;
	for (let j = 0; j < h.length && i < n.length; j++) {
		if (h[j] === n[i]) i++;
	}
	return i === n.length;
}

function filterAndGroup(commands: Command[], query: string): FilteredGroup[] {
	const groups = new Map<string, FilteredItem[]>();
	for (const cmd of commands) {
		const haystack = `${cmd.title} ${cmd.section ?? ""}`;
		if (!fuzzyMatch(haystack, query)) continue;
		const enabled = cmd.when ? cmd.when() : true;
		const section = cmd.section ?? "其他";
		const list = groups.get(section);
		if (list) list.push({ command: cmd, enabled });
		else groups.set(section, [{ command: cmd, enabled }]);
	}
	return Array.from(groups.entries()).map(([section, items]) => ({
		section,
		items,
	}));
}

export default function CommandPalette() {
	const isCommandPaletteOpen = useUIStore((state) => state.isCommandPaletteOpen);
	const closeCommandPalette = useUIStore((state) => state.closeCommandPalette);
	const allCommands = useCommands();
	const [query, setQuery] = useState("");
	const [activeIndex, setActiveIndex] = useState(0);
	const inputRef = useRef<HTMLInputElement>(null);
	const closeRef = useRef<HTMLButtonElement>(null);
	const listRef = useRef<HTMLDivElement>(null);

	// Reset the query each time the palette opens so users start fresh.
	useEffect(() => {
		if (isCommandPaletteOpen) {
			setQuery("");
			setActiveIndex(0);
		}
	}, [isCommandPaletteOpen]);

	const commandGroups = useMemo(
		() => filterAndGroup(allCommands, query.trim()),
		[allCommands, query],
	);

	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { data: currentAccount } = useCurrentAccount();
	const mailboxId = currentAccount?.account?.id;
	const [mailHits, setMailHits] = useState<Email[]>([]);
	const [senderHits, setSenderHits] = useState<Array<{ label: string; address: string }>>([]);
	const [attachmentHits, setAttachmentHits] = useState<Array<{ email: Email; filename: string }>>([]);

	// reference spec: with a query, the palette searches the local mail database for
	// mails, distinct senders and matching attachment filenames (debounced).
	useEffect(() => {
		const q = query.trim();
		if (!isCommandPaletteOpen || !q || !mailboxId) {
			setMailHits([]);
			setSenderHits([]);
			setAttachmentHits([]);
			return;
		}
		const controller = new AbortController();
		const timer = window.setTimeout(() => {
			(async () => {
				try {
					// searchDesktopEmails reads params.query — passing "q" dropped the
					// keyword entirely and the groups listed unfiltered results.
					const mail = await api.searchEmails(mailboxId, { query: q, scope: "all", limit: "5" }, { signal: controller.signal });
					const mails = Array.isArray(mail) ? mail : mail.emails ?? [];
					setMailHits(mails.slice(0, 4));
					const addressed = await api.searchEmails(mailboxId, { query: q, scope: "address", limit: "10" }, { signal: controller.signal });
					const addressedEmails = Array.isArray(addressed) ? addressed : addressed.emails ?? [];
					const seen = new Set<string>();
					const senders: Array<{ label: string; address: string }> = [];
					for (const email of addressedEmails) {
						const label = senderLabelOf(email.sender);
						const address = senderAddressOf(email.sender);
						const key = address || label;
						if (!key || seen.has(key)) continue;
						seen.add(key);
						senders.push({ label, address });
						if (senders.length >= 4) break;
					}
					setSenderHits(senders);
					const withAtt = await api.searchEmails(mailboxId, { query: q, has_attachment: "true", limit: "10" }, { signal: controller.signal });
					const attEmails = Array.isArray(withAtt) ? withAtt : withAtt.emails ?? [];
					const needle = q.toLowerCase();
					const atts: Array<{ email: Email; filename: string }> = [];
					for (const email of attEmails) {
						if (atts.length >= 4) break;
						// Search summaries carry no attachment names; resolve details through
						// the shared query cache (same key the detail panel uses, so already-
						// opened mails cost nothing).
						const detail = await queryClient.fetchQuery({
							queryKey: queryKeys.emails.detail(mailboxId, email.id),
							queryFn: ({ signal: detailSignal }) => api.getEmail(mailboxId, email.id, { signal: detailSignal }),
							staleTime: 30_000,
						});
						for (const att of detail.attachments ?? []) {
							if (att.filename.toLowerCase().includes(needle)) {
								atts.push({ email: detail, filename: att.filename });
								break;
							}
						}
					}
					setAttachmentHits(atts);
				} catch {
					// aborted, or the mail database is unavailable — groups stay empty
				}
			})();
		}, 180);
		return () => {
			window.clearTimeout(timer);
			controller.abort();
		};
	}, [query, isCommandPaletteOpen, mailboxId]);

	const rows = useMemo<PaletteRow[]>(() => {
		const q = query.trim();
		const out: PaletteRow[] = [];
		let index = 0;
		if (!q) {
			for (const g of commandGroups) {
				if (g.section !== "直达" && g.section !== "Navigation") continue;
				out.push({ kind: "section", label: g.section });
				for (const item of g.items) out.push({ kind: "command", item, index: index++ });
			}
			return out;
		}
		out.push({ kind: "section", label: "搜索" });
		out.push({ kind: "anchor", query: q, index: index++ });
		if (mailHits.length) {
			out.push({ kind: "section", label: "邮件" });
			for (const email of mailHits) out.push({ kind: "mail", email, index: index++ });
		}
		if (senderHits.length) {
			out.push({ kind: "section", label: "发件人" });
			for (const s of senderHits) out.push({ kind: "sender", label: s.label, address: s.address, index: index++ });
		}
		if (attachmentHits.length) {
			out.push({ kind: "section", label: "附件" });
			for (const a of attachmentHits) out.push({ kind: "attachment", email: a.email, filename: a.filename, index: index++ });
		}
		const commandItems = commandGroups.flatMap((g) => g.items);
		if (commandItems.length) {
			out.push({ kind: "section", label: "命令" });
			for (const item of commandItems) out.push({ kind: "command", item, index: index++ });
		}
		return out;
	}, [commandGroups, query, mailHits, senderHits, attachmentHits]);

	type SelectableRow = Exclude<PaletteRow, { kind: "section" }>;
	const selectableRows = useMemo(
		() => rows.filter((r): r is SelectableRow => r.kind !== "section"),
		[rows],
	);
	// reference: the search anchor always exists for a non-empty query; when nothing
	// else matched we still show the anchor plus the suggestion grid.
	const onlyAnchor = selectableRows.length === 1 && selectableRows[0].kind === "anchor";

	// Clamp activeIndex when the filter changes.
	useEffect(() => {
		if (activeIndex >= selectableRows.length) setActiveIndex(0);
	}, [selectableRows.length, activeIndex]);

	const runRow = (row: SelectableRow | undefined) => {
		if (!row) return;
		switch (row.kind) {
			case "command": {
				if (!row.item.enabled) return;
				closeCommandPalette();
				// Defer to next tick so the dialog tear-down doesn't swallow the
				// handler's own focus management (e.g. opening the compose
				// window which itself takes focus).
				queueMicrotask(() => row.item.command.handler());
				return;
			}
			case "anchor": {
				closeCommandPalette();
				navigate(`/?q=${encodeURIComponent(row.query)}`);
				return;
			}
			case "mail":
			case "attachment": {
				closeCommandPalette();
				useUIStore.getState().selectEmail(row.email.id);
				return;
			}
			case "sender": {
				closeCommandPalette();
				navigate(`/?q=${encodeURIComponent(row.address)}`);
				return;
			}
		}
	};

	const runActive = () => {
		runRow(selectableRows[activeIndex]);
	};
	const moveActive = (direction: 1 | -1) => {
		if (selectableRows.length === 0) return;
		let next = activeIndex;
		for (let attempts = 0; attempts < selectableRows.length; attempts++) {
			next = (next + direction + selectableRows.length) % selectableRows.length;
			const candidate = selectableRows[next];
			if (candidate.kind !== "command" || candidate.item.enabled) {
				setActiveIndex(next);
				return;
			}
		}
	};

	const handleKeyDown = (event: React.KeyboardEvent) => {
		if (event.nativeEvent.isComposing || event.keyCode === 229) return;
		if (event.key === "ArrowDown") {
			event.preventDefault();
			moveActive(1);
			return;
		}
		if (event.key === "ArrowUp") {
			event.preventDefault();
			moveActive(-1);
			return;
		}
		if (event.key === "Enter") {
			event.preventDefault();
			runActive();
			return;
		}
	};

	// Scroll active row into view as the user navigates.
	useEffect(() => {
		const container = listRef.current;
		if (!container) return;
		const activeEl = container.querySelector<HTMLElement>(
			`[data-cmd-index="${activeIndex}"]`,
		);
		if (activeEl) {
			activeEl.scrollIntoView?.({ block: "nearest" });
		}
	}, [activeIndex]);


	return (
		<DialogPrimitive.Root
			open={isCommandPaletteOpen}
			onOpenChange={(open) => {
				if (!open) closeCommandPalette();
			}}
		>
			<DialogPrimitive.Portal>
				<DialogPrimitive.Overlay
					className={cn(
						"fixed inset-0 z-50 bg-ink/50",
						"transition-opacity duration-150",
						"data-[state=open]:opacity-100 data-[state=closed]:opacity-0",
					)}
				/>
				<DialogPrimitive.Content
					onOpenAutoFocus={(e) => {
						e.preventDefault();
						(window.matchMedia?.("(pointer: coarse)").matches
							? closeRef.current
							: inputRef.current)?.focus({ preventScroll: true });
					}}
					className={cn(
						"fixed left-1/2 top-[max(0.5rem,env(safe-area-inset-top))] z-50 flex max-h-[min(60dvh,30rem)] w-[calc(100%-1rem)] max-w-xl -translate-x-1/2 flex-col sm:top-[20%] sm:max-h-[70dvh]",
						"overflow-hidden rounded-xl border border-edge bg-paper-2 text-ink shadow-[var(--shadow-3)] motion-reduce:transition-none",
						"transition-opacity duration-150",
						"data-[state=open]:opacity-100 data-[state=closed]:opacity-0",
					)}
				>
					<DialogPrimitive.Title className="sr-only">
						命令面板
					</DialogPrimitive.Title>
					<DialogPrimitive.Description className="sr-only">
						搜索并运行 WeMail 命令。使用上下方向键导航，回车执行。
					</DialogPrimitive.Description>

					<div className="flex shrink-0 items-center gap-2 border-b border-edge px-4 py-1.5">
						<MagnifyingGlassIcon size={16} className="text-ink-3" />
						<input
							ref={inputRef}
							type="text"
							value={query}
							onChange={(e) => {
								setQuery(e.target.value);
								setActiveIndex(0);
							}}
							onKeyDown={handleKeyDown}
							placeholder="搜索命令…"
							role="combobox"
							aria-label="搜索命令"
							aria-autocomplete="list"
							aria-expanded={isCommandPaletteOpen}
							aria-controls="command-palette-options"
							aria-activedescendant={
								selectableRows[activeIndex]
									? `command-option-${rowDomId(selectableRows[activeIndex])}`
									: undefined
							}
							className="min-h-11 min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-ink-3 focus:outline-none sm:text-sm [@media(pointer:coarse)]:text-base"
							data-testid="command-palette-input"
						/>
						<DialogPrimitive.Close ref={closeRef} className="min-h-11 rounded-md px-2 text-sm text-ink-3 hover:bg-paper-3 focus-visible:ring-2 focus-visible:ring-ring sm:[@media(pointer:fine)]:hidden">关闭</DialogPrimitive.Close>
					</div>

					<div
						id="command-palette-options"
						ref={listRef}
						role="listbox"
						aria-label="命令搜索结果"
						className="min-h-0 overflow-y-auto overscroll-contain py-1"
						data-testid="command-palette-list"
					>
						{selectableRows.length === 0 || onlyAnchor ? (
						<>
														{onlyAnchor ? (
								<div className="py-1">
									<div className="px-4 py-1 text-xs font-semibold uppercase tracking-wider text-ink-3">搜索</div>
									<button
										id="command-option-search-anchor"
										role="option"
										aria-selected={activeIndex === 0}
										type="button"
										data-cmd-index={0}
										data-cmd-id="search-anchor"
										onClick={() => navigate(`/?q=${encodeURIComponent(query.trim())}`)}
										className={cn(
											"flex min-h-11 w-full items-center gap-2 px-4 py-2 text-left text-sm transition-colors motion-reduce:transition-none sm:min-h-0",
											activeIndex === 0 ? "bg-paper-3 text-ink" : "text-ink-2 hover:bg-paper-3",
										)}
									>
										<MagnifyingGlassIcon size={14} className="shrink-0 text-ink-3" />
										<span className="truncate">搜索邮件 “{query.trim()}”</span>
									</button>
								</div>
							) : null}
							<div className="px-3 py-3" data-testid="command-palette-empty">
								<p className="px-1 pb-2 text-sm text-ink-3 [overflow-wrap:anywhere]">
									{query.trim() ? `未找到「${query.trim()}」相关的命令，试试这些：` : "试试这些："}
								</p>
								<div className="grid grid-cols-2 gap-2">
									{pickEmptyStateCommands(allCommands).map((item) => (
										<button
											key={item.command.id}
											type="button"
											onClick={() => runRow({ kind: "command", item, index: 0 })}
											className="flex min-h-16 items-start gap-2.5 rounded-lg border border-edge bg-paper-2 p-2.5 text-left transition-colors hover:border-edge-2 hover:bg-summary-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
										>
											<span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-coral" aria-hidden="true" />
											<span className="min-w-0">
												<span className="block truncate text-sm text-ink">{item.command.title}</span>
												<span className="block truncate text-xs text-ink-3">{item.command.section ?? "其他"}</span>
											</span>
										</button>
									))}
								</div>
							</div>
						</>
					) : (
						rows.map((row) => {
							if (row.kind === "section") {
								return (
									<div key={`section:${row.label}`} className="py-1">
										<div className="px-4 py-1 text-xs font-semibold uppercase tracking-wider text-ink-3">
											{row.label}
										</div>
									</div>
								);
							}
							const idx = row.index;
							const isActive = idx === activeIndex;
							const domId = `command-option-${rowDomId(row)}`;
							if (row.kind === "anchor") {
								return (
									<button
										id={domId}
										role="option"
										aria-selected={isActive}
										key="search-anchor"
										type="button"
										data-cmd-index={idx}
										data-cmd-id="search-anchor"
										onMouseEnter={() => setActiveIndex(idx)}
										onClick={() => {
											setActiveIndex(idx);
											runRow(row);
										}}
										className={cn(
											"flex min-h-11 w-full items-center gap-2 px-4 py-2 text-left text-sm transition-colors motion-reduce:transition-none sm:min-h-0",
											isActive ? "bg-paper-3 text-ink" : "text-ink-2 hover:bg-paper-3",
										)}
									>
										<MagnifyingGlassIcon size={14} className="shrink-0 text-ink-3" />
										<span className="truncate">搜索邮件 “{row.query}”</span>
									</button>
								);
							}
							const activate = () => {
								setActiveIndex(idx);
								runRow(row);
							};
							if (row.kind === "command") {
								return (
									<button
										id={domId}
										role="option"
										aria-selected={isActive}
										key={row.item.command.id}
										type="button"
										data-cmd-index={idx}
										data-cmd-id={row.item.command.id}
										disabled={!row.item.enabled}
										onMouseEnter={() => setActiveIndex(idx)}
										onClick={activate}
										className={cn(
											"flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2 text-left text-sm transition-colors motion-reduce:transition-none sm:min-h-0",
											isActive ? "bg-paper-3 text-ink" : "text-ink-2 hover:bg-paper-3",
											!row.item.enabled && "opacity-40 cursor-not-allowed",
										)}
									>
										<span className="truncate">{highlightTitle(row.item.command.title, query)}</span>
										{row.item.command.shortcut ? (
											<ShortcutHint shortcut={row.item.command.shortcut} />
										) : null}
									</button>
								);
							}
							if (row.kind === "mail") {
								return (
									<PaletteResultButton
										key={row.email.id}
										id={domId}
										active={isActive}
										index={idx}
										onActivate={activate}
									>
										<SenderAvatar sender={row.email.sender} size={18} />
										<span className="min-w-0 flex-1 truncate">
											{senderLabelOf(row.email.sender)}
											<span className="mx-1.5 text-ink-4">·</span>
											{highlightTitle(row.email.subject, query)}
										</span>
									</PaletteResultButton>
								);
							}
							if (row.kind === "sender") {
								return (
									<PaletteResultButton
										key={`sender:${row.address}`}
										id={domId}
										active={isActive}
										index={idx}
										onActivate={activate}
									>
										<SenderAvatar sender={row.address} size={18} />
										<span className="min-w-0 flex-1 truncate">
											{row.label}
											<span className="mx-1.5 text-ink-4">·</span>
											{row.address}
										</span>
									</PaletteResultButton>
								);
							}
							return (
								<PaletteResultButton
									key={`att:${row.email.id}:${row.filename}`}
									id={domId}
									active={isActive}
									index={idx}
									onActivate={activate}
								>
									<PaperclipIcon size={14} className="shrink-0 text-ink-3" />
									<span className="min-w-0 flex-1 truncate">
										{row.filename}
										<span className="mx-1.5 text-ink-4">·</span>
										{senderLabelOf(row.email.sender)}
									</span>
								</PaletteResultButton>
							);
						})
						)}
					</div>
				</DialogPrimitive.Content>
			</DialogPrimitive.Portal>
		</DialogPrimitive.Root>
	);
}
