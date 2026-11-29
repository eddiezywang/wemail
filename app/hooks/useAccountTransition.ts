// Copyright (c) 2026 Cloudflare, Inc.
// Modified for WeMail.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { useEffect, useRef } from "react";
import { useCurrentAccount } from "~/queries/currentAccount";
import { useAccountTransitionStore, type AccountIdentity } from "~/hooks/useAccountTransitionStore";

/**
 * Watches the configured account: writes the per-account `--accent` hue and,
 * whenever the account identity changes, triggers the reference-style transition
 * (crossfade veil + previous-account identity card). WeMail is single-account
 * today, so this fires when the configured account changes (settings) and is
 * ready for multi-account without rework.
 */
export function useAccountTransition() {
	const { data } = useCurrentAccount();
	const accountId = data?.account?.id ?? null;
	const beginTransition = useAccountTransitionStore((s) => s.beginTransition);
	const endTransition = useAccountTransitionStore((s) => s.endTransition);
	const prevRef = useRef<AccountIdentity | null>(null);

	// Accent follows the active theme (暖石 = coral orange). Per-account hue
	// overrides were rejected in review — selection/tags must stay on-theme.
	// The transition machinery (identity card + crossfade) still fires on
	// account changes.
	void accountId;

	// Identity change → transition.
	const displayName = data?.account?.displayName;
	const emailAddress = data?.account?.emailAddress;
	const identity: AccountIdentity | null = accountId
		? { id: accountId, name: displayName ?? emailAddress ?? "", emailAddress: emailAddress ?? "" }
		: null;
	const identityRef = useRef<AccountIdentity | null>(null);
	identityRef.current = identity;

	useEffect(() => {
		const identityNow = identityRef.current;
		if (!identityNow) return;
		const previous = prevRef.current;
		prevRef.current = identityNow;
		if (!previous || previous.id === identityNow.id) return;
		beginTransition(previous);
		const timer = window.setTimeout(() => endTransition(), 1800);
		return () => window.clearTimeout(timer);
	}, [accountId]);
}
