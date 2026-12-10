# Todoodle

A keyboard-first desktop to-do list for macOS, Windows, and Linux. It opens in its own window and saves your tasks locally.

## Run

With Node.js 22.12 or later:

```sh
npm ci
npm start
```

Run `npm run dist` on the target operating system to build its installer in `dist/`: a DMG on macOS, an NSIS installer on Windows, or an AppImage on Linux. `npm run package` builds an unpacked desktop app instead.

### Build and run the Linux AppImage

On Linux, use Node.js 22.12 or later and run these commands from the repository root:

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
| `!` | Move to the top of the day’s list, or to the top of its group if it’s a subtask. Press `!` again to clear priority. |
| `>` | Copy to the day after the scheduled day, once per task per destination date. The original stays in place. A parent is copied with its subtasks; a copied subtask starts a new top-level task. |

| Shortcut | Action |
| --- | --- |
| **↑ / ↓** | Move through tasks and subtasks from anywhere in the main window. |
| **← / →** | Browse the previous or next day. In a draft with text, the arrows still move the caret. |
| **Enter** | Add a sibling below the selected task. Press Enter again to save the new row. |
| **T / Shift+Enter** | Start a new subtask directly under the selected task. |
| **S** | Switch between A–Z (default) and Z–A within each level of the list. Priority tasks stay at the top. |
| **Tab** | Indent a top-level task or draft under its preceding sibling, or move a subtask out one level. |
| **Space** | Complete or reopen a task. On a parent, this applies to its subtasks too. |
| **⌘L / Ctrl+L** | Toggle between In progress and Done. An unchecked task starts at In progress. |
| **E** | Edit the selected task’s title, notes, scheduled day, or deadline. |
| **Shift+Enter while editing** | Save the edit, including from the notes field. |
| **Delete** | Delete the selected task after confirming. |
| **⌘K / Ctrl+K** | Open the calendar. Move with the arrows or press **T** to highlight today, then press **Enter** to open that day. |
| **⌘F / Ctrl+F** | Search task and subtask titles across all days. Pick a match with **↑ / ↓**, then press **Enter** to jump to it. |
| **?** | Show shortcuts when you’re outside a text field. |

A parent task is automatically marked complete when all its subtasks are complete. Reopen any subtask to make its parent incomplete again.

In task notes, start a line with `- ` for a bullet or `1. ` for a numbered item. Press **Enter** to continue the list, and press **Enter** on an empty item to end it.

The calendar shows tasks on their **scheduled day**. Subtasks inherit their top-level task’s scheduled day. A **deadline** is an optional due date shown on the task itself.
