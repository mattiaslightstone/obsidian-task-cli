/**
 * Reads an Obsidian vault from the filesystem and parses all tasks.
 * Replaces Obsidian's Cache/MetadataCache/Vault with direct filesystem access.
 */
import * as fs from 'fs';
import * as path from 'path';
import matter from 'gray-matter';
import type {
    CachedMetadata,
    HeadingCache,
    ListItemCache,
    Loc,
    SectionCache,
    TagCache,
} from './obsidian-shim';

import { FileParser } from '../obsidian-tasks/src/Obsidian/FileParser';
import { Cache } from '../obsidian-tasks/src/Obsidian/Cache';
import type { Task } from '../obsidian-tasks/src/Task/Task';
import { logging } from '../obsidian-tasks/src/lib/logging';

const logger = logging.getLogger('tasks.VaultReader');

/** Directories to skip when walking the vault */
const SKIP_DIRS = new Set(['.obsidian', '.trash', '.git', 'node_modules', '.DS_Store']);

/**
 * Recursively collect all .md file paths under a directory.
 */
function collectMarkdownFiles(dir: string): string[] {
    const results: string[] = [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
        if (entry.name.startsWith('.') && entry.name !== '.') {
            // Skip hidden files/dirs (but still check SKIP_DIRS for non-dot ones)
            if (SKIP_DIRS.has(entry.name)) continue;
            // Skip other dotfiles
            continue;
        }
        if (SKIP_DIRS.has(entry.name)) continue;

        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            results.push(...collectMarkdownFiles(fullPath));
        } else if (entry.isFile() && entry.name.endsWith('.md')) {
            results.push(fullPath);
        }
    }

    return results;
}

/**
 * Create a Loc (location) object from line/col.
 */
function loc(line: number, col: number, offset: number): Loc {
    return { line, col, offset };
}

/**
 * Build CachedMetadata from raw markdown file content.
 * This replicates what Obsidian's MetadataCache produces.
 */
function buildCachedMetadata(content: string, frontmatterData: Record<string, any> | undefined): CachedMetadata {
    const lines = content.split('\n');
    const listItems: ListItemCache[] = [];
    const headings: HeadingCache[] = [];
    const sections: SectionCache[] = [];
    const tags: TagCache[] = [];

    // Track frontmatter boundaries
    let frontmatterEnd = 0;
    if (content.startsWith('---')) {
        const closingIdx = content.indexOf('\n---', 3);
        if (closingIdx !== -1) {
            // Find the line number of the closing ---
            const beforeClosing = content.substring(0, closingIdx);
            frontmatterEnd = beforeClosing.split('\n').length; // line after closing ---
        }
    }

    // Track parent list items via indentation stack
    // Stack entries: { lineNumber, indentLength }
    const indentStack: { lineNumber: number; indentLength: number }[] = [];

    let currentSectionStart = frontmatterEnd;
    let currentSectionType = 'paragraph';
    let offset = 0;

    // Calculate starting offset (skip frontmatter)
    for (let i = 0; i < frontmatterEnd; i++) {
        offset += lines[i].length + 1; // +1 for newline
    }

    for (let lineNum = frontmatterEnd; lineNum < lines.length; lineNum++) {
        const line = lines[lineNum];
        const lineOffset = offset;
        offset += line.length + 1;

        // Detect headings
        const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
        if (headingMatch) {
            // Close previous section
            if (lineNum > currentSectionStart) {
                sections.push({
                    type: currentSectionType,
                    position: {
                        start: loc(currentSectionStart, 0, 0),
                        end: loc(lineNum - 1, lines[lineNum - 1].length, 0),
                    },
                });
            }
            headings.push({
                heading: headingMatch[2],
                level: headingMatch[1].length,
                position: {
                    start: loc(lineNum, 0, lineOffset),
                    end: loc(lineNum, line.length, lineOffset + line.length),
                },
            });
            currentSectionStart = lineNum;
            currentSectionType = 'heading';
            continue;
        }

        // Detect list items (including task items)
        // Patterns: "- ", "* ", "+ ", "1. ", "2. " etc, possibly with indentation
        const listMatch = line.match(/^(\s*)([-*+]|\d+\.)\s(\[(.)\]\s)?(.*)/);
        if (listMatch) {
            if (currentSectionType !== 'list') {
                // Close previous section and start a list section
                if (lineNum > currentSectionStart) {
                    sections.push({
                        type: currentSectionType,
                        position: {
                            start: loc(currentSectionStart, 0, 0),
                            end: loc(lineNum - 1, lines[lineNum - 1].length, 0),
                        },
                    });
                }
                currentSectionStart = lineNum;
                currentSectionType = 'list';
            }

            const indent = listMatch[1];
            const indentLen = indent.length;
            const taskChar = listMatch[4]; // character inside [ ], or undefined

            // Determine parent: find the closest preceding item with less indentation
            while (indentStack.length > 0 && indentStack[indentStack.length - 1].indentLength >= indentLen) {
                indentStack.pop();
            }
            const parent = indentStack.length > 0 ? indentStack[indentStack.length - 1].lineNumber : -1;

            indentStack.push({ lineNumber: lineNum, indentLength: indentLen });

            const listItemCache: ListItemCache = {
                position: {
                    start: loc(lineNum, indentLen, lineOffset + indentLen),
                    end: loc(lineNum, line.length, lineOffset + line.length),
                },
                parent,
                task: taskChar, // undefined if not a task
            };
            listItems.push(listItemCache);

            // Extract inline tags from the line
            const tagRegex = /#[^\s#,;:!?'"()[\]{}]+/g;
            let tagMatch;
            while ((tagMatch = tagRegex.exec(line)) !== null) {
                tags.push({
                    tag: tagMatch[0],
                    position: {
                        start: loc(lineNum, tagMatch.index, lineOffset + tagMatch.index),
                        end: loc(lineNum, tagMatch.index + tagMatch[0].length, lineOffset + tagMatch.index + tagMatch[0].length),
                    },
                });
            }
        } else if (currentSectionType === 'list' && (line.trim() === '' || !line.match(/^\s/))) {
            // End of list section (blank line or non-indented non-list line)
            sections.push({
                type: currentSectionType,
                position: {
                    start: loc(currentSectionStart, 0, 0),
                    end: loc(lineNum - 1, lines[lineNum - 1].length, 0),
                },
            });
            currentSectionStart = lineNum;
            currentSectionType = 'paragraph';
            indentStack.length = 0;
        }
    }

    // Close final section
    if (lines.length > currentSectionStart) {
        sections.push({
            type: currentSectionType,
            position: {
                start: loc(currentSectionStart, 0, 0),
                end: loc(lines.length - 1, lines[lines.length - 1].length, 0),
            },
        });
    }

    const metadata: CachedMetadata = {
        sections,
        listItems: listItems.length > 0 ? listItems : undefined,
        headings: headings.length > 0 ? headings : undefined,
        tags: tags.length > 0 ? tags : undefined,
    };

    if (frontmatterData && Object.keys(frontmatterData).length > 0) {
        metadata.frontmatter = frontmatterData as any;
    }

    return metadata;
}

/**
 * Read all tasks from an Obsidian vault directory.
 *
 * @param vaultPath Absolute path to the vault root directory
 * @returns Array of all parsed Task objects
 */
export function readVault(vaultPath: string): Task[] {
    const resolvedPath = path.resolve(vaultPath);

    if (!fs.existsSync(resolvedPath)) {
        throw new Error(`Vault path does not exist: ${resolvedPath}`);
    }
    if (!fs.statSync(resolvedPath).isDirectory()) {
        throw new Error(`Vault path is not a directory: ${resolvedPath}`);
    }

    const mdFiles = collectMarkdownFiles(resolvedPath);
    const allTasks: Task[] = [];

    for (const filePath of mdFiles) {
        try {
            const rawContent = fs.readFileSync(filePath, 'utf-8');

            // Parse frontmatter
            let frontmatterData: Record<string, any> | undefined;
            let content: string;
            try {
                const parsed = matter(rawContent);
                frontmatterData = parsed.data && Object.keys(parsed.data).length > 0 ? parsed.data : undefined;
                content = rawContent; // Keep original content for line-accurate parsing
            } catch {
                content = rawContent;
            }

            // Build vault-relative path (without leading slash)
            const relativePath = path.relative(resolvedPath, filePath).replace(/\\/g, '/');

            const cachedMetadata = buildCachedMetadata(content, frontmatterData);

            if (!cachedMetadata.listItems || cachedMetadata.listItems.length === 0) {
                continue;
            }

            const errorReporter = (e: any, fPath: string, _listItem: any, line: string) => {
                console.error(`Error parsing task in ${fPath}: ${line}`, e);
            };

            const fileParser = new FileParser(
                relativePath,
                content,
                cachedMetadata.listItems,
                logger,
                cachedMetadata,
                errorReporter,
            );

            const tasks = fileParser.parseFileContent();
            allTasks.push(...tasks);
        } catch (e) {
            console.error(`Error reading file ${filePath}:`, e);
        }
    }

    return allTasks;
}
