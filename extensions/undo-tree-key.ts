import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, matchesKey } from "@earendil-works/pi-tui";

export default (pi: ExtensionAPI) => {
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
