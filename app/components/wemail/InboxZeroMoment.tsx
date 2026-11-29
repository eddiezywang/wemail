// Copyright (c) 2026 Cloudflare, Inc.
// Modified for WeMail.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { PaperPlaneTiltIcon } from "@phosphor-icons/react/PaperPlaneTilt";
import { useAccountTodos } from "~/queries/todos";
import { useCurrentAccount } from "~/queries/currentAccount";

export interface FolderUnread {
	id: string;
	name: string;
	unreadCount: number;
}

/**
 * Inbox-zero dealt moment: the list went from "workbench" to "nothing to
 * do" — say it in type, centered, with exactly one next action. Renders
 * instead of the greeting row when the inbox is empty; a non-empty inbox
 * never sees it.
 */
export function InboxZeroMoment({
	accountName,
	otherFolders = [],
	syncing,
	onOpenFolder,
}: {
	accountName: string;
	otherFolders?: FolderUnread[];
	syncing?: boolean;
	onOpenFolder?: (folderId: string) => void;
}) {
	const navigate = useNavigate();
	const hour = new Date().getHours();
	const greet = hour < 12 ? "早上好" : hour < 18 ? "下午好" : "晚上好";
	const { data: currentAccount } = useCurrentAccount();
	const mailboxId = currentAccount?.account?.id;
	const openTodos = useAccountTodos(mailboxId, "open");
	const openTodoCount = openTodos.data?.pages[0]?.totalCount ?? 0;
	const otherUnreadTotal = otherFolders.reduce((sum, f) => sum + f.unreadCount, 0);
	// One-shot entrance per mount; the parent re-mounts us when the zero
	// state re-enters, which is the only time it should play.
	const [entered, setEntered] = useState(false);
	useEffect(() => {
		const id = requestAnimationFrame(() => setEntered(true));
		return () => cancelAnimationFrame(id);
	}, []);

	return (
		<div className="flex h-full items-center justify-center">
			<div
				data-testid="inbox-zero-moment"
				className={`max-w-[460px] text-center transition-[opacity,transform] duration-200 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none ${
					entered ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
				}`}
			>
				<PaperPlaneTiltIcon size={34} className="mx-auto mb-3 text-ink-3" weight="regular" />
				<h1 className="font-serif-display text-panel-title font-semibold tracking-[.01em] text-ink">今天很干净。</h1>
				<p className="mt-2.5 text-ui text-ink-2">
					{greet}
					{accountName ? `,${accountName}` : ""}。收件箱已全部处理。
					{syncing ? <span className="ml-1 text-ink-3">正在同步邮件…</span> : null}
				</p>
				{otherUnreadTotal > 0 ? (
					<div className="mt-6 flex justify-center">
						<button
							type="button"
							data-testid="inbox-zero-cta"
							className="rounded-full bg-coral px-5 py-2 text-ui font-semibold text-white shadow-[0_1px_2px_rgba(31,29,26,.12)] transition-[transform,filter,box-shadow] duration-150 ease-[cubic-bezier(.2,.8,.2,1)] hover:-translate-y-px hover:brightness-105 hover:shadow-[0_3px_8px_rgba(31,29,26,.16)] active:translate-y-0 active:scale-[.985] active:shadow-none motion-reduce:transition-none motion-reduce:hover:translate-y-0"
							onClick={() => onOpenFolder?.("all-mail")}
						>
							处理其他文件夹的 <span className="tabular-nums">{otherUnreadTotal}</span> 封 →
						</button>
					</div>
				) : null}
				{otherUnreadTotal > 0 && onOpenFolder ? (
					<p className="mt-4 text-ui text-ink-3">
						或直去：
						{otherFolders.map((f, i) => (
							<span key={f.id}>
								{i > 0 ? <span className="mx-1">·</span> : null}
								<button
									type="button"
									className="text-ink-2 transition-colors duration-150 hover:text-ink"
									onClick={() => onOpenFolder?.(f.id)}
								>
									{f.name} <span className="tabular-nums">{f.unreadCount}</span>
								</button>
							</span>
						))}
					</p>
				) : null}
				{openTodoCount > 0 ? (
					<p className="mt-5 text-meta text-ink-3" data-testid="inbox-zero-ai-hint">
						AI 建议 <b className="font-semibold text-ink-2">{openTodoCount}</b> 封待处理 ·{" "}
						<button type="button" className="text-coral hover:underline" onClick={() => navigate("/todos")}>
							查看
						</button>
					</p>
				) : null}
			</div>
		</div>
	);
}
