/**
 * Convert supported absolute import roots to paths relative to /workspace.
 */
export function normalizeExtraPaths(extraPaths: readonly string[]): string[] {
    const normalized: string[] = [];
    for (const value of extraPaths) {
        if (typeof value !== "string") { continue; }
        const segments = value.split("/");
        while (segments.length > 1 && segments[segments.length - 1] === "") {
            segments.pop();
        }
        if (segments[0] !== "" || !["workspace", "extra"].includes(segments[1])) {
            continue;
        }
        if (segments.slice(1).some(segment =>
            !segment || segment === "." || segment === ".." || /[\\\0]/.test(segment)
        )) {
            throw new TypeError(`Invalid extra import path: ${value}`);
        }
        if (segments[1] === "workspace") {
            normalized.push(segments.slice(2).join("/") || ".");
        } else if (segments.length > 2) {
            normalized.push(`../extra/${segments.slice(2).join("/")}`);
        }
    }
    return Array.from(new Set(normalized));
}
