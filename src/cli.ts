#!/usr/bin/env node
/**
 * tasks-cli: Query Obsidian Tasks from the command line.
 *
 * Usage:
 *   tasks-cli <vault-path> <query>
 *   tasks-cli <vault-path> --query-file <path>
 *   tasks-cli <vault-path> --json <query>
 *   echo "not done" | tasks-cli <vault-path>
 */

import * as fs from 'fs';
import { initialize } from './init';
import { readVault } from './vault-reader';
import { formatText, formatJson } from './formatter';

interface CliArgs {
    vaultPath: string;
    query: string;
    json: boolean;
}

function parseArgs(argv: string[]): CliArgs {
    const args = argv.slice(2); // skip node and script path

    if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
        printUsage();
        process.exit(0);
    }

    const vaultPath = args[0];
    let query = '';
    let json = false;
    let queryFile: string | null = null;

    let i = 1;
    while (i < args.length) {
        if (args[i] === '--json') {
            json = true;
            i++;
        } else if (args[i] === '--query-file' && i + 1 < args.length) {
            queryFile = args[i + 1];
            i += 2;
        } else {
            // Remaining args are the query
            query = args.slice(i).join(' ');
            break;
        }
    }

    if (queryFile) {
        if (!fs.existsSync(queryFile)) {
            console.error(`Query file not found: ${queryFile}`);
            process.exit(1);
        }
        query = fs.readFileSync(queryFile, 'utf-8').trim();
    }

    return { vaultPath, query, json };
}

function printUsage() {
    console.log(`tasks-cli: Query Obsidian Tasks from the command line.

Usage:
  tasks-cli <vault-path> <query>
  tasks-cli <vault-path> --query-file <file>
  tasks-cli <vault-path> --json <query>
  echo "<query>" | tasks-cli <vault-path>

Arguments:
  vault-path    Path to the Obsidian vault directory
  query         Tasks query (same syntax as obsidian-tasks code blocks)

Options:
  --json        Output results as JSON
  --query-file  Read the query from a file
  -h, --help    Show this help message

Examples:
  tasks-cli ~/my-vault "not done"
  tasks-cli ~/my-vault "due before tomorrow" "sort by priority"
  tasks-cli ~/my-vault --json "status.type is TODO"
  tasks-cli ~/my-vault "group by folder" "sort by due"
  echo -e "not done\\ndue before tomorrow" | tasks-cli ~/my-vault`);
}

async function readStdin(): Promise<string> {
    return new Promise((resolve) => {
        if (process.stdin.isTTY) {
            resolve('');
            return;
        }
        let data = '';
        process.stdin.setEncoding('utf-8');
        process.stdin.on('data', (chunk) => (data += chunk));
        process.stdin.on('end', () => resolve(data.trim()));
    });
}

async function main() {
    const cliArgs = parseArgs(process.argv);

    // If no query from args, try stdin
    if (!cliArgs.query) {
        cliArgs.query = await readStdin();
    }

    if (!cliArgs.query) {
        console.error('Error: No query provided. Use --help for usage information.');
        process.exit(1);
    }

    // Initialize the obsidian-tasks engine
    await initialize();

    // Read the vault
    const tasks = readVault(cliArgs.vaultPath);

    // Parse and execute the query
    const { Query } = await import('../obsidian-tasks/src/Query/Query');
    const query = new Query(cliArgs.query);

    if (query.error) {
        console.error(`Query error: ${query.error}`);
        process.exit(1);
    }

    const result = query.applyQueryToTasks(tasks);

    if (result.searchErrorMessage) {
        console.error(`Search error: ${result.searchErrorMessage}`);
        process.exit(1);
    }

    // Output results
    if (cliArgs.json) {
        console.log(formatJson(result));
    } else {
        console.log(formatText(result));
    }
}

main().catch((err) => {
    console.error('Fatal error:', err);
    process.exit(1);
});
