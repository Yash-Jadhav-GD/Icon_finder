import { ShapeData } from "../components/types";

/**
 * Validate and sanitize an icon filename so it is strictly a safe relative path
 * without traversal (`..`), leading slashes, backslashes, or URI schemes.
 */
export function sanitizeIconPath(file: unknown): string | null {
    if (typeof file !== "string") return null;
    const trimmed = file.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith("/") || trimmed.startsWith("\\")) return null;
    if (trimmed.includes("..") || trimmed.includes("\\")) return null;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return null;
    return trimmed;
}

/**
 * Runtime type guard for incoming WebView2 `selectionData` shape payloads.
 */
export function isValidShapeData(item: unknown): item is ShapeData {
    if (!item || typeof item !== "object") return false;
    const s = item as Record<string, unknown>;
    return typeof s.shapeId === "number" && Number.isFinite(s.shapeId) && typeof s.text === "string";
}

/**
 * Shared source filter predicate (`all`/`both`, `gep`, `external`).
 */
export function passesSourceFilter(icon: { source?: string }, sourceFilter: string): boolean {
    if (sourceFilter === "gep") return !icon.source || icon.source !== "external";
    if (sourceFilter === "external") return icon.source === "external";
    return true;
}
