/**
 * Output formatting for query results.
 */
import { QueryResult } from '../obsidian-tasks/src/Query/QueryResult';
import type { Task } from '../obsidian-tasks/src/Task/Task';

/**
 * Format query results as human-readable text.
 * Uses the built-in asMarkdown() method from QueryResult, plus a summary line.
 */
export function formatText(result: QueryResult): string {
    let output = result.asMarkdown();
    output += `\n${result.totalTasksCountDisplayText()}`;
    return output;
}

/**
 * Format query results as JSON.
 */
export function formatJson(result: QueryResult): string {
    const groups = result.taskGroups.groups.map((group) => ({
        headings: group.groupHeadings.map((h) => h.displayName),
        tasks: group.tasks.map((task) => serializeTask(task)),
    }));

    return JSON.stringify(
        {
            totalTasksCount: result.totalTasksCountBeforeLimit,
            shownTasksCount: result.taskGroups.totalTasksCount(),
            groups,
        },
        null,
        2,
    );
}

function serializeTask(task: Task) {
    return {
        description: task.description,
        status: {
            symbol: task.status.symbol,
            name: task.status.name,
            type: task.status.type,
        },
        priority: task.priority,
        tags: task.tags,
        createdDate: task.createdDate?.format('YYYY-MM-DD') ?? null,
        startDate: task.startDate?.format('YYYY-MM-DD') ?? null,
        scheduledDate: task.scheduledDate?.format('YYYY-MM-DD') ?? null,
        dueDate: task.dueDate?.format('YYYY-MM-DD') ?? null,
        doneDate: task.doneDate?.format('YYYY-MM-DD') ?? null,
        cancelledDate: task.cancelledDate?.format('YYYY-MM-DD') ?? null,
        recurrence: task.recurrence?.toText() ?? null,
        file: task.taskLocation.path,
        line: task.taskLocation.lineNumber,
        heading: task.taskLocation.precedingHeader,
        originalMarkdown: task.originalMarkdown,
    };
}
