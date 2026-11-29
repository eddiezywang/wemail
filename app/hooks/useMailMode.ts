// Copyright (c) 2026 Cloudflare, Inc.
// Modified for WeMail.
// Licensed under the Apache License, Version 2.0 found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { useEditionFeatures } from "./useEditionFeatures";

export type MailMode = "public" | "simple";

/**
 * Inbox presentation mode. Deployments whose mailboxes are dominated by
 * system notifications (no public sender favicons, high-volume alerts from
 * a handful of senders) enable the `simpleInbox` edition feature: the list
 * drops the avatar/badge layer and folds repeated notifications into summary
 * rows. The switch is an edition feature, not account sniffing, so the
 * open-source build has no deployment identifiers compiled in.
 */
export function useMailMode(): { mode: MailMode; simple: boolean } {
	const { simpleInbox } = useEditionFeatures();
	return { mode: simpleInbox ? "simple" : "public", simple: simpleInbox };
}
