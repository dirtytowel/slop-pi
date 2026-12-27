import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const MAX_FAILS = 2;

function fingerprint(name: string, input: unknown): string {
	try {
		return `${name}:${JSON.stringify(input)}`;
	} catch {
		return `${name}:${String(input)}`;
	}
}

export default function retryGuard(pi: ExtensionAPI): void {
	const failCounts = new Map<string, number>();

	pi.on("input", (event) => {
		if (event.source !== "extension") failCounts.clear();
	});

	pi.on("tool_call", (event) => {
		const fp = fingerprint(event.toolName, event.input);
		if ((failCounts.get(fp) ?? 0) < MAX_FAILS) return;
		return {
			block: true,
			terminate: true,
			reason: `Retry blocked: ${event.toolName} with these exact args already failed ${MAX_FAILS}x. Stop retrying. Change approach or tell the user to fix the tool layer (/reload or elevate).`,
		};
	});

	pi.on("tool_result", (event) => {
		const fp = fingerprint(event.toolName, event.input);
		if (event.isError) failCounts.set(fp, (failCounts.get(fp) ?? 0) + 1);
		else failCounts.delete(fp);
	});
}
