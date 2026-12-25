import { St, Clutter, Shell, Gio } from '../gi/ext';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import Settings from '../settings/settings';
import Layout from '../components/layout/Layout';
import Tile from '../components/layout/Tile';
import LayoutEditor from '../components/editor/layoutEditor';
import DefaultMenu from './defaultMenu';
import GlobalState from '../utils/globalState';
import EditingMenu from './editingMenu';
import EditorDialog from '../components/editor/editorDialog';
import CurrentMenu from './currentMenu';
import { registerGObjectClass } from '../utils/gjs';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import { Monitor } from 'resource:///org/gnome/shell/ui/layout.js';
import { getMonitors, MonitorOrientation } from '../utils/ui';

enum IndicatorState {
    DEFAULT = 1,
    CREATE_NEW,
    EDITING_LAYOUT,
}

export default class Indicator extends PanelMenu.Button {
    static { registerGObjectClass(this, {
        Signals: {
            'open-preferences': {
                param_types: [],
            },
        },
        GTypeName: 'Indicator',
    }) }

    private _layoutEditor: LayoutEditor | null;
    private _editorDialog: EditorDialog | null;
    private _currentMenu: CurrentMenu | null;
    private _state: IndicatorState;
    private _editingOrientation: MonitorOrientation;
    private _enableScaling: boolean;
    private _path: string;
    private _keyPressEvent: number | null;

    constructor(path: string, uuid: string) {
        super(0.5, 'Tiling Shell Indicator', false);
        Main.panel.addToStatusArea(uuid, this, 1, 'right');

        // Bind the "show-indicator" setting to the "visible" property
        Settings.bind(
            Settings.KEY_SHOW_INDICATOR,
            this,
            'visible',
            Gio.SettingsBindFlags.GET,
        );

        const icon = new St.Icon({
            gicon: Gio.icon_new_for_string(
                `${path}/icons/indicator-symbolic.svg`,
            ),
            styleClass: 'system-status-icon indicator-icon',
        });

        this.add_child(icon);
        this._layoutEditor = null;
        this._editorDialog = null;
        this._currentMenu = null;
        this._state = IndicatorState.DEFAULT;
        this._editingOrientation = 'landscape';
        this._keyPressEvent = null;
        this._enableScaling = false;
        this._path = path;

        this.connect('destroy', this._onDestroy.bind(this));
    }

    public get path(): string {
        return this._path;
    }

    public set enableScaling(value: boolean) {
        if (this._enableScaling === value) return;
        this._enableScaling = value;

        if (this._currentMenu && this._state === IndicatorState.DEFAULT) {
            this._currentMenu.destroy();
            this._currentMenu = new DefaultMenu(this, this._enableScaling, this._openPreferences.bind(this));
        }
    }

    public enable() {
        (this.menu as PopupMenu.PopupMenu).removeAll();
        this._currentMenu = new DefaultMenu(this, this._enableScaling, this._openPreferences.bind(this));
    }

    public selectLayoutOnClick(monitorIndex: number, layoutToSelectId: string) {
        GlobalState.get().setSelectedLayoutOfMonitor(
            layoutToSelectId,
            monitorIndex,
        );
        this.menu.toggle();
    }

    private _getTargetMonitorForOrientation(
        orientation: MonitorOrientation,
    ): Monitor {
        const monitors = getMonitors();
        const primary = monitors[Main.layoutManager.primaryIndex];
        if (orientation === 'portrait') {
            return monitors.find((m) => m.height > m.width) ?? primary;
        }
        if (primary && primary.width >= primary.height) return primary;
        return monitors.find((m) => m.width >= m.height) ?? primary;
    }

    public newLayoutOnClick(
        showLegendOnly: boolean,
        orientation: MonitorOrientation = 'landscape',
    ) {
        this.menu.close(true);
        this._editingOrientation = orientation;

        const now = Shell.Global.get().get_current_time();
        const newLayout =
            orientation === 'portrait'
                ? new Layout(
                      [
                          new Tile({
                              x: 0,
                              y: 0,
                              width: 1,
                              height: 0.3,
                              groups: [1],
                          }),
                          new Tile({
                              x: 0,
                              y: 0.3,
                              width: 1,
                              height: 0.7,
                              groups: [1],
                          }),
                      ],
                      `portrait-${now}`,
                  )
                : new Layout(
                      [
                          new Tile({
                              x: 0,
                              y: 0,
                              width: 0.3,
                              height: 1,
                              groups: [1],
                          }),
                          new Tile({
                              x: 0.3,
                              y: 0,
                              width: 0.7,
                              height: 1,
                              groups: [1],
                          }),
                      ],
                      `${now}`,
                  );

        if (this._layoutEditor) {
            this._layoutEditor.destroy();
            this._layoutEditor = null;
        }
        this._layoutEditor = new LayoutEditor(
            newLayout,
            this._getTargetMonitorForOrientation(orientation),
            this._enableScaling,
            orientation,
        );
        this._setState(IndicatorState.CREATE_NEW);
        if (showLegendOnly) this.openMenu(true);
    }

    public openMenu(showLegend: boolean) {
        if (this._editorDialog) return;

        this._editorDialog = new EditorDialog({
            enableScaling: this._enableScaling,
            onNewLayout: (orientation: MonitorOrientation) => {
                this.newLayoutOnClick(false, orientation);
            },
            onDeleteLayout: (
                ind: number,
                lay: Layout,
                orientation: MonitorOrientation,
            ) => {
                GlobalState.get().deleteLayout(lay, orientation);

                if (
                    this._layoutEditor &&
                    this._layoutEditor.layout.id === lay.id
                )
                    this.cancelLayoutOnClick();
            },
            onSelectLayout: (
                ind: number,
                lay: Layout,
                orientation: MonitorOrientation,
            ) => {
                this._editingOrientation = orientation;
                const layCopy = new Layout(
                    lay.tiles.map(
                        (t) =>
                            new Tile({
                                x: t.x,
                                y: t.y,
                                width: t.width,
                                height: t.height,
                                groups: [...t.groups],
                            }),
                    ),
                    lay.id,
                );

                if (this._layoutEditor) {
                    this._layoutEditor.destroy();
                    this._layoutEditor = null;
                }
                this._layoutEditor = new LayoutEditor(
                    layCopy,
                    this._getTargetMonitorForOrientation(orientation),
                    this._enableScaling,
                    orientation,
                );

                this._setState(IndicatorState.EDITING_LAYOUT);
            },
            onClose: () => {
                this._editorDialog?.destroy();
                this._editorDialog = null;
            },
            onReorderLayout: (
                fromIndex: number,
                toIndex: number,
                orientation: MonitorOrientation,
            ) => {
                GlobalState.get().swapLayouts(fromIndex, toIndex, orientation);
            },
            path: this._path,
            legend: showLegend,
        });
        this._editorDialog.open();
    }

    public openLayoutEditor() {
        this.openMenu(false);
    }

    public saveLayoutOnClick() {
        if (
            this._layoutEditor === null ||
            this._state === IndicatorState.DEFAULT
        )
            return;
        const newLayout = this._layoutEditor.layout;

        if (this._state === IndicatorState.CREATE_NEW)
            GlobalState.get().addLayout(newLayout, this._editingOrientation);
        else GlobalState.get().editLayout(newLayout, this._editingOrientation);

        this.menu.toggle();

        this._layoutEditor.destroy();
        this._layoutEditor = null;

        this._setState(IndicatorState.DEFAULT);
    }

    public cancelLayoutOnClick() {
        if (
            this._layoutEditor === null ||
            this._state === IndicatorState.DEFAULT
        )
            return;

        this.menu.toggle();

        this._layoutEditor.destroy();
        this._layoutEditor = null;

        this._setState(IndicatorState.DEFAULT);
    }

    private _openPreferences() {
        this.emit('open-preferences');
    };

    private _setState(newState: IndicatorState) {
        if (this._state === newState) return;
        this._state = newState;
        this._currentMenu?.destroy();
        switch (newState) {
            case IndicatorState.DEFAULT:
                this._currentMenu = new DefaultMenu(this, this._enableScaling, this._openPreferences.bind(this));
                if (!Settings.SHOW_INDICATOR) this.hide();
                if (this._keyPressEvent) {
                    global.stage.disconnect(this._keyPressEvent);
                    this._keyPressEvent = null;
                }
                break;
            case IndicatorState.CREATE_NEW:
            case IndicatorState.EDITING_LAYOUT:
                if (this._keyPressEvent)
                    global.stage.disconnect(this._keyPressEvent);
                this._keyPressEvent = global.stage.connect_after(
                    'key-press-event',
                    (_, event) => {
                        const symbol = event.get_key_symbol();
                        if (symbol === Clutter.KEY_Escape)
                            this.cancelLayoutOnClick();

                        return Clutter.EVENT_PROPAGATE;
                    },
                );
                this._currentMenu = new EditingMenu(this);
                this.show();
                break;
        }
    }

    private _onDestroy() {
        this._editorDialog?.destroy();
        this._editorDialog = null;
        this._layoutEditor?.destroy();
        this._layoutEditor = null;
        this._currentMenu?.destroy();
        this._currentMenu = null;
        (this.menu as PopupMenu.PopupMenu).removeAll();
    }
}
