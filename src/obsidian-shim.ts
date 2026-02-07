/**
 * Shim module that replaces the 'obsidian' module for standalone CLI usage.
 * Provides type stubs and minimal runtime implementations for everything
 * the obsidian-tasks query engine imports from 'obsidian'.
 */

// ============================================================
// Position types (used by CachedMetadata structures)
// ============================================================

export interface Loc {
    line: number;
    col: number;
    offset: number;
}

export interface Pos {
    start: Loc;
    end: Loc;
}

// ============================================================
// Metadata cache types
// ============================================================

export interface ListItemCache {
    position: Pos;
    parent: number;
    task?: string;
}

export interface SectionCache {
    type: string;
    position: Pos;
}

export interface HeadingCache {
    heading: string;
    level: number;
    position: Pos;
}

export interface TagCache {
    tag: string;
    position: Pos;
}

export interface FrontMatterCache {
    [key: string]: any;
}

export interface LinkCache {
    link: string;
    original: string;
    displayText?: string;
    position: Pos;
}

export type Reference = LinkCache;

export interface CachedMetadata {
    links?: LinkCache[];
    embeds?: LinkCache[];
    tags?: TagCache[];
    headings?: HeadingCache[];
    sections?: SectionCache[];
    listItems?: ListItemCache[];
    frontmatter?: FrontMatterCache;
    frontmatterLinks?: LinkCache[];
    frontmatterPosition?: Pos;
}

// ============================================================
// Obsidian app types (stubs)
// ============================================================

export interface App {}

export interface Plugin {
    app: App;
    manifest: { name: string; version: string };
}

export interface Editor {
    getLine(line: number): string;
    getCursor(): EditorPosition;
}

export interface EditorPosition {
    line: number;
    ch: number;
}

export interface MarkdownView {}
export interface MarkdownFileInfo {}
export interface View {}
export interface TFile {
    path: string;
    basename: string;
    extension: string;
}
export interface TAbstractFile {
    path: string;
}
export interface EventRef {}
export interface Events {}
export interface Workspace {}
export interface MetadataCache {}
export interface Vault {}
export interface Component {}
export interface MarkdownPostProcessorContext {}
export class MarkdownRenderChild {
    containerEl: any;
    constructor(containerEl: any) {
        this.containerEl = containerEl;
    }
    load() {}
    unload() {}
}
export interface EditorSuggestContext {}
export interface EditorSuggestTriggerInfo {}
export class EditorSuggest {
    constructor(_app: any) {}
}
export interface MarkdownRenderer {}
export interface Keymap {}
export class Modal {
    app: any;
    containerEl: any;
    constructor(app: any) {
        this.app = app;
        this.containerEl = {};
    }
    open() {}
    close() {}
}
export class Setting {
    constructor(_el: any) {}
    setName(_n: string) { return this; }
    setDesc(_d: string) { return this; }
    addText(_cb: any) { return this; }
    addToggle(_cb: any) { return this; }
    addDropdown(_cb: any) { return this; }
    addButton(_cb: any) { return this; }
}
export class TextComponent {
    constructor(_el: any) {}
}
export class TextAreaComponent {
    constructor(_el: any) {}
}
export class PluginSettingTab {
    constructor(_app: any, _plugin: any) {}
}

// ============================================================
// Runtime functions
// ============================================================

/**
 * Stub for Obsidian's Notice class — just logs to stderr in CLI mode.
 */
export class Notice {
    constructor(message: string, _timeout?: number) {
        console.error(`[Notice] ${message}`);
    }
}

/**
 * Simple debounce implementation to replace Obsidian's.
 */
export function debounce<T extends (...args: any[]) => any>(
    fn: T,
    delay: number,
    _resetTimer?: boolean,
): T {
    let timer: ReturnType<typeof setTimeout> | null = null;
    return ((...args: any[]) => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    }) as any as T;
}

/**
 * Extract all tags from CachedMetadata.
 * Replicates Obsidian's getAllTags() behavior.
 */
export function getAllTags(cache: CachedMetadata): string[] {
    const tags: string[] = [];

    // Tags from frontmatter
    if (cache.frontmatter) {
        const fmTags = parseFrontMatterTags(cache.frontmatter);
        if (fmTags) {
            tags.push(...fmTags);
        }
    }

    // Tags from body (inline #tags)
    if (cache.tags) {
        for (const t of cache.tags) {
            if (!tags.includes(t.tag)) {
                tags.push(t.tag);
            }
        }
    }

    return tags;
}

/**
 * Parse tags from frontmatter, adding '#' prefix.
 * Replicates Obsidian's parseFrontMatterTags() behavior.
 */
export function parseFrontMatterTags(frontmatter: FrontMatterCache | undefined): string[] | null {
    if (!frontmatter) return null;

    const rawTags: any[] = [];

    // Obsidian recognizes both 'tags' and 'tag' keys (case-insensitive)
    for (const key of Object.keys(frontmatter)) {
        const lower = key.toLowerCase();
        if (lower === 'tags' || lower === 'tag') {
            const val = frontmatter[key];
            if (Array.isArray(val)) {
                rawTags.push(...val);
            } else if (typeof val === 'string') {
                // Could be comma-separated: "tag1, tag2"
                rawTags.push(...val.split(',').map((s: string) => s.trim()));
            }
        }
    }

    if (rawTags.length === 0) return null;

    return rawTags
        .filter((t): t is string => typeof t === 'string' && t.length > 0)
        .map((t) => (t.startsWith('#') ? t : `#${t}`));
}

/**
 * Stub for Obsidian's Platform.
 */
export const Platform = {
    isDesktop: true,
    isMobile: false,
    isDesktopApp: true,
    isMobileApp: false,
};

export function setIcon(_el: any, _icon: string) {}
export function setTooltip(_el: any, _tooltip: string) {}
export function getLinkpath(link: string): string {
    return link;
}

export const editorInfoField = {};

export function prepareSimpleSearch(_query: string): ((text: string) => any) | null {
    return null;
}

export interface FuzzyMatch<T> {
    item: T;
    match: { score: number };
}
