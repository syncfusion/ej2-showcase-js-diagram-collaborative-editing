import { Toolbar } from '@syncfusion/ej2-navigations';
import { DropDownButton } from '@syncfusion/ej2-splitbuttons';

export class ToolbarView {
  constructor({ facade, toolbarStore, collabClient }) {
    this.facade = facade;
    this.toolbarStore = toolbarStore;
    this.collabClient = collabClient;
    this.unsubscribe = null;

    this.ejToolbar = null;
    this.exportDdb = null;
    this.shapeDdb = null;
    this.connectorDdb = null;
    this.groupDdb = null;
  }

  init() {
    this.render();
    this.unsubscribe = this.toolbarStore.subscribe((state) => this.renderState(state));
  }

  destroy() {
    this.unsubscribe?.();

    this.exportDdb?.destroy?.();
    this.shapeDdb?.destroy?.();
    this.connectorDdb?.destroy?.();
    this.groupDdb?.destroy?.();
    this.ejToolbar?.destroy?.();

    this.exportDdb = null;
    this.shapeDdb = null;
    this.connectorDdb = null;
    this.groupDdb = null;
    this.ejToolbar = null;
  }

  render() {
    this.ejToolbar = new Toolbar({
      height: 40,
      width: '100%',
      overflowMode: 'Popup',
      cssClass: 'clean-toolbar',
      clicked: (args) => {
        const id = args?.item?.id;
        switch (id) {
          case 'new':
            this.facade.clearDiagram();
            break;
          case 'open':
            this.openFile();
            break;
          case 'save':
            this.facade.saveDiagram();
            break;
          case 'print':
            this.facade.print();
            break;
          case 'cut':
            this.facade.cut();
            this.toolbarStore.enablePasteOnce();
            break;
          case 'copy':
            this.facade.copy();
            this.toolbarStore.enablePasteOnce();
            break;
          case 'paste':
            this.facade.paste();
            break;
          case 'undo':
            this.facade.undo();
            break;
          case 'redo':
            this.facade.redo();
            break;
          case 'pointer':
            this.facade.setDrawingTool('Default');
            break;
          case 'text':
            this.facade.setDrawingTool('Text');
            break;
          case 'pan':
            this.facade.setDrawingTool('Pan');
            break;
          case 'zoomIn':
            this.facade.zoomIn();
            break;
          case 'zoomOut':
            this.facade.zoomOut();
            break;
          case 'fitToPage':
            this.facade.fitToPage();
            break;
          default:
            break;
        }
      },
      items: [
        { id: 'new', prefixIcon: 'e-icons e-circle-add', tooltipText: 'New Diagram' },
        { id: 'open', prefixIcon: 'e-icons e-folder-open', tooltipText: 'Open Diagram' },
        { id: 'save', prefixIcon: 'e-icons e-save', tooltipText: 'Save Diagram' },
        { id: 'print', prefixIcon: 'e-icons e-print', tooltipText: 'Print' },
        { id: 'exportDropdown', type: 'Button', template: '<button id="exportButton" type="button"></button>', tooltipText: 'Export' },
        { type: 'Separator' },

        { id: 'cut', prefixIcon: 'e-icons e-cut', tooltipText: 'Cut', disabled: true },
        { id: 'copy', prefixIcon: 'e-icons e-copy', tooltipText: 'Copy', disabled: true },
        { id: 'paste', prefixIcon: 'e-icons e-paste', tooltipText: 'Paste', disabled: true },
        { type: 'Separator' },

        { id: 'undo', prefixIcon: 'e-icons e-undo', tooltipText: 'Undo', disabled: true },
        { id: 'redo', prefixIcon: 'e-icons e-redo', tooltipText: 'Redo', disabled: true },
        { type: 'Separator' },

        { id: 'shapeDropdown', type: 'Button', template: '<button id="shapeButton" type="button"></button>', tooltipText: 'Draw Shape' },
        { id: 'connectorDropdown', type: 'Button', template: '<button id="connectorButton" type="button"></button>', tooltipText: 'Draw Connector' },
        { id: 'groupDropdown', type: 'Button', template: '<button id="groupButton" type="button"></button>', tooltipText: 'Group' },
        { type: 'Separator' },

        { id: 'pointer', prefixIcon: 'e-icons e-mouse-pointer', tooltipText: 'Pointer Tool' },
        { id: 'text', prefixIcon: 'e-icons e-caption', tooltipText: 'Text Tool' },
        { id: 'pan', prefixIcon: 'e-icons e-pan', tooltipText: 'Pan Tool' },
        { type: 'Separator' },

        { id: 'zoomIn', prefixIcon: 'e-icons e-zoom-in', tooltipText: 'Zoom In' },
        { id: 'zoomOut', prefixIcon: 'e-icons e-zoom-out', tooltipText: 'Zoom Out' },
        { id: 'fitToPage', prefixIcon: 'e-icons e-zoom-to-fit', tooltipText: 'Fit to Page' },
      ],
    });
    this.ejToolbar.appendTo('#toolbarEditor');
    this.createDropdowns();
  }

  createDropdowns() {
    this.exportDdb = new DropDownButton({
      items: [{ text: 'JPG' }, { text: 'PNG' }, { text: 'SVG' }],
      iconCss: "e-icons e-export",
      select: (args) => {
        const format = args?.item?.text;
        if (format === 'JPG' || format === 'PNG' || format === 'SVG') this.facade.exportDiagram(format);
      },
    });
    this.exportDdb.appendTo('#exportButton');

    this.shapeDdb = new DropDownButton({
      items: [
        { text: 'Rectangle', iconCss: 'e-rectangle e-icons' },
        { text: 'Ellipse', iconCss: 'e-circle e-icons' },
        { text: 'Polygon', iconCss: 'e-line e-icons' },
      ],
      iconCss: 'e-shapes e-icons',
      cssClass: 'tb-item-middle',
      select: (args) => {
        const shape = args?.item?.text;
        if (shape === 'Rectangle' || shape === 'Ellipse' || shape === 'Polygon') this.facade.drawShape(shape);
      },
    });
    this.shapeDdb.appendTo('#shapeButton');

    this.connectorDdb = new DropDownButton({
      items: [
        { text: 'Straight', iconCss: 'e-icons e-line' },
        { text: 'Orthogonal', iconCss: 'sf-diagram-icon-orthogonal' },
        { text: 'Bezier', iconCss: 'sf-diagram-icon-bezier' },
      ],
      iconCss: 'sf-diagram-icon-orthogonal',
      cssClass: 'tb-item-middle',
      select: (args) => {
        const type = args?.item?.text;
        if (type === 'Straight' || type === 'Orthogonal' || type === 'Bezier') this.facade.drawConnector(type);
      },
    });
    this.connectorDdb.appendTo('#connectorButton');

    this.groupDdb = new DropDownButton({
      items: [
        { iconCss: 'e-icons e-group-1', text: 'Group', disabled: true },
        { iconCss: 'e-icons e-ungroup-1', text: 'Ungroup', disabled: true },
      ],
      iconCss: "e-icons e-group-1",
      select: (args) => {
        const action = args?.item?.text;
        if (action === 'Group') this.facade.group();
        else if (action === 'Ungroup') this.facade.ungroup();
      },
    });
    this.groupDdb.appendTo('#groupButton');
  }

  renderState(state) {
    if (!this.ejToolbar) return;

    const enable = (id, val) => {
      const item = (this.ejToolbar.items || []).find((i) => i.id === id);
      if (item) item.disabled = !val;
    };

    enable('undo', !!state.isUndoEnabled);
    enable('redo', !!state.isRedoEnabled);
    enable('cut', !!state.isCutEnabled);
    enable('copy', !!state.isCopyEnabled);
    enable('paste', !!state.isPasteEnabled);

    if (this.groupDdb) {
      const isGroupDropdownEnabled = !!state.isGroupEnabled || !!state.isUngroupEnabled;
      this.groupDdb.disabled = !isGroupDropdownEnabled;
      this.groupDdb.items[0].disabled = !state.isGroupEnabled;
      this.groupDdb.items[1].disabled = !state.isUngroupEnabled;
      this.groupDdb.dataBind?.();
    }
  }

  openFile() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (event) => {
      const file = event.target.files?.[0];
      if (!file) return;

      const maxBytes = this.facade?.maxLoadSizeBytes;
      if (typeof maxBytes === 'number' && Number.isFinite(maxBytes) && file.size > maxBytes) {
        // ignore invalid/oversized file with no UX.
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = String(reader.result || '');
          JSON.parse(data);
          void this.facade.loadDiagram(data);
        } catch {
          // silently ignore invalid JSON / invalid file.
        }
      };
      reader.readAsText(file);
    };
    input.click();
  }
}
