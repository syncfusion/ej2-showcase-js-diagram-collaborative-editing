import { NodeConstraints, PortVisibility, SymbolPalette, BpmnDiagrams } from '@syncfusion/ej2-diagrams';
import {
  createBasicShapes,
  createBpmnShapes,
  createConnectors,
  createElectricalShapes,
  createFloorplanShapes,
  createFlowShapes,
  createNetworkShapes,
} from '../data/paletteData';

import basicPreview from '../src/images/shapes_images/basic.png';
import bpmnPreview from '../src/images/shapes_images/bpmn.png';
import connectorsPreview from '../src/images/shapes_images/connectors.png';
import electricalPreview from '../src/images/shapes_images/electrical.png';
import floorplanPreview from '../src/images/shapes_images/floorplan.png';
import flowPreview from '../src/images/shapes_images/flow.png';
import networkPreview from '../src/images/shapes_images/network.png';

import { ManagePalettesDialog } from './ManagePalettesDialog';

SymbolPalette.Inject(BpmnDiagrams);
export class SymbolPaletteView {
  constructor({ container }) {
    this.container = container;
    this.symbolPalette = null;

    this._root = null;
    this._paletteHost = null;
    this._moreShapes = null;

    this._manageDialog = null;
    this._paletteMeta = [];
    this._removedPalettes = {};

    this._onMoreShapesClick = null;
    this._onMoreShapesKeydown = null;
  }

  init() {
    // Idempotent init: never create Syncfusion components twice.
    if (this.symbolPalette || this._root) return;

    this._paletteMeta = [
      {
        id: 'flow',
        title: 'Flow Shapes',
        displayName: 'Flow',
        enabled: true,
        shapes: createFlowShapes(),
      },
      {
        id: 'basic',
        title: 'Basic Shapes',
        displayName: 'Basic',
        enabled: true,
        shapes: createBasicShapes(),
      },
      {
        id: 'bpmn',
        title: 'BPMN Shapes',
        displayName: 'BPMN',
        enabled: true,
        shapes: createBpmnShapes(),
      },
      {
        id: 'connectors',
        title: 'Connectors',
        displayName: 'Connectors',
        enabled: true,
        shapes: createConnectors(),
      },
      {
        id: 'network',
        title: 'Network Shapes',
        displayName: 'Network',
        enabled: false,
        shapes: this._withNonSelectableConstraints(createNetworkShapes()),
      },
      {
        id: 'floorplan',
        title: 'Floorplan Shapes',
        displayName: 'Floorplan',
        enabled: false,
        shapes: this._withNonSelectableConstraints(createFloorplanShapes()),
      },
      {
        id: 'electrical',
        title: 'Electrical Shapes',
        displayName: 'Electrical',
        enabled: false,
        shapes: createElectricalShapes(PortVisibility),
      },
    ];

    this._root = document.createElement('div');
    this._root.className = 'palette-wrapper';

    this._paletteHost = document.createElement('div');
    this._paletteHost.style.flex = '1 1 auto';
    this._paletteHost.style.minHeight = '0';

    this._moreShapes = document.createElement('div');
    this._moreShapes.className = 'more-shapes';
    this._moreShapes.setAttribute('role', 'button');
    this._moreShapes.setAttribute('tabindex', '0');
    this._moreShapes.innerHTML =
      '<span class="e-icons e-add-icon icon" aria-hidden="true"></span><span class="label">More Shapes</span>';

    this._root.appendChild(this._paletteHost);
    this._root.appendChild(this._moreShapes);
    this.container.appendChild(this._root);

    this.symbolPalette = new SymbolPalette({
      width: '100%',
      height: '100%',
      expandMode: 'Multiple',
      enableSearch: true,
      palettes: this._buildActivePalettes(),
      symbolHeight: 50,
      symbolWidth: 50,
      symbolMargin: { left: 8, right: 8, top: 8, bottom: 8 },
      getNodeDefaults: (node) => {
        const isCustom = node?.addInfo && node.addInfo.type === 'CustomShapes';
        if (!isCustom && !node?.children) {
          if (!(node.width && node.height)) {
            node.width = 50;
            node.height = 50;
          }
        }
        return node;
      },
    });

    this.symbolPalette.appendTo(this._paletteHost);

    this._manageDialog = new ManagePalettesDialog({
      getPreviewImageUrl: (id) => this._getPreviewUrl(id),
      onApply: (enabledIds) => this._applyEnabledPalettes(enabledIds),
      onCancel: () => {},
    });

    const open = () => this._manageDialog.open(this._paletteMeta);
    this._onMoreShapesClick = open;
    this._onMoreShapesKeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    };

    this._moreShapes.addEventListener('click', this._onMoreShapesClick);
    this._moreShapes.addEventListener('keydown', this._onMoreShapesKeydown);
  }

  _buildActivePalettes() {
    return this._paletteMeta
      .filter((p) => p.enabled)
      .map((p) => ({ id: p.id, title: p.title, expanded: true, symbols: p.shapes }));
  }

  _applyEnabledPalettes(enabledIds) {
      const enabled = new Set(enabledIds || []);

      // capture previous enabled state
      const prevEnabled = {};
      for (const p of this._paletteMeta) {
        prevEnabled[p.id] = !!p.enabled;
      }

      // update metadata
      for (const p of this._paletteMeta) {
        p.enabled = enabled.has(p.id);
      }

      if (!this.symbolPalette) return;

      // compute removed and added ids
      const removedIds = Object.keys(prevEnabled).filter((id) => prevEnabled[id] && !enabled.has(id));
      const addedIds = Object.keys(prevEnabled).filter((id) => !prevEnabled[id] && enabled.has(id));

      // When removing, store exact palette instances from EJ2 instance
      if (removedIds.length) {
        const spPalettes = this.symbolPalette.palettes || [];
        removedIds.forEach((id) => {
          const existing = spPalettes.find((palette) => !!palette && palette.id === id);
          if (existing) this._removedPalettes[id] = existing;
        });
        this.symbolPalette.removePalettes(removedIds);
      }

      // When adding, prefer stored instances to avoid duplication
      if (addedIds.length) {
        const toAdd = addedIds.map((id) => {
          if (this._removedPalettes[id]) return this._removedPalettes[id];
          const meta = this._paletteMeta.find((m) => m.id === id);
          return { id: meta.id, title: meta.title, expanded: true, symbols: meta.shapes };
        });
        if (toAdd.length) {
          this.symbolPalette.addPalettes(toAdd);
          toAdd.forEach((palette) => {
            const id = palette.id;
            if (id && this._removedPalettes[id]) {
              delete this._removedPalettes[id];
            }
          });
        }
      }
    }

  _withNonSelectableConstraints(shapes) {
    for (const node of shapes || []) {
      if (!node.children) {
        node.constraints = NodeConstraints.Default & ~NodeConstraints.Select;
      }
    }
    return shapes;
  }

  _getPreviewUrl(id) {
    switch (id) {
      case 'flow':
        return flowPreview;
      case 'basic':
        return basicPreview;
      case 'bpmn':
        return bpmnPreview;
      case 'connectors':
        return connectorsPreview;
      case 'network':
        return networkPreview;
      case 'floorplan':
        return floorplanPreview;
      case 'electrical':
        return electricalPreview;
      default:
        return null;
    }
  }

  destroy() {
    this._manageDialog?.destroy();
    this._manageDialog = null;

    if (this._moreShapes && this._onMoreShapesClick) {
      this._moreShapes.removeEventListener('click', this._onMoreShapesClick);
    }
    if (this._moreShapes && this._onMoreShapesKeydown) {
      this._moreShapes.removeEventListener('keydown', this._onMoreShapesKeydown);
    }
    this._onMoreShapesClick = null;
    this._onMoreShapesKeydown = null;

    this.symbolPalette?.destroy();
    this.symbolPalette = null;

    this._root?.remove();
    this._root = null;
    this._paletteHost = null;
    this._moreShapes = null;
    this._removedPalettes = null;
  }
}
