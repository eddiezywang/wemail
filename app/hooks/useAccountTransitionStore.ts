// Copyright (c) 2026 Cloudflare, Inc.
// Modified for WeMail.
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { create } from "zustand";

export interface AccountIdentity {
	id: string;
	name: string;
	emailAddress: string;
}

interface AccountTransitionState {
	/** Account we switched AWAY from (drives the identity card). */
	previous: AccountIdentity | null;
	/** Increments on every account change so the card remounts its timers. */
	epoch: number;
	/** Signals the workbench to run the 200ms crossfade veil. */
	veilEpoch: number;
	beginTransition: (previous: AccountIdentity) => void;
	endTransition: () => void;
}

/**
 * Account-switch transition state (reference-style): identity card for the
 * previous account + a one-shot crossfade veil. WeMail is single-account
 * today, so this fires when the configured account changes (settings) and
 * is ready for multi-account without rework.
 */
export const useAccountTransitionStore = create<AccountTransitionState>((set) => ({
	previous: null,
	epoch: 0,
	veilEpoch: 0,
	beginTransition: (previous) =>
		set((state) => ({ previous, epoch: state.epoch + 1, veilEpoch: state.veilEpoch + 1 })),
	endTransition: () => set({ previous: null }),
}));

/** Deterministic accent hue for an account id (design contract: per-account re-tint). */
const ACCENT_HUES = [14, 22, 32, 45, 78, 100, 130, 158, 172, 190, 205, 215];

/** Deterministic accent hue for an account id (design contract: per-account
 * re-tint, never violet — hues restricted to coral/amber/green/teal/steel). */
export function accountAccentHue(id: string): number {
	let hash = 5381;
	for (let i = 0; i < id.length; i++) {
		hash = ((hash << 5) + hash + id.charCodeAt(i)) | 0;
	}
	return ACCENT_HUES[Math.abs(hash) % ACCENT_HUES.length];
}
