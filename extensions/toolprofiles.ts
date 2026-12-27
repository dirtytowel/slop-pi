import { CustomEditor, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";

const READ_TOOLS = ["read", "grep", "find", "ls"];
const SEARCH_TOOLS = ["web_search", "get_search_content"];
const WEB_TOOLS = ["web_search", "source_check", "fetch_content", "get_search_content"];

const TOOLS = {
	read: READ_TOOLS,
	web: [...READ_TOOLS, ...SEARCH_TOOLS],
	shell: [...READ_TOOLS, "bash", ...WEB_TOOLS],
	write: [...READ_TOOLS, "bash", "edit", "write", ...WEB_TOOLS],
	none: [] as string[],
	net: WEB_TOOLS,
} satisfies Record<string, string[]>;
type ToolProfile = keyof typeof TOOLS;
const PROFILES = Object.keys(TOOLS) as ToolProfile[];
const MODE_OPTIONS = [...PROFILES, "cycle", "on", "off", "status"];
const MODE_ENTRY = "agent-mode-state";

interface ModeState {
	mode: ToolProfile;
	enabled?: boolean;
}

class ModeEditor extends CustomEditor {
	constructor(tui: ConstructorParameters<typeof CustomEditor>[0], theme: ConstructorParameters<typeof CustomEditor>[1], keybindings: ConstructorParameters<typeof CustomEditor>[2], private readonly getModeBorderColor: () => (text: string) => string) {
		super(tui, theme, keybindings);
	}

	render(width: number): string[] {
		this.borderColor = this.getModeBorderColor();
		return super.render(width);
	}
}

export default function toolProfilesExtension(pi: ExtensionAPI): void {
	let mode: ToolProfile = "read";
	let modesEnabled = true;

	const modeColor = () =>
		!modesEnabled ? "borderMuted" : mode === "write" ? "error" : mode === "shell" ? "warning" : mode === "web" ? "success" : "accent";

	function setStatus(ctx: ExtensionContext): void {
		ctx.ui.setStatus("mode", modesEnabled ? ctx.ui.theme.fg(modeColor(), `tools:${mode}`) : undefined);
	}

	function persist(): void {
		pi.appendEntry<ModeState>(MODE_ENTRY, { mode, enabled: modesEnabled });
	}

	function applyMode(ctx: ExtensionContext, next: ToolProfile, persistState = true): void {
		mode = next;
		modesEnabled = true;
		pi.setActiveTools(TOOLS[mode]);
		setStatus(ctx);
		if (persistState) persist();
	}

	function disableModes(ctx: ExtensionContext): void {
		modesEnabled = false;
		pi.setActiveTools(pi.getAllTools().map((t) => t.name));
		setStatus(ctx);
		persist();
		ctx.ui.notify("Tool profiles disabled. All tools active; prompt decides.", "warning");
	}

	function cycleMode(ctx: ExtensionContext, step = 1): void {
		applyMode(ctx, PROFILES[(PROFILES.indexOf(mode) + step + PROFILES.length) % PROFILES.length] ?? "read");
	}

	for (const p of PROFILES) {
		pi.registerCommand(p, {
			description: `Switch to ${p} tool profile (${TOOLS[p].join(", ")})`,
			handler: async (_args, ctx) => applyMode(ctx, p),
		});
	}

	pi.registerCommand("mode", {
		description: `Show or change tool profile: /mode ${MODE_OPTIONS.join("|")}`,
		handler: async (args, ctx) => {
			const choice = args.trim().toLowerCase();
			if (!choice || choice === "status") {
				ctx.ui.notify(
					`Tool profiles: ${modesEnabled ? "enabled" : "disabled"}\nCurrent profile: ${mode}\nModel: ${ctx.model ? `${ctx.model.provider}/${ctx.model.id}` : "none"}\nThinking: ${pi.getThinkingLevel()}\nActive tools: ${pi.getActiveTools().join(", ")}`,
					"info",
				);
			} else if (choice === "on" || choice === "enable") applyMode(ctx, mode);
			else if (choice === "off" || choice === "disable") disableModes(ctx);
			else if (choice === "cycle" || choice === "toggle") cycleMode(ctx);
			else if (PROFILES.includes(choice as ToolProfile)) applyMode(ctx, choice as ToolProfile);
			else ctx.ui.notify(`Usage: /mode ${MODE_OPTIONS.join(" | ")}`, "warning");
		},
	});

	pi.registerCommand("modes", {
		description: `Toggle ${PROFILES.join("/")} tool profiles on/off`,
		handler: async (args, ctx) => {
			const choice = args.trim().toLowerCase();
			if (choice === "off" || choice === "disable" || (!choice && modesEnabled)) disableModes(ctx);
			else applyMode(ctx, mode);
		},
	});

	pi.registerShortcut("tab", {
		description: `Cycle ${PROFILES.join("/")} tool profiles`,
		handler: cycleMode,
	});

	pi.registerShortcut("shift+tab", {
		description: "Cycle tool profile backwards",
		handler: (ctx) => cycleMode(ctx, -1),
	});

	for (const [index, p] of PROFILES.entries()) {
		pi.registerShortcut(`alt+${index + 1}`, {
			description: `Switch to ${p} tool profile`,
			handler: (ctx) => applyMode(ctx, p),
		});
	}

	pi.on("tool_call", (event) => {
		if (!modesEnabled || TOOLS[mode].includes(event.toolName)) return;
		return {
			block: true,
			reason: `Blocked by ${mode} tool profile. Switch profiles with /mode or Tab to use ${event.toolName}.`,
		};
	});

	pi.on("before_agent_start", (e) => (modesEnabled ? { systemPrompt: `${e.systemPrompt}\n\nActive tool profile: ${mode} (${TOOLS[mode].join(", ") || "no tools"})` } : undefined));

	pi.on("session_start", (_event, ctx) => {
		ctx.ui.setEditorComponent((tui, theme, keybindings) => new ModeEditor(tui, theme, keybindings, () => (text) => ctx.ui.theme.fg(modeColor(), text)));
		const last = ctx.sessionManager
			.getEntries()
			.filter((e: { type: string; customType?: string }) => e.type === "custom" && e.customType === MODE_ENTRY)
			.pop() as { data?: ModeState } | undefined;

		mode = last?.data?.mode ?? "read";
		modesEnabled = last?.data?.enabled ?? true;
		if (modesEnabled) applyMode(ctx, mode, false);
		else {
			pi.setActiveTools(pi.getAllTools().map((t) => t.name));
			setStatus(ctx);
		}
	});
}
