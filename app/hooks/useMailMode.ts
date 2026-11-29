// Copyright (c) 2026 Cloudflare, Inc.
// Modified for WeMail.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { useCurrentAccount } from "~/queries/currentAccount";

export type MailMode = "public" | "internal";

/**
 * Account-aware UI mode. Internal deployments (webank mailboxes) are
 * dominated by system-notification accounts with no public favicon, so the
 * avatar/badge layer is switched off and the list falls back to the plain
 * pre-reference rows. Detection is by account email domain — the webank
 * IMAP endpoint (wemail.webank.com) serves exactly those accounts.
 */
export function useMailMode(): { mode: MailMode; internal: boolean } {
	const { data } = useCurrentAccount();
	const email = data?.account?.emailAddress ?? "";
	const internal = /@webank\.com$/i.test(email);
	return { mode: internal ? "internal" : "public", internal };
}
