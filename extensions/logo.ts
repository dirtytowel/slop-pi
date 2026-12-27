import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type ExtensionAPI, getAgentDir, keyHint, keyText, rawKeyHint, VERSION } from "@earendil-works/pi-coding-agent";
import { truncateToWidth } from "@earendil-works/pi-tui";

export default function logoExtension(pi: ExtensionAPI): void {
	pi.on("session_start", (_event, ctx) => {
		const file = join(getAgentDir(), "logo.txt");
		if (ctx.mode !== "tui" || !existsSync(file)) return;
		const art = readFileSync(file, "utf8").trimEnd().split(/\r?\n/);
		ctx.ui.setHeader((_tui, theme) => ({
			render: (width) => [
				...art.map((line) => theme.fg("accent", line)),
				theme.fg("dim", `v${VERSION}`),
				[keyHint("app.interrupt", "interrupt"), rawKeyHint(`${keyText("app.clear")}/${keyText("app.exit")}`, "clear/exit"), rawKeyHint("/", "commands"), rawKeyHint("!", "bash"), rawKeyHint("/hotkeys", "all keys")].join(theme.fg("muted", " · ")),
			].map((line) => truncateToWidth(` ${line}`, width)),
			invalidate() {},
		}));
	});
}
