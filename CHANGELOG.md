# Changelog

Notable changes added in this fork of [domferr/tilingshell](https://github.com/domferr/tilingshell) on top of upstream `v18.1` (`49dd24d`).

## [18.1-portrait] - 2026-12-25

### Added

- **Automatic per-monitor orientation detection** (`src/utils/ui.ts`, `src/extension.ts`):
  - Classifies each monitor as `landscape` (`width >= height`) or `portrait` (`height > width`) using `Main.layoutManager.monitors`.
  - Re-validates selected layouts on `workareas-changed` even when the number of connected monitors stays unchanged, so rotating a monitor automatically switches it to a valid layout for its new orientation.
- **Dedicated `portrait-layouts-json` GSettings key** (`resources/schemas/org.gnome.shell.extensions.tilingshell.gschema.xml`, `src/settings/settings.ts`, `src/settings/settingsExport.ts`, `src/utils/globalState.ts`):
  - Stores portrait layouts separately from existing landscape `layouts-json` settings so upgrading preserves existing landscape layouts.
  - Seeds 4 built-in vertical presets on first run:
    - `Portrait 1`: 50/50 top/bottom split
    - `Portrait 2`: 33/67 top/bottom split
    - `Portrait 3`: 67/33 top/bottom split
    - `Portrait 4`: 33/34/33 3-row vertical stack
  - Excludes `portrait-layouts-json` from dconf settings export/reset alongside `layouts-json`.
  - Updated **Reset layouts** in Preferences (`src/prefs.ts`) to reset both landscape and portrait layouts and clear `selected-layouts` so each monitor picks its orientation's default.
- **Orientation-aware layouts and `9:16` / `16:9` thumbnails across UI surfaces**:
  - **Snap Assistant** (`src/components/snapassist/snapAssist.ts`, `src/components/tilingsystem/tilingManager.ts`): Displays landscape layouts at `120×68` on landscape monitors and portrait layouts at `68×120` on portrait monitors, rebuilding previews on rotation and resolving `wasSnapAssistingLayout` via the monitor's orientation-filtered list.
  - **Panel Indicator menu** (`src/indicator/defaultMenu.ts`): Renders each monitor row with only matching-orientation layouts (`64×36` landscape, `36×64` portrait) and listens to `portrait-layouts-json` updates.
  - **Layout Switcher** (`src/components/layoutSwitcher/layoutSwitcher.ts`): Cycles only through layouts matching the active monitor's orientation (`128×72` landscape, `72×128` portrait).
  - **Window Menu** (`src/components/window_menu/overriddenWindowMenu.ts`): Filters menu layouts by the window's monitor orientation and uses portrait-proportioned preview icons and tile buttons (`32×46` / `30×52` portrait vs. `46×32` / `52×30` landscape).
- **Custom layout maker support for portrait monitors** (`src/components/editor/editorDialog.ts`, `src/indicator/indicator.ts`, `src/components/editor/layoutEditor.ts`):
  - Splits `EditorDialog` into separate **Landscape Layouts (16:9)** (`128×72`) and **Portrait Layouts (9:16)** (`72×128`) sections with independent reorder/delete guards (`> 1` layout per section) and add buttons.
  - Opens `LayoutEditor` directly on a connected portrait monitor when creating or editing a portrait layout, or falls back to a centered `9:16` canvas on the primary monitor if no portrait display is connected.
  - Defaults newly created portrait layouts to a 30/70 top/bottom vertical split with a `portrait-<timestamp>` ID and persists edits to `portrait-layouts-json`.

### Fixed

- **Layout deletion fallback across monitors/workspaces** (`src/utils/globalState.ts`): `deleteLayout()` now resets every workspace/monitor entry referencing the deleted layout ID within that orientation (instead of checking only `Main.layoutManager.primaryIndex`).
- **Indicator redraw on monitor rotation under Wayland fractional scaling** (`src/indicator/defaultMenu.ts`): Guarded only scaling updates behind `enableScalingFactor` inside the `monitors-changed` handler so rotated monitor rows still redraw when fractional scaling is active on GNOME Shell 49+.
- **Editor section redraw overwrite** (`src/components/editor/editorDialog.ts`): Placed `...params` before section-specific properties in `_drawAllLayouts()` so reorder/delete redraws update Landscape and Portrait sections into their respective containers.
