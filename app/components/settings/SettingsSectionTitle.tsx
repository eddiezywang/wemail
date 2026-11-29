import type { ReactNode } from "react";

export function SettingsSectionTitle({ children, className = "" }: { children: ReactNode; className?: string }) {
	return (
		<h2 className={`font-serif-display text-panel-title font-semibold leading-7 text-ink ${className}`}>
			{children}
		</h2>
	);
}
