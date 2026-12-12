import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
	resolve: {
		alias: {
			obsidian: path.resolve(import.meta.dirname, "tests/__mocks__/obsidian.ts"),
		},
	},
	test: {
		environment: "happy-dom",
		setupFiles: ["./tests/setupDom.ts"],
		include: ["tests/**/*.test.ts"],
		coverage: {
			provider: "v8",
			reporter: ["text", "html", "json-summary"],
			include: ["src/**/*.ts"],
			exclude: ["src/main.ts"],
		},
	},
});
