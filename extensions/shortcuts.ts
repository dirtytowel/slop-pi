import { getSupportedThinkingLevels } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, matchesKey } from "@earendil-works/pi-tui";

export default (pi: ExtensionAPI) => {
	pi.on("input", (event, ctx) => {
		if (event.source === "extension" || event.text.trim() !== ":q") return { action: "continue" };
		ctx.shutdown();
		return { action: "handled" };
	});

	pi.registerShortcut("ctrl+shift+p", {
		description: "Cycle thinking level backwards",
		handler: (ctx) => {
			if (!ctx.model?.reasoning) return ctx.ui.notify("Current model does not support thinking", "info");
			const levels = getSupportedThinkingLevels(ctx.model);
			pi.setThinkingLevel(levels.at(Math.max(levels.indexOf(pi.getThinkingLevel()), 0) - 1)!);
			ctx.ui.notify(`Thinking level: ${pi.getThinkingLevel()}`, "info");
		},
	});

	pi.registerShortcut("ctrl+t", { description: "Toggle undo-tree", handler: () => pi.sendUserMessage("/undo-tree", { expandPromptTemplates: true }) });
	pi.on("session_start", (_e, ctx) => {
		if (ctx.mode !== "tui") return;
		let tui: any;
		ctx.ui.setWidget("undo-tree-key", (t) => ((tui = t), { render: () => [], invalidate() {} }));
		ctx.ui.setWidget("undo-tree-key", undefined);
		ctx.ui.onTerminalInput((data) => {
			const f = tui?.getFocusedComponent();
			if (!f?.previewPane || !f.navigator || isKeyRelease(data) || !matchesKey(data, "ctrl+t")) return;
			f.onCancel();
			return { consume: true };
		});
	});
};
