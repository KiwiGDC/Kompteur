import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";

const SUMMARY_PATH = path.resolve("coverage/coverage-summary.json");
const BADGE_PATH = path.resolve("coverage/coverage-badge.json");

if (!existsSync(SUMMARY_PATH)) {
	console.error(
		`[coverage-report] Missing ${SUMMARY_PATH}. Run "npm run test:coverage" first.`
	);
	process.exit(1);
}

const raw = JSON.parse(readFileSync(SUMMARY_PATH, "utf8"));
const total = raw.total;

function pct(metric) {
	if (!metric || typeof metric.pct !== "number") return 0;
	return Math.round(metric.pct * 10) / 10;
}

function statusDot(value) {
	if (value >= 80) return "🟢";
	if (value >= 60) return "🟡";
	if (value >= 40) return "🟠";
	return "🔴";
}

function badgeColor(value) {
	if (value >= 80) return "brightgreen";
	if (value >= 60) return "yellowgreen";
	if (value >= 40) return "yellow";
	return "red";
}

function formatMetric(metric) {
	const v = pct(metric);
	return `${statusDot(v)} ${v}% (${metric.covered}/${metric.total})`;
}

const cwdPrefix = process.cwd().replace(/\\/g, "/") + "/";
const files = Object.entries(raw)
	.filter(([key]) => key !== "total")
	.map(([filePath, metrics]) => {
		const norm = filePath.replace(/\\/g, "/");
		const rel = norm.startsWith(cwdPrefix) ? norm.slice(cwdPrefix.length) : norm;
		return { rel, metrics };
	})
	.sort((a, b) => a.rel.localeCompare(b.rel));

const lines = [
	"## 📊 Kompteur — Test Coverage Report",
	"",
	`| File | Statements | Branches | Functions | Lines |`,
	`| :--- | :---: | :---: | :---: | :---: |`,
	`| **Total** | **${formatMetric(total.statements)}** | **${formatMetric(total.branches)}** | **${formatMetric(total.functions)}** | **${formatMetric(total.lines)}** |`,
];

for (const { rel, metrics } of files) {
	lines.push(
		`| \`${rel}\` | ${formatMetric(metrics.statements)} | ${formatMetric(metrics.branches)} | ${formatMetric(metrics.functions)} | ${formatMetric(metrics.lines)} |`
	);
}

lines.push("");

const markdown = lines.join("\n");

// 1. Write Shields.io Endpoint JSON for dynamic coverage badge
const totalLinesPct = pct(total.lines);
const badgePayload = {
	schemaVersion: 1,
	label: "coverage",
	message: `${totalLinesPct}%`,
	color: badgeColor(totalLinesPct),
};

mkdirSync(path.dirname(BADGE_PATH), { recursive: true });
writeFileSync(BADGE_PATH, JSON.stringify(badgePayload, null, 2) + "\n", "utf8");

// 2. Append table to GitHub Actions Step Summary when running in CI
const summaryFile = process.env.GITHUB_STEP_SUMMARY;
if (summaryFile) {
	appendFileSync(summaryFile, markdown + "\n", "utf8");
	console.log(`[coverage-report] Appended coverage table to GITHUB_STEP_SUMMARY.`);
} else {
	console.log(markdown);
}

console.log(
	`[coverage-report] Wrote badge JSON (${badgePayload.message}, ${badgePayload.color}) -> ${BADGE_PATH}`
);
