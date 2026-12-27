import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { decodePrintableKey, isKeyRelease, matchesKey } from "@earendil-works/pi-tui";

export default function (pi: ExtensionAPI) {
	pi.on("session_start", (_e, ctx) => {
		if (ctx.mode !== "tui") return;
		let tui: any, last: any, insert = false, popup = false;
		ctx.ui.setWidget("modal-pickers", (t) => ((tui = t), { render: () => [], invalidate() {} }));
		ctx.ui.setWidget("modal-pickers", undefined);
		ctx.ui.onTerminalInput((data) => {
			let f = tui?.getFocusedComponent();
			while (f?.submenuComponent) f = f.submenuComponent;
			if (!f || f.labelInput || f.mode === "rename" || f.sessionList?.confirmingDeletePath) return;
			const t = f.treeList ?? f.sessionList ?? f, ac = !!f.isShowingAutocomplete?.();
			if (!ac) popup = false;
			if ((!t.searchInput && !f.treeList && !ac) || isKeyRelease(data)) return;
			if (t !== last || (ac && !popup)) (last = t), (popup = ac), (insert = ac && f.autocompleteState !== "force");
			const set = (on: boolean) => { insert = on; if (t.searchInput) t.searchInput.prompt = on ? "/ " : "> "; tui.requestRender(); return { consume: true }; };
			if (insert) return matchesKey(data, "escape") ? set(false) : undefined;
			const c = decodePrintableKey(data) ?? ([...data].length === 1 && data >= " " && data !== "\x7f" ? data : undefined);
			if (c === "j" || c === "k") return { data: c === "j" ? "\x1b[B" : "\x1b[A" };
			if (c === "/" || c === "i") return set(true);
			if (c === "q") return { data: "\x1b" };
			if (c && !(c === " " && t.items) && !(f.treeList && /[LT]/.test(c))) return { consume: true };
		});
	});
}
