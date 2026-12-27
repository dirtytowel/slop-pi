import { getSupportedThinkingLevels } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default (pi: ExtensionAPI) => pi.registerShortcut("ctrl+shift+p", {
	description: "Cycle thinking level backwards",
	handler: (ctx) => {
		if (!ctx.model?.reasoning) return ctx.ui.notify("Current model does not support thinking", "info");
		const levels = getSupportedThinkingLevels(ctx.model);
		pi.setThinkingLevel(levels.at(Math.max(levels.indexOf(pi.getThinkingLevel()), 0) - 1)!);
		ctx.ui.notify(`Thinking level: ${pi.getThinkingLevel()}`, "info");
	},
});
