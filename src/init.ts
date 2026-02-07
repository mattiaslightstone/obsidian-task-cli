/**
 * Initialize all global state required by the obsidian-tasks query engine.
 * Must be called once before parsing tasks or running queries.
 */
import moment from 'moment';

export async function initialize() {
    // 1. Make moment available globally (obsidian-tasks accesses it as window.moment)
    const g = globalThis as any;
    g.moment = moment;
    if (!g.window) {
        g.window = {};
    }
    g.window.moment = moment;

    // Provide a localStorage stub for i18n (it reads Obsidian's language setting)
    if (!g.localStorage) {
        g.localStorage = {
            getItem: (_key: string) => 'en',
            setItem: () => {},
            removeItem: () => {},
        };
    }

    // 2. Initialize i18n (must happen before Settings, which uses i18n for display names)
    //    Suppress the console.log from i18n's getObsidianLanguage()
    const origLog = console.log;
    console.log = () => {};
    const { initializeI18n } = await import('../obsidian-tasks/src/i18n/i18n');
    await initializeI18n();
    console.log = origLog;

    // 3. Initialize settings with defaults
    const { updateSettings } = await import('../obsidian-tasks/src/Config/Settings');
    updateSettings({});

    // 4. Initialize GlobalFilter (empty = include all tasks)
    const { GlobalFilter } = await import('../obsidian-tasks/src/Config/GlobalFilter');
    GlobalFilter.getInstance().set('');

    // 5. Initialize GlobalQuery (empty = no additional query)
    const { GlobalQuery } = await import('../obsidian-tasks/src/Config/GlobalQuery');
    GlobalQuery.getInstance().set('');

    // 6. StatusRegistry auto-initializes with default statuses on getInstance()
    const { StatusRegistry } = await import('../obsidian-tasks/src/Statuses/StatusRegistry');
    StatusRegistry.getInstance();
}
