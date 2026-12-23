# Folio

A quiet, fast, keyboard-first daily task list built with React 19, TypeScript, and Vite.

Folio runs entirely in the browser with local-first persistence, natural-language date parsing, inline list tagging, subtasks, undo/redo history, and JSON backup/restore—no account or backend required.

## Features

- **Focused Views & Custom Lists** — Switch between **Today** (with a dedicated Overdue section), **Upcoming** (grouped by date), **All tasks**, and **Done**. Organize tasks across built-in **Inbox** and custom color-coded lists.
- **Smart Quick-Add** — Add tasks rapidly with natural-language dates and inline `#list` tags (e.g., `Send invoice to Maya fri 3pm #client-work`). Supports relative dates (`today`, `tomorrow`, `tmr`, `next week`, `in 3 days`), weekdays (`fri`, `next monday`), calendar dates (`jan 5`, `12/28`, `2026-12-31`), and times (`3pm`, `9:30am`, `14:30`, `noon`, `midnight`, `eod`). Press `Alt + D` (or click `×` on the date chip) to keep a detected date phrase as plain text.
- **Inline Editing & Rich Details** — Rename tasks inline, expand rows to add notes, manage subtasks, adjust due dates/times, or move tasks between lists.
- **Drag-and-Drop & Keyboard Reordering** — Reorder tasks using the drag handle or with `Alt + ↑` / `Alt + ↓`.
- **Search & Due-Date Filtering** — Search across task titles, notes, subtasks, and list names (`/`), and filter by **All**, **Overdue**, **Due today**, **Scheduled**, or **No date**.
- **Undo / Redo** — Full 50-step history stack with keyboard shortcuts (`Ctrl/⌘ + Z`, `Ctrl/⌘ + Shift + Z`) and one-click Undo toasts.
- **Local Persistence & JSON Backup** — Automatically saves to `localStorage` (`folio:tasks:v1`) with recovery prompts for quota or storage issues, plus one-click JSON export and import in the sidebar.
- **Themes & Accessibility** — Cycle between **Auto** (system), **Light**, and **Dark** themes (`folio:theme:v1`), with screen-reader live announcements, skip links, responsive mobile navigation, and `prefers-reduced-motion` support.

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v18+ recommended)
- npm

### Installation & Development

```bash
git clone https://github.com/franco0354/todo-app2.git
cd todo-app2
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`). On first launch, Folio seeds a small sample workspace so you can explore views, subtasks, and overdue/upcoming grouping right away.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm start` | Alias for `npm run dev` |
| `npm run build` | Run TypeScript type-checking (`tsc --noEmit`) and create a production build in `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run unit and integration tests with Vitest |

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `N` | Focus quick-add input |
| `/` | Focus search input |
| `↑` / `↓` or `J` / `K` | Navigate tasks |
| `Space` or `X` | Complete or reopen selected task |
| `E` | Edit selected task inline |
| `Del` or `Backspace` | Delete selected task (with Undo toast) |
| `Alt + ↑` / `Alt + ↓` | Reorder selected task |
| `Alt + D` | Keep detected date phrase as plain text (while in quick-add) |
| `Ctrl/⌘ + Z` | Undo |
| `Ctrl/⌘ + Shift + Z` or `Ctrl/⌘ + Y` | Redo |
| `1`–`4` | Switch views (Today, Upcoming, All tasks, Done) |
| `Esc` | Close dialog/menu, cancel editing, clear search/filters, or deselect task |
| `?` | Toggle keyboard shortcuts dialog |

## Project Structure

```text
├── public/
│   └── favicon.svg
├── src/
│   ├── __tests__/          # Vitest + React Testing Library tests
│   │   ├── App.test.tsx
│   │   ├── dateParser.test.ts
│   │   └── taskReducer.test.ts
│   ├── components/         # UI components (QuickAdd, Sidebar, TaskList, TaskRow, etc.)
│   ├── lib/                # Natural-language date parser, date utils, storage, seed data
│   ├── state/              # Pure reducer, selectors, and useTaskStore hook
│   ├── styles/             # Design tokens, base styles, and app layout CSS
│   ├── types/              # Shared TypeScript interfaces and constants
│   ├── App.tsx
│   └── main.tsx
├── index.html
├── package.json
├── tsconfig.json
├── vercel.json
└── vite.config.ts
```

## Tech Stack

- **UI**: React 19, TypeScript 5.8, Lucide Icons
- **Build Tool**: Vite 6
- **Testing**: Vitest, React Testing Library, jsdom
- **Deployment**: Pre-configured for [Vercel](https://vercel.com/) via `vercel.json`

## Data Storage & Privacy

All tasks and lists are stored locally in your browser's `localStorage` under the key `folio:tasks:v1` (theme preference is stored under `folio:theme:v1`). Use the **Export** and **Import** buttons in the sidebar footer to back up or transfer your workspace as a `.json` file.
