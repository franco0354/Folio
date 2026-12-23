# Folio

A quiet, fast, keyboard-first daily task list built with React 19, TypeScript, and Vite.

## Scripts

- `npm run dev` (or `npm start`) — start the local development server
- `npm run build` — run TypeScript type-checking (`tsc --noEmit`) and build for production
- `npm test` — run unit and integration tests with Vitest

## Key shortcuts

- `N` — focus quick-add input (`Enter` adds, supports natural-language dates like `tomorrow`, `fri 3pm`, `in 3 days`, `jan 5`)
- `/` — focus search
- `↑` / `↓` — navigate tasks
- `Space` or `X` — complete or reopen selected task
- `E` — edit selected task inline
- `Del` / `Backspace` — delete selected task (with Undo toast)
- `Alt + ↑` / `Alt + ↓` — reorder selected task
- `Ctrl/⌘ + Z` — undo (`Ctrl/⌘ + Shift + Z` to redo)
- `1`–`4` — switch Today, Upcoming, All tasks, Done
- `?` — show keyboard shortcuts
