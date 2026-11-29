const fs = require("fs");
const path = "app/routes/_workbench.tsx";
let s = fs.readFileSync(path, "utf8").replace(/\r\n/g, "\n");

const old = [
	'\t\t\t<p className={active.length === 0 ? "hidden" : "mt-1 flex flex-wrap items-center text-ui text-ink-2"}>',
	"\t\t\t\t你有",
].join("\n");

const neu = [
	"\t\t\t{active.length === 0 ? (",
	'\t\t\t\t<p className="mt-1 text-ui text-ink-3" data-testid="home-inbox-zero">',
	"\t\t\t\t\t全部处理完了，今天很清净。",
	"\t\t\t\t</p>",
	"\t\t\t) : (",
	'\t\t\t<p className="mt-1 flex flex-wrap items-center text-ui text-ink-2">',
	"\t\t\t\t你有",
].join("\n");

if (!s.includes(old)) {
	console.error("counts line not found");
	process.exit(1);
}
s = s.replace(old, neu);

// 关闭标签：原「你有」行的 </p> 保持不变即可（JSX 三元闭合）
fs.writeFileSync(path, s, "utf8");
console.log("inbox-zero line added");
