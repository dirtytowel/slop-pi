import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const UNDODIR = join(homedir(), ".vim/undodir");
const lua = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

export default function (pi: ExtensionAPI) {
	const before = new Map<string, { path: string; old: Buffer; undo: string; history: Buffer }>();

	const sockets = () => {
		const d = process.env.XDG_RUNTIME_DIR || `/run/user/${process.getuid?.()}`;
		let s: string[] = [];
		try { s = readdirSync(d).filter((e) => e.startsWith("nvim.")).map((e) => join(d, e)); } catch {}
		return [process.env.NVIM, process.env.PI_NVIM_SOCKET, ...s].filter((x): x is string => !!x && existsSync(x));
	};

	const loadedInNvim = async (path: string) => {
		for (const s of new Set(sockets())) {
			try {
				const r = await pi.exec("nvim", ["--server", s, "--remote-expr", `bufloaded('${path.replace(/'/g, "''")}')`], { timeout: 2000 });
				if (r.code === 0 && r.stdout.trim() === "1") return true;
			} catch {}
		}
		return false;
	};

	pi.on("tool_call", async (e, ctx) => {
		if (e.toolName !== "edit" && e.toolName !== "write") return;
		const p = String((e.input as { path?: string }).path ?? "");
		const path = resolve(ctx.cwd, p.startsWith("@") ? p.slice(1) : p);
		const undo = join(UNDODIR, path.replace(/\//g, "%"));
		if (existsSync(path) && existsSync(undo)) before.set(e.toolCallId, { path, old: readFileSync(path), undo, history: readFileSync(undo) });
	});

	pi.on("tool_result", async (e, ctx) => {
		const b = before.get(e.toolCallId);
		before.delete(e.toolCallId);
		if (!b || e.isError) return;
		let dir: string | undefined;
		try {
			const cur = readFileSync(b.path);
			if (cur.equals(b.old) || (await loadedInNvim(b.path))) return;
			dir = mkdtempSync(join(UNDODIR, ".pi-"));
			const scratch = join(dir, "buffer"), next = join(dir, "next"), history = join(dir, "history"), result = join(dir, "result");
			writeFileSync(scratch, b.old);
			writeFileSync(next, cur);
			writeFileSync(history, b.history);
			const r = await pi.exec("nvim", [
				"--clean", "--headless", "-n", "-i", "NONE",
				"--cmd", "set noundofile nomodeline undoreload=2147483647",
				"-c", `lua vim.cmd('rundo ' .. vim.fn.fnameescape(${lua(history)})); assert(vim.uv.fs_rename(${lua(next)}, ${lua(scratch)})); vim.cmd('edit!'); vim.cmd('wundo ' .. vim.fn.fnameescape(${lua(result)}))`,
				"-c", "qa!", scratch,
			], { timeout: 10000 });
			if (r.code !== 0 || !existsSync(result)) throw new Error(r.stderr || `nvim exited ${r.code} without undo history`);
			if (readFileSync(b.path).equals(cur) && readFileSync(b.undo).equals(b.history)) renameSync(result, b.undo);
		} catch (err) {
			if (ctx.hasUI) ctx.ui.notify(`nvim-undo: ${err instanceof Error ? err.message : err}`, "error");
		} finally {
			if (dir) rmSync(dir, { recursive: true, force: true });
		}
	});
}
