import { useEffect, useState } from "react";

const STORAGE_PREFIX = "wemail.mailboxNavigation.expanded.v2";

function storageKey(accountId: string) {
	return `${STORAGE_PREFIX}.${accountId}`;
}
function readExpanded(accountId: string | undefined): boolean {
	if (!accountId || typeof window === "undefined") return true;
	try {
		// reference: the smart-view tree starts collapsed by default.
		return window.localStorage.getItem(storageKey(accountId)) === "true";
	} catch {
		return true;
	}
}
export function useMailboxNavigationState(accountId: string | undefined) {
	const [expanded, setExpandedState] = useState(() => readExpanded(accountId));

	useEffect(() => {
		setExpandedState(readExpanded(accountId));
	}, [accountId]);

	const setExpanded = (next: boolean | ((current: boolean) => boolean)) => {
		setExpandedState((current) => {
			const resolved = typeof next === "function" ? next(current) : next;
			if (accountId && typeof window !== "undefined") {
				try {
					window.localStorage.setItem(storageKey(accountId), String(resolved));
				} catch {
					// Local navigation preferences are best-effort.
				}
			}
			return resolved;
		});
	};

	return { expanded, setExpanded };
}
