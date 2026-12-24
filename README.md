# Todoodle

A keyboard-first desktop to-do list for macOS, Windows, and Linux. It opens in its own window and saves your tasks locally.

## Run

With Node.js 22.12 or later:

```sh
npm ci
npm start
```

## Build

On macOS, Windows, and Linux, install [Node.js 22.12 or later](https://nodejs.org/en/download) with npm. Run the commands below from the repository root on the target operating system. `npm ci` installs Electron and Electron Builder locally, and the build downloads any target-specific packaging tools it needs. You'll need internet access for those downloads.

Build output goes into `dist/`. To build an unpacked app you can launch directly, run `npm run package` after `npm ci`.

### Build the macOS DMG

The DMG build uses `hdiutil`, which comes with macOS.

```sh
npm ci
npm run dist -- --mac
```

### Build the Windows installer

Electron Builder downloads NSIS automatically; no separate NSIS installation is needed.

```powershell
npm ci
npm run dist -- --win
```

### Build and run the Linux AppImage

Electron Builder downloads the AppImage packaging tools automatically. FUSE is only needed to launch the AppImage normally; see the workaround below.

```sh
npm ci
npm run dist -- --linux
```

The build produces `dist/Todoodle-<version>.AppImage`. Use the version from `package.json` in the commands below (currently `0.1.8`):

```sh
chmod +x dist/Todoodle-0.1.8.AppImage
./dist/Todoodle-0.1.8.AppImage
```

If the AppImage reports a FUSE error, run it with `APPIMAGE_EXTRACT_AND_RUN=1 ./dist/Todoodle-0.1.8.AppImage`.

The AppImage and `npm start` use the same task file when launched as the same user with the same configuration directory: `~/.config/Todoodle/tasks.json` by default, or `$XDG_CONFIG_HOME/Todoodle/tasks.json` when `XDG_CONFIG_HOME` is set.

## Use

Open **Keyboard shortcuts** (`?`) and use **Appearance** to choose System, Light, or Dark. Todoodle follows your system by default and remembers your choice.

Press **Enter** to open a new row and again to save it. A new task starts as an empty checkbox unless you use a prefix. Type the marker followed by a space before a task title, or press it with an existing task focused:

| Marker | Action |
| --- | --- |
| `-` | Mark in progress. |
| `x` | Toggle complete / unchecked. |
| `!` | Move to the top among siblings with the same completion state. Press `!` again to clear priority. |
| `>` | Copy to the day after the scheduled day, once per task per destination date. The original stays in place. A parent is copied with its subtasks; a copied subtask starts a new top-level task. |

| Shortcut | Action |
| --- | --- |
| **↑ / ↓** or **K / J** | Move up or down through tasks and subtasks. |
| **← / →** or **H / L** | Browse the previous or next day. In a draft with text, the arrows still move the caret. |
| **Enter** | Add a sibling below the selected task. Press Enter again to save the new row. |
| **T / Shift+Enter** | Start a new subtask directly under the selected task. |
| **S** | Cycle A–Z (default), Z–A, and Manual, or click the **Sort** button. |
| **Shift+↑ / Shift+↓** or **Shift+K / Shift+J** | In Manual sort, move a task among completed or open siblings. Its subtasks move with it. |
| **Tab** | Indent a top-level task or draft under its preceding sibling, or move a subtask out one level. |
| **Space** | Complete or reopen a task. On a parent, this applies to its subtasks too. |
| **⌘L / Ctrl+L** | Toggle between In progress and Done. An unchecked task starts at In progress. |
| **E** | Edit the selected task’s title, notes, scheduled day, or deadline. |
| **Shift+Enter while editing** | Save the edit, including from the notes field. |
| **Delete** | Delete the selected task after confirming. |
| **⌘K / Ctrl+K** | Open the calendar. Move with the arrows or **H / J / K / L**, or press **T** to highlight today. Press **Enter** to open that day. |
| **⌘F / Ctrl+F** | Search task and subtask titles across all days. Pick a match with **↑ / ↓**, then press **Enter** to jump to it. |
| **⌘O / Ctrl+O** | Show open tasks and subtasks across all days, including those in progress. Move with **↑ / ↓** or **K / J**, then press **Enter** to jump to the selected task. |
| **?** | Show shortcuts when you’re outside a text field. |

Vim navigation keys act as ordinary letters in text fields.

Completed tasks appear first among their siblings. Both completed and open tasks follow the selected sort mode. Alphabetical sorting puts priority tasks first within each group. Todoodle remembers the sort mode and each day’s manual order.

A parent task is automatically marked complete when all its subtasks are complete. Reopen any subtask to make its parent incomplete again.

In task notes, start a line with `- ` for a bullet or `1. ` for a numbered item. Press **Enter** to continue the list, and press **Enter** on an empty item to end it.

On Windows and Linux, open **Task details → Spell check languages** beside Notes, select one or more languages, and choose **Apply**. The selection applies to all tasks and notes and is remembered across restarts. New dictionaries may require an internet connection. On macOS, spelling languages are managed in System Settings.

The calendar shows tasks on their **scheduled day**. Subtasks inherit their top-level task’s scheduled day. A **deadline** is an optional due date shown on the task itself.
