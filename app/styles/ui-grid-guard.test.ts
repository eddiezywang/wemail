import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** UI 禁令守卫（DESIGN.md「AI UI 禁令」第 4/5 条）：
 *  1. 禁止 text-[Npx] / rounded-[Npx] 硬编码 —— 必须用语义 token。
 *  2. 其余任意 [Npx] 值必须是 4px 的倍数。 */
function walk(dir: string, files: string[] = []): string[] {
	for (const name of readdirSync(dir)) {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) walk(p, files);
		else if (name.endsWith(".tsx") && !name.endsWith(".test.tsx")) files.push(p);
	}
	return files;
}

function violations(): string[] {
	const found: string[] = [];
	for (const dir of ["../components", "../routes"]) {
		for (const file of walk(fileURLToPath(new URL(dir, import.meta.url)))) {
			const lines = readFileSync(file, "utf8").split("\n");
			lines.forEach((line, i) => {
				for (const m of line.matchAll(/\[(\d+)px\]/g)) {
					const px = Number(m[1]);
					const kind = /text-\[\d+px\]|rounded-\[\d+px\]/.test(line) ? "hardcoded text/rounded size" : "off-4px-grid size";
					if (px % 4 !== 0 || kind === "hardcoded text/rounded size") {
						found.push(`${file}:${i + 1}: ${kind} [${px}px]`);
					}
				}
			});
		}
	}
	return found;
}

describe("UI grid guard (DESIGN.md prohibitions)", () => {
	it("no hardcoded text/rounded px, all arbitrary px on 4px grid", () => {
		expect(violations()).toEqual([]);
	});
});
