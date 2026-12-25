import Settings from '../../settings/settings';
import { registerGObjectClass } from '../../utils/gjs';
import { St, Clutter, Gio } from '../../gi/ext';
import LayoutButton from '../../indicator/layoutButton';
import GlobalState from '../../utils/globalState';
import Layout from '../../components/layout/Layout';

import Tile from '../../components/layout/Tile';
import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {
    enableScalingFactorSupport,
    getMonitorScalingFactor,
    MonitorOrientation,
} from '../../utils/ui';
import { _ } from '../../translations';
import { widgetOrientation } from '../../utils/gnomesupport';

export default class EditorDialog extends ModalDialog.ModalDialog {
    static { registerGObjectClass(this) }

    private readonly _layoutHeight: number = 72;
    private readonly _layoutWidth: number = 128; // 16:9 ratio. -> (16*layoutHeight) / 9 and then rounded to int
    private readonly _portraitLayoutHeight: number = 128;
    private readonly _portraitLayoutWidth: number = 72; // 9:16 ratio
    private readonly _gapsSize: number = 3;

    private _landscapeLayoutsBox: St.BoxLayout;
    private _portraitLayoutsBox: St.BoxLayout;

    constructor(params: {
        enableScaling: boolean;
        onDeleteLayout: (
            _ind: number,
            _lay: Layout,
            _orientation: MonitorOrientation,
        ) => void;
        onSelectLayout: (
            _ind: number,
            _lay: Layout,
            _orientation: MonitorOrientation,
        ) => void;
        onNewLayout: (_orientation: MonitorOrientation) => void;
        legend: boolean;
        onClose: () => void;
        path: string;
        onReorderLayout: (
            _fromIndex: number,
            _toIndex: number,
            _orientation: MonitorOrientation,
        ) => void;
    }) {
        super({
            destroyOnClose: true,
            styleClass: 'editor-dialog',
        });

        if (params.enableScaling) {
            const monitor = Main.layoutManager.findMonitorForActor(this);
            const scalingFactor = getMonitorScalingFactor(
                monitor?.index ?? Main.layoutManager.primaryIndex,
            );
            enableScalingFactorSupport(this, scalingFactor);
        }

        this.contentLayout.add_child(
            new St.Label({
                text: _('Select the layout to edit'),
                xAlign: Clutter.ActorAlign.CENTER,
                xExpand: true,
                styleClass: 'editor-dialog-title',
            }),
        );

        const sectionsBox = new St.BoxLayout({
            ...widgetOrientation(true),
            xAlign: Clutter.ActorAlign.CENTER,
            style: 'spacing: 16px;',
        });
        this.contentLayout.add_child(sectionsBox);

        sectionsBox.add_child(
            new St.Label({
                text: _('Landscape Layouts (16:9)'),
                xAlign: Clutter.ActorAlign.CENTER,
                xExpand: true,
                styleClass: 'monitor-layouts-title',
            }),
        );
        this._landscapeLayoutsBox = new St.BoxLayout({
            styleClass: 'layouts-box-layout',
            xAlign: Clutter.ActorAlign.CENTER,
        });
        sectionsBox.add_child(this._landscapeLayoutsBox);

        sectionsBox.add_child(
            new St.Label({
                text: _('Portrait Layouts (9:16)'),
                xAlign: Clutter.ActorAlign.CENTER,
                xExpand: true,
                styleClass: 'monitor-layouts-title',
            }),
        );
        this._portraitLayoutsBox = new St.BoxLayout({
            styleClass: 'layouts-box-layout',
            xAlign: Clutter.ActorAlign.CENTER,
        });
        sectionsBox.add_child(this._portraitLayoutsBox);

        if (!params.legend) {
            this._drawAllLayouts(params);
        }

        this.addButton({
            label: _('Close'),
            default: true,
            key: Clutter.KEY_Escape,
            action: () => params.onClose(),
        });

        if (params.legend) {
            this._makeLegendDialog({
                onClose: params.onClose,
                path: params.path,
            });
        }
    }

    private _makeLegendDialog(params: { onClose: () => void; path: string }) {
        const suggestion1 = new St.BoxLayout();
        // LEFT-CLICK to split a tile
        suggestion1.add_child(
            new St.Label({
                text: 'LEFT CLICK',
                xAlign: Clutter.ActorAlign.CENTER,
                yAlign: Clutter.ActorAlign.CENTER,
                styleClass: 'button kbd',
                xExpand: false,
                pseudoClass: 'active',
            }),
        );
        suggestion1.add_child(
            new St.Label({
                text: ` ${_('to split a tile')}.`,
                xAlign: Clutter.ActorAlign.CENTER,
                yAlign: Clutter.ActorAlign.CENTER,
                styleClass: '',
                xExpand: false,
            }),
        );

        const suggestion2 = new St.BoxLayout();
        // LEFT-CLICK + CTRL to split a tile vertically
        suggestion2.add_child(
            new St.Label({
                text: 'LEFT CLICK',
                xAlign: Clutter.ActorAlign.CENTER,
                yAlign: Clutter.ActorAlign.CENTER,
                styleClass: 'button kbd',
                xExpand: false,
                pseudoClass: 'active',
            }),
        );
        suggestion2.add_child(
            new St.Label({
                text: ' + ',
                xAlign: Clutter.ActorAlign.CENTER,
                yAlign: Clutter.ActorAlign.CENTER,
                styleClass: '',
                xExpand: false,
            }),
        );
        suggestion2.add_child(
            new St.Label({
                text: 'CTRL',
                xAlign: Clutter.ActorAlign.CENTER,
                yAlign: Clutter.ActorAlign.CENTER,
                styleClass: 'button kbd',
                xExpand: false,
                pseudoClass: 'active',
            }),
        );
        suggestion2.add_child(
            new St.Label({
                text: ` ${_('to split a tile vertically')}.`,
                xAlign: Clutter.ActorAlign.CENTER,
                yAlign: Clutter.ActorAlign.CENTER,
                styleClass: '',
                xExpand: false,
            }),
        );

        const suggestion3 = new St.BoxLayout();
        // RIGHT-CLICK to delete a tile
        suggestion3.add_child(
            new St.Label({
                text: 'RIGHT CLICK',
                xAlign: Clutter.ActorAlign.CENTER,
                yAlign: Clutter.ActorAlign.CENTER,
                styleClass: 'button kbd',
                xExpand: false,
                pseudoClass: 'active',
            }),
        );
        suggestion3.add_child(
            new St.Label({
                text: ` ${_('to delete a tile')}.`,
                xAlign: Clutter.ActorAlign.CENTER,
                yAlign: Clutter.ActorAlign.CENTER,
                styleClass: '',
                xExpand: false,
            }),
        );

        const suggestion4 = new St.BoxLayout({
            xExpand: true,
            margin_top: 16,
        });
        // use indicator to save or cancel
        suggestion4.add_child(
            new St.Icon({
                iconSize: 16,
                yAlign: Clutter.ActorAlign.CENTER,
                gicon: Gio.icon_new_for_string(
                    `${params.path}/icons/indicator-symbolic.svg`,
                ),
                styleClass: 'button kbd',
                pseudoClass: 'active',
            }),
        );
        suggestion4.add_child(
            new St.Label({
                text: ` ${_('use the indicator button to save or cancel')}.`,
                xAlign: Clutter.ActorAlign.CENTER,
                yAlign: Clutter.ActorAlign.CENTER,
                styleClass: '',
                xExpand: false,
            }),
        );

        const legend = new St.BoxLayout({
            styleClass: 'legend',
            ...widgetOrientation(true),
        });
        legend.add_child(suggestion1);
        legend.add_child(suggestion2);
        legend.add_child(suggestion3);
        legend.add_child(suggestion4);

        this.contentLayout.destroy_all_children();
        this.contentLayout.add_child(
            new St.Label({
                text: _('How to use the editor'),
                xAlign: Clutter.ActorAlign.CENTER,
                xExpand: true,
                styleClass: 'editor-dialog-title',
            }),
        );
        this.contentLayout.add_child(legend);

        this.clearButtons();
        this.addButton({
            label: _('Start editing'),
            default: true,
            key: Clutter.KEY_Escape,
            action: params.onClose,
        });
    }

    private _drawAllLayouts(params: {
        onDeleteLayout: (
            _ind: number,
            _lay: Layout,
            _orientation: MonitorOrientation,
        ) => void;
        onSelectLayout: (
            _ind: number,
            _lay: Layout,
            _orientation: MonitorOrientation,
        ) => void;
        onNewLayout: (_orientation: MonitorOrientation) => void;
        onClose: () => void;
        onReorderLayout: (
            _fromIndex: number,
            _toIndex: number,
            _orientation: MonitorOrientation,
        ) => void;
        path: string;
    }) {
        this._drawLayoutsSection({
            ...params,
            container: this._landscapeLayoutsBox,
            layouts: GlobalState.get().getLayoutsForOrientation('landscape'),
            orientation: 'landscape',
            layoutWidth: this._layoutWidth,
            layoutHeight: this._layoutHeight,
        });
        this._drawLayoutsSection({
            ...params,
            container: this._portraitLayoutsBox,
            layouts: GlobalState.get().getLayoutsForOrientation('portrait'),
            orientation: 'portrait',
            layoutWidth: this._portraitLayoutWidth,
            layoutHeight: this._portraitLayoutHeight,
        });
    }

    private _drawLayoutsSection(params: {
        container: St.BoxLayout;
        layouts: Layout[];
        orientation: MonitorOrientation;
        layoutWidth: number;
        layoutHeight: number;
        onDeleteLayout: (
            _ind: number,
            _lay: Layout,
            _orientation: MonitorOrientation,
        ) => void;
        onSelectLayout: (
            _ind: number,
            _lay: Layout,
            _orientation: MonitorOrientation,
        ) => void;
        onNewLayout: (_orientation: MonitorOrientation) => void;
        onClose: () => void;
        onReorderLayout: (
            _fromIndex: number,
            _toIndex: number,
            _orientation: MonitorOrientation,
        ) => void;
        path: string;
    }) {
        const gaps = Settings.get_inner_gaps(1).top > 0 ? this._gapsSize : 0;
        params.container.destroy_all_children();

        params.layouts.forEach((lay, btnInd) => {
            const layoutBox = new St.BoxLayout({
                xAlign: Clutter.ActorAlign.CENTER,
                styleClass: 'layout-button-container',
                ...widgetOrientation(true),
            });
            params.container.add_child(layoutBox);
            const btn = new LayoutButton(
                layoutBox,
                lay,
                gaps,
                params.layoutHeight,
                params.layoutWidth,
            );
            const moveAndDeleteButtonsBox = new St.BoxLayout({
                xAlign: Clutter.ActorAlign.CENTER,
                ...widgetOrientation(false),
            });
            layoutBox.add_child(moveAndDeleteButtonsBox);
            if (params.layouts.length > 1) {
                // move left button if not first layout
                if (btnInd >= 1) {
                    const moveLeftBtn = new St.Button({
                        xExpand: false,
                        xAlign: Clutter.ActorAlign.CENTER,
                        styleClass:
                            'message-list-clear-button icon-button button delete-layout-button',
                    });
                    moveLeftBtn.child = new St.Icon({
                        gicon: Gio.icon_new_for_string(
                            `${params.path}/icons/chevron-left-symbolic.svg`,
                        ),
                        iconSize: 16,
                    });
                    moveLeftBtn.connect('clicked', () => {
                        params.onReorderLayout(
                            btnInd,
                            btnInd - 1,
                            params.orientation,
                        );
                        this._drawAllLayouts(params);
                    });
                    moveAndDeleteButtonsBox.add_child(moveLeftBtn);
                }
                // delete button
                const deleteBtn = new St.Button({
                    xExpand: false,
                    xAlign: Clutter.ActorAlign.CENTER,
                    styleClass:
                        'message-list-clear-button icon-button button delete-layout-button',
                });
                deleteBtn.child = new St.Icon({
                    gicon: Gio.icon_new_for_string(
                        `${params.path}/icons/delete-symbolic.svg`,
                    ),
                    iconSize: 16,
                });
                deleteBtn.connect('clicked', () => {
                    params.onDeleteLayout(btnInd, lay, params.orientation);
                    this._drawAllLayouts(params);
                });
                moveAndDeleteButtonsBox.add_child(deleteBtn);
                // move right button if not last layout
                if (btnInd + 1 < params.layouts.length) {
                    const moveRightBtn = new St.Button({
                        xExpand: false,
                        xAlign: Clutter.ActorAlign.CENTER,
                        styleClass:
                            'message-list-clear-button icon-button button delete-layout-button',
                    });
                    moveRightBtn.child = new St.Icon({
                        gicon: Gio.icon_new_for_string(
                            `${params.path}/icons/chevron-right-symbolic.svg`,
                        ),
                        iconSize: 16,
                    });
                    moveRightBtn.connect('clicked', () => {
                        params.onReorderLayout(
                            btnInd,
                            btnInd + 1,
                            params.orientation,
                        );
                        this._drawAllLayouts(params);
                    });
                    moveAndDeleteButtonsBox.add_child(moveRightBtn);
                }
            }
            btn.connect('clicked', () => {
                params.onSelectLayout(btnInd, lay, params.orientation);
                this._makeLegendDialog({
                    onClose: params.onClose,
                    path: params.path,
                });
            });
            return btn;
        });

        const box = new St.BoxLayout({
            xAlign: Clutter.ActorAlign.CENTER,
            styleClass: 'layout-button-container',
            ...widgetOrientation(true),
        });
        params.container.add_child(box);
        const newLayoutBtn = new LayoutButton(
            box,
            new Layout(
                [new Tile({ x: 0, y: 0, width: 1, height: 1, groups: [] })],
                params.orientation === 'portrait'
                    ? 'New Portrait Layout'
                    : 'New Landscape Layout',
            ),
            gaps,
            params.layoutHeight,
            params.layoutWidth,
        );
        const icon = new St.Icon({
            gicon: Gio.icon_new_for_string(
                `${params.path}/icons/add-symbolic.svg`,
            ),
            iconSize: 32,
        });
        icon.set_size(newLayoutBtn.child.width, newLayoutBtn.child.height);
        newLayoutBtn.child.add_child(icon);
        newLayoutBtn.connect('clicked', () => {
            params.onNewLayout(params.orientation);
            this._makeLegendDialog({
                onClose: params.onClose,
                path: params.path,
            });
        });
    }
}
