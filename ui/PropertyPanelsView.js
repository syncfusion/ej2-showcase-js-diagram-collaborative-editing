import { NumericTextBox, Slider, ColorPicker, TextBox } from '@syncfusion/ej2-inputs';
import { DropDownList } from '@syncfusion/ej2-dropdowns';
import { CheckBox } from '@syncfusion/ej2-buttons';
import { Dialog } from '@syncfusion/ej2-popups';

export class PropertyPanelsView {
  constructor({ container, selectionStore, facade }) {
    this.container = container;
    this.selectionStore = selectionStore;
    this.facade = facade;
    this.unsubscribe = null;

    this._ejInstances = [];
    this._ejControls = new Map();
    this._panels = { node: null, connector: null, multi: null };
    this._activePanelKey = 'none';
    this._isSyncing = false;

    this._hyperlinkDialog = null;
    this._hyperlinkDialogHost = null;
    this._panelRegion =
      container instanceof HTMLElement
        ? (container.classList.contains('panel-region') ? container : container.closest('.panel-region'))
        : null;
  }

  init() {
    this._ensurePanelsBuilt();
    this.unsubscribe = this.selectionStore.subscribe((state) => this.render(state));
    this.bindEvents();
  }

  destroy() {
    this.unsubscribe?.();
    this._destroyEJ2();
    this._destroyHyperlinkDialog();
  }

  bindEvents() {
    this.container.addEventListener('click', (event) => this.handleClickEvent(event));
  }

  _ensurePanelsBuilt() {
    if (!(this.container instanceof HTMLElement)) return;
    if (this._panels.node && this._panels.connector && this._panels.multi) return;

    this._panels.node = this._createNodePanel();
    this._panels.connector = this._createConnectorPanel();
    this._panels.multi = this._createMultiPanel();

    this.container.replaceChildren(this._panels.node, this._panels.connector, this._panels.multi);
    // Use both `hidden` and `display:none` so panels never stack
    // even if any CSS or library code interferes with the `hidden` attribute.
    this._panels.node.hidden = true;
    this._panels.node.style.display = 'none';
    this._panels.connector.hidden = true;
    this._panels.connector.style.display = 'none';
    this._panels.multi.hidden = true;
    this._panels.multi.style.display = 'none';

    this._mountEJ2Controls('node', this._panels.node);
    this._mountEJ2Controls('connector', this._panels.connector);
    this._mountEJ2Controls('multi', this._panels.multi);
  }

  _getActivePanelRoot() {
    if (this._activePanelKey === 'node') return this._panels.node;
    if (this._activePanelKey === 'connector') return this._panels.connector;
    if (this._activePanelKey === 'multi') return this._panels.multi;
    return null;
  }

  _getPanelRoot(panelKey) {
    if (panelKey === 'node') return this._panels.node;
    if (panelKey === 'connector') return this._panels.connector;
    if (panelKey === 'multi') return this._panels.multi;
    return null;
  }

  _setSectionVisible(panelKey, sectionName, isVisible) {
    const root = panelKey === 'node' ? this._panels.node : panelKey === 'connector' ? this._panels.connector : this._panels.multi;
    if (!(root instanceof HTMLElement)) return;
    const section = root.querySelector(`[data-section="${sectionName}"]`);
    if (section instanceof HTMLElement) section.hidden = !isVisible;
  }

  _setPanelVisible(panelKey) {
    this._activePanelKey = panelKey;
    const setVisible = (el, visible) => {
      if (!(el instanceof HTMLElement)) return;
      el.hidden = !visible;
      el.style.display = visible ? '' : 'none';
    };

    setVisible(this._panels.node, panelKey === 'node');
    setVisible(this._panels.connector, panelKey === 'connector');
    setVisible(this._panels.multi, panelKey === 'multi');
  }

  _setPanelOpen(isOpen) {
    if (!this._panelRegion) return;
    this._panelRegion.classList.toggle('is-open', !!isOpen);
    this._panelRegion.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
  }

  _controlKey(panelKey, prop) {
    return `${panelKey}:${prop}`;
  }

  _registerControl(panelKey, prop, kind, inst, hostEl) {
    this._ejInstances.push(inst);
    this._ejControls.set(this._controlKey(panelKey, prop), { kind, inst, hostEl });
  }

  _getControl(panelKey, prop) {
    return this._ejControls.get(this._controlKey(panelKey, prop)) || null;
  }

  _setControlValue(panelKey, prop, value) {
    const ctrl = this._getControl(panelKey, prop);
    if (!ctrl) return;
    try {
      if (ctrl.kind === 'numeric') {
        ctrl.inst.value = Number(value);
        ctrl.inst.dataBind?.();
        return;
      }

      if (ctrl.kind === 'dropdown') {
        ctrl.inst.value = value;
        ctrl.inst.dataBind?.();
        return;
      }

      if (ctrl.kind === 'checkbox') {
        ctrl.inst.checked = !!value;
        ctrl.inst.dataBind?.();
        return;
      }

      if (ctrl.kind === 'color') {
        ctrl.inst.value = value;
        ctrl.inst.dataBind?.();
        return;
      }

      if (ctrl.kind === 'slider') {
        ctrl.inst.value = Number(value);
        ctrl.inst.refresh?.();
        const root = panelKey === 'node' ? this._panels.node : panelKey === 'connector' ? this._panels.connector : this._panels.multi;
        const span = root?.querySelector?.(`[data-range-for="${prop}"]`);
        if (span) span.textContent = String(value ?? '');
        return;
      }
    } catch {
      // ignore
    }
  }

  handlePropChange(prop, value) {
    // Avoid applying changes while we're syncing selection -> UI controls.
    // EJ2 controls can fire `change` during programmatic value updates.
    if (this._isSyncing) return;

    const selection = this.selectionStore.getState();

    if (selection.type === 'node') {
      this.applyNodePropChange(prop, value);
      return;
    }

    if (selection.type === 'connector') {
      this.applyConnectorPropChange(prop, value);
      return;
    }

    if (selection.type === 'multiple') {
      const nodes = selection.selectedItem?.nodes || [];
      const connectors = selection.selectedItem?.connectors || [];
      if (nodes.length === 0) {
        // Angular parity: connectors-only multi selection shows connector panel
        this.applyConnectorPropChange(prop, value);
      } else {
        this.applyMultiPropChange(prop, value);
      }
    }
  }

  handleClickEvent(event) {
    const btn = event.target instanceof HTMLElement ? event.target.closest('[data-action]') : null;
    if (!btn) return;

    const action = btn.dataset.action;
    if (action === 'open-hyperlink-dialog') {
      const selection = this.selectionStore.getState();
      const node = selection.selectedItem?.node;
      const annotation = node?.annotations?.[0] || {};
      const hyperlink = annotation?.hyperlink || {};
      this.openHyperlinkDialog({
        link: hyperlink?.link || '',
        content: hyperlink?.content || annotation?.content || '',
      });
      return;
    }

    if (action === 'toggle-aspectRatio') {
      const next = btn.dataset.value !== 'true';
      this.handlePropChange('aspectRatio', next);
      this._setAspectRatioButtonState(!!next);
      return;
    }

    if (action === 'toggle-bold') {
      const next = btn.dataset.value !== 'true';
      this.handlePropChange('bold', next);
      this._setTextFormattingButtonState('bold', !!next);
      return;
    }

    if (action === 'toggle-italic') {
      const next = btn.dataset.value !== 'true';
      this.handlePropChange('italic', next);
      this._setTextFormattingButtonState('italic', !!next);
      return;
    }

    if (action === 'toggle-underline') {
      const next = btn.dataset.value !== 'true';
      this.handlePropChange('underline', next);
      this._setTextFormattingButtonState('underline', !!next);
      return;
    }

    if (action === 'textAlign-left') {
      this.handlePropChange('textAlign', 'Left');
      this._setTextAlignButtonState('Left');
      return;
    }

    if (action === 'textAlign-center') {
      this.handlePropChange('textAlign', 'Center');
      this._setTextAlignButtonState('Center');
      return;
    }

    if (action === 'textAlign-right') {
      this.handlePropChange('textAlign', 'Right');
      this._setTextAlignButtonState('Right');
    }
  }

  applyNodePropChange(prop, value) {
    if (prop === 'opacity') {
      const normalized = this._normalizeOpacity(value);
      this.facade.updateNodeProperties({ opacity: normalized });
      return;
    }

    if (prop === 'textOpacity') {
      const normalized = this._normalizeOpacity(value);
      this.facade.updateNodeProperties({ textOpacity: normalized });
      return;
    }

    if (prop === 'backgroundType') {
      const isGradient = value === 'Gradient';
      if (!isGradient) {
        this.facade.updateNodeGradient(null);
        this._setSectionVisible('node', 'gradient', false);
        return;
      }

      this._setSectionVisible('node', 'gradient', true);
      this.applyNodeGradientFromInputs();
      return;
    }

    if (prop === 'fillColor') {
      // update fill color property, and if background is gradient apply gradient using the passed value
      this.facade.updateNodeProperties({ fillColor: value });
      const root = this._getActivePanelRoot();
      const bgType = root?.querySelector?.('[data-prop="backgroundType"]')?.value;
      if (bgType === 'Gradient') {
        // use passed value as color1 to avoid DOM timing issues
        const direction = root?.querySelector?.('[data-prop="gradient.direction"]')?.value || 'TopToBottom';
        const color2 = root?.querySelector?.('[data-prop="gradient.color2"]')?.value || '#FFFFFF';
        this.facade.updateNodeGradient({ color1: value, color2, direction });
      }
      return;
    }

    if (prop.startsWith('gradient.')) {
      // handle gradient.color2 change directly using passed value to avoid reading stale DOM values
      if (prop === 'gradient.color2') {
        const root = this._getActivePanelRoot();
        const color1 = root?.querySelector?.('[data-prop="fillColor"]')?.value || '#6BA5D7';
        const direction = root?.querySelector?.('[data-prop="gradient.direction"]')?.value || 'TopToBottom';
        const color2 = value || '#FFFFFF';
        this.facade.updateNodeGradient({ color1, color2, direction });
      } else {
        this.applyNodeGradientFromInputs();
      }
      return;
    }

    this.facade.updateNodeProperties({ [prop]: value });
  }

  applyConnectorPropChange(prop, value) {
    if (prop === 'opacity') {
      const normalized = this._normalizeOpacity(value);
      this.facade.updateConnectorProperties({ opacity: normalized });
      return;
    }

    if (prop === 'textOpacity') {
      const normalized = this._normalizeOpacity(value);
      this.facade.updateConnectorProperties({ textOpacity: normalized });
      return;
    }

    this.facade.updateConnectorProperties({ [prop]: value });
  }

  applyMultiPropChange(prop, value) {
    // Multi-selection with at least one node: apply to nodes and connectors when relevant
    if (prop === 'opacity') {
      const normalized = this._normalizeOpacity(value);
      this.facade.updateNodeProperties({ opacity: normalized });
      this.facade.updateConnectorProperties({ opacity: normalized });
      return;
    }

    if (prop === 'textOpacity') {
      const normalized = this._normalizeOpacity(value);
      this.facade.updateNodeProperties({ textOpacity: normalized });
      this.facade.updateConnectorProperties({ textOpacity: normalized });
      return;
    }

    if (prop === 'backgroundType') {
      const isGradient = value === 'Gradient';
      if (!isGradient) {
        this.facade.updateNodeGradient(null);
        this._setSectionVisible('multi', 'gradient', false);
        return;
      }

      this._setSectionVisible('multi', 'gradient', true);
      this.applyNodeGradientFromInputs();
      return;
    }

    if (prop === 'fillColor') {
      this.facade.updateNodeProperties({ fillColor: value });
      const root = this._getActivePanelRoot();
      const bgType = root?.querySelector?.('[data-prop="backgroundType"]')?.value;
      if (bgType === 'Gradient') {
        const direction = root?.querySelector?.('[data-prop="gradient.direction"]')?.value || 'TopToBottom';
        const color2 = root?.querySelector?.('[data-prop="gradient.color2"]')?.value || '#FFFFFF';
        this.facade.updateNodeGradient({ color1: value, color2, direction });
      }
      return;
    }

    if (prop.startsWith('gradient.')) {
      if (prop === 'gradient.color2') {
        const root = this._getActivePanelRoot();
        const color1 = root?.querySelector?.('[data-prop="fillColor"]')?.value || '#6BA5D7';
        const direction = root?.querySelector?.('[data-prop="gradient.direction"]')?.value || 'TopToBottom';
        const color2 = value || '#FFFFFF';
        this.facade.updateNodeGradient({ color1, color2, direction });
      } else {
        this.applyNodeGradientFromInputs();
      }
      return;
    }

    // Stroke + opacity apply to both
    const sharedProps = new Set(['strokeColor', 'strokeWidth', 'borderDashArray', 'opacity', 'text', 'fontSize', 'fontFamily', 'fontColor', 'bold', 'italic', 'underline', 'textOpacity', 'textAlign']);
    if (sharedProps.has(prop)) {
      const nodeKey = prop === 'borderDashArray' ? 'borderDashArray' : prop;
      const connectorKey = prop === 'borderDashArray' ? 'strokeDashArray' : prop;
      this.facade.updateNodeProperties({ [nodeKey]: value });
      this.facade.updateConnectorProperties({ [connectorKey]: value });
      return;
    }

    if (prop === 'textPosition') {
      // For nodes, this is the offset position. For connectors, alignment is Before/Center/After.
      // Multi panel uses node text-position list like (TopLeft/Center/etc). Apply to nodes only.
      this.facade.updateNodeProperties({ textPosition: value });
      return;
    }

    this.facade.updateNodeProperties({ [prop]: value });
  }

  applyNodeGradientFromInputs() {
    const root = this._getActivePanelRoot();
    const bgType = root?.querySelector?.('[data-prop="backgroundType"]')?.value || 'Solid';
    const isGradient = bgType === 'Gradient';

    if (!isGradient) {
      this.facade.updateNodeGradient(null);
      return;
    }

    const color1 = root?.querySelector?.('[data-prop="fillColor"]')?.value || '#6BA5D7';
    const color2 = root?.querySelector?.('[data-prop="gradient.color2"]')?.value || '#FFFFFF';
    const direction = root?.querySelector?.('[data-prop="gradient.direction"]')?.value || 'TopToBottom';

    this.facade.updateNodeGradient({ color1, color2, direction });
  }

  applyNodeHyperlinkFromEditor() {
    const link = this.container.querySelector('[data-prop="hyperlink.link"]')?.value || '';
    const content = this.container.querySelector('[data-prop="hyperlink.content"]')?.value || '';
    const hyperlinkOpenState = this.container.querySelector('[data-prop="hyperlink.openState"]')?.value || 'NewTab';
    if (!link) {
      this.facade.updateNodeHyperlink(null);
      return;
    }
    this.facade.updateNodeHyperlink({ link, content, hyperlinkOpenState });
  }

  render(state) {
    this._ensurePanelsBuilt();

    const shouldOpen = state?.type === 'node' || state?.type === 'connector' || state?.type === 'multiple';
    this._setPanelOpen(shouldOpen);

    if (!shouldOpen) {
      // nothing selected -> collapse entire panel region
      this._setPanelVisible('none');
      this._destroyHyperlinkDialog();
      return;
    }

    if (state.type === 'node') {
      this._setPanelVisible('node');
      this._isSyncing = true;
      try {
        this._syncNodePanel(state.selectedItem?.node);
      } finally {
        this._isSyncing = false;
      }
      return;
    }

    if (state.type === 'connector') {
      this._setPanelVisible('connector');
      this._isSyncing = true;
      try {
        this._syncConnectorPanel([state.selectedItem?.connector].filter(Boolean));
      } finally {
        this._isSyncing = false;
      }
      return;
    }

    if (state.type === 'multiple') {
      const nodes = state.selectedItem?.nodes || [];
      const connectors = state.selectedItem?.connectors || [];
      if (nodes.length === 0) {
        this._setPanelVisible('connector');
        this._isSyncing = true;
        try {
          this._syncConnectorPanel(connectors);
        } finally {
          this._isSyncing = false;
        }
      } else {
        this._setPanelVisible('multi');
        this._isSyncing = true;
        try {
          this._syncMultiPanel({ nodes, connectors });
        } finally {
          this._isSyncing = false;
        }
      }
      return;
    }
  }

  _createNodePanel() {
    const el = document.createElement('div');
    el.innerHTML = `
      <div class="pp-container db-property-editor-container">
        <div class="pp-section">
          <div class="db-prop-header-text pp-header">Node Properties</div>

          <div class="pp-subheader">Dimensions</div>

          <div class="pp-dim-row">
            <div class="pp-inline-field">
              <label class="pp-inline-label">X</label>
              <input data-ej="numeric" data-prop="offsetX" data-step="10" value="0" />
            </div>
            <div class="pp-inline-field">
              <label class="pp-inline-label">Y</label>
              <input data-ej="numeric" data-prop="offsetY" data-step="10" value="0" />
            </div>
          </div>

          <div class="pp-dim-row-3">
            <div class="pp-inline-occupy">
              <label class="pp-inline-label">W</label>
              <input data-ej="numeric" data-prop="width" data-min="10" data-step="10" value="100" />
            </div>
            <div class="pp-inline-occupy">
              <label class="pp-inline-label">H</label>
              <input data-ej="numeric" data-prop="height" data-min="10" data-step="10" value="100" />
            </div>
            <div class="pp-inline-occupy">
              <button type="button"
                class="e-btn e-icon-btn"
                title="Aspect Ratio"
                data-action="toggle-aspectRatio"
                data-value="false">
                <span class="e-btn-icon e-icons e-unlock"></span>
              </button>
            </div>
          </div>

          <div class="pp-dim-row-single">
            <div class="pp-inline-field">
              <label class="pp-inline-label">R</label>
              <input data-ej="numeric" data-prop="rotateAngle" data-min="0" data-max="360" data-step="15" value="0" />
            </div>
          </div>

          <div class="db-prop-separator"></div>

          <div class="pp-subheader">Insert</div>
          <div class="pp-row">
            <button type="button" class="e-btn e-outline" data-action="open-hyperlink-dialog">
              <span class="e-btn-icon e-icons e-link"></span>
              <span class="e-btn-content">Insert Link</span>
            </button>
          </div>

          <div class="db-prop-separator"></div>

          <div class="pp-label">Background Type</div>
          <div class="pp-grid pp-grid-2-1">
            <div class="pp-field">
              <select data-ej="dropdown" data-prop="backgroundType">
                <option value="Solid">Solid</option>
                <option value="Gradient">Gradient</option>
              </select>
            </div>
            <div class="pp-field">
              <input data-ej="color" data-prop="fillColor" type="color" value="#6BA5D7" />
            </div>
          </div>

          <div data-section="gradient" hidden>
            <div class="pp-label">Gradient Style</div>
            <div class="pp-grid pp-grid-2-1">
              <div class="pp-field">
                <select data-ej="dropdown" data-prop="gradient.direction">
                  <option value="BottomToTop">BottomToTop</option>
                  <option value="TopToBottom">TopToBottom</option>
                  <option value="RightToLeft">RightToLeft</option>
                  <option value="LeftToRight">LeftToRight</option>
                </select>
              </div>
              <div class="pp-field">
                <input data-ej="color" data-prop="gradient.color2" type="color" value="#FFFFFF" />
              </div>
            </div>
          </div>

          <div class="pp-label">Border Type</div>
          <div class="pp-grid pp-grid-2-1">
            <div class="pp-field">
              <input data-ej="dropdown" data-prop="borderDashArray" data-dropdown-style="border-image" />
            </div>
            <div class="pp-field">
              <input data-ej="color" data-prop="strokeColor" type="color" value="#6BA5D7" />
            </div>
          </div>

          <div class="pp-label">Thickness</div>
          <div class="pp-grid pp-grid-2-1">
            <div class="pp-field">
              <input data-ej="numeric" data-prop="strokeWidth" data-min="0" data-max="20" data-step="1" value="1" />
            </div>
          </div>

          <div class="pp-row pp-opacity-row">
            <div class="pp-label">Opacity</div>
            <div data-ej="slider" data-prop="opacity" data-min="0" data-max="100" data-step="10" data-value="100"></div>
            <span class="opacity-text" data-range-for="opacity">100</span>
          </div>

          <div id="textPropertyContainer" class="db-text-prop-container" data-section="text" hidden>
            <div class="db-prop-separator"></div>
            <div class="pp-subheader">Text</div>

            <div class="pp-grid pp-grid-2-1">
              <div class="pp-field">
                <span class="pp-label">Font</span>
                <select data-ej="dropdown" data-prop="fontFamily">
                  ${this.renderFontOptions('Arial')}
                </select>
              </div>
              <div class="pp-field">
                <span class="pp-label">Size</span>
                <input data-ej="numeric" data-prop="fontSize" data-min="8" data-max="72" data-step="2" value="12" />
              </div>
            </div>

            <div class="pp-grid pp-grid-2-1">
              <div class="pp-field">
                <span class="pp-label">Alignment</span>
                <select data-ej="dropdown" data-prop="textPosition">
                  ${this.renderNodeTextPositionOptions('Center')}
                </select>
              </div>
              <div class="pp-field">
                <span class="pp-label">Font Color</span>
                <input data-ej="color" data-prop="fontColor" type="color" value="#FFFFFF" />
              </div>
            </div>

            <div class="pp-row pp-toolbar">
              <div class="format-btns">
                <button type="button" class="e-btn e-flat" style="font-weight:bold;min-width:32px"
                  data-action="toggle-bold" data-value="false">B</button>
                <button type="button" class="e-btn e-flat" style="font-style:italic;min-width:32px"
                  data-action="toggle-italic" data-value="false">I</button>
                <button type="button" class="e-btn e-flat" style="text-decoration:underline;min-width:32px"
                  data-action="toggle-underline" data-value="false">U</button>
              </div>

              <div class="e-btn-group" style="margin-left:30px">
                <button type="button" class="e-btn e-flat" title="Align Left"
                  data-action="textAlign-left"><span class="e-btn-icon e-icons e-align-left"></span></button>
                <button type="button" class="e-btn e-flat e-active" title="Align Center"
                  data-action="textAlign-center"><span class="e-btn-icon e-icons e-align-center"></span></button>
                <button type="button" class="e-btn e-flat" title="Align Right"
                  data-action="textAlign-right"><span class="e-btn-icon e-icons e-align-right"></span></button>
              </div>
            </div>

            <div class="pp-row pp-opacity-row">
              <div class="pp-label">Opacity</div>
              <div data-ej="slider" data-prop="textOpacity" data-min="0" data-max="100" data-step="10" data-value="100"></div>
              <span class="opacity-text" data-range-for="textOpacity">100</span>
            </div>
          </div>

        </div>
      </div>
    `;
    return el.firstElementChild;
  }

  openHyperlinkDialog(initialData) {
    this._destroyHyperlinkDialog();

    const host = document.createElement('div');
    document.body.appendChild(host);
    this._hyperlinkDialogHost = host;

    const urlValue = (initialData?.link || '').trim();
    const displayTextValue = (initialData?.content || '').trim();

    const content = document.createElement('div');
    content.innerHTML = `
      <div class="ihl-body">
        <div class="ihl-field">
          <label class="ihl-label" for="ihlUrl">URL</label>
          <input id="ihlUrl" class="ihl-input" type="text" placeholder="https://example.com" autocomplete="off" value="${this.escapeAttr(urlValue)}" />
          <span class="ihl-error" style="display:none"></span>
        </div>

        <div class="ihl-field">
          <label class="ihl-label" for="ihlDisplayText">Display Text (Optional)</label>
          <input id="ihlDisplayText" class="ihl-input" type="text" placeholder="e.g. Google" autocomplete="off" value="${this.escapeAttr(displayTextValue)}" />
        </div>
      </div>
    `;

    const validate = () => {
      const urlInput = content.querySelector('#ihlUrl');
      const errEl = content.querySelector('.ihl-error');
      if (!(urlInput instanceof HTMLInputElement) || !(errEl instanceof HTMLElement)) return true;

      const trimmedUrl = (urlInput.value || '').trim();
      let error = '';

      if (!trimmedUrl) {
        error = 'URL is required.';
      } else if (!/^https?:\/\/.+/i.test(trimmedUrl)) {
        error = 'URL must start with http:// or https://';
      }

      urlInput.classList.toggle('ihl-input-error', !!error);
      errEl.textContent = error;
      errEl.style.display = error ? 'block' : 'none';
      return !error;
    };

    const onCancel = () => {
      this._destroyHyperlinkDialog();
    };

    const onApply = () => {
      if (!validate()) return;
      const urlInput = content.querySelector('#ihlUrl');
      const textInput = content.querySelector('#ihlDisplayText');
      const link = urlInput instanceof HTMLInputElement ? (urlInput.value || '').trim() : '';
      const contentText = textInput instanceof HTMLInputElement ? (textInput.value || '').trim() : '';
      this.facade.updateNodeHyperlink({ link, content: contentText, hyperlinkOpenState: 'NewTab' });
      this._destroyHyperlinkDialog();
    };

    const dialog = new Dialog({
      header: 'Insert Hyperlink',
      visible: true,
      width: '420px',
      showCloseIcon: true,
      isModal: true,
      animationSettings: { effect: 'FadeZoom' },
      target: document.body,
      content,
      buttons: [
        {
          click: onCancel,
          buttonModel: { content: 'Cancel', cssClass: 'e-flat' },
        },
        {
          click: onApply,
          buttonModel: { content: 'Apply', cssClass: 'e-primary', isPrimary: true },
        },
      ],
      close: onCancel,
    });

    dialog.appendTo(host);
    this._hyperlinkDialog = dialog;

    // Validate on blur.
    const urlInput = content.querySelector('#ihlUrl');
    if (urlInput instanceof HTMLInputElement) {
      urlInput.addEventListener('blur', () => validate());
      urlInput.addEventListener('input', () => validate());
      setTimeout(() => urlInput.focus(), 0);
    }
  }

  _destroyHyperlinkDialog() {
    try {
      this._hyperlinkDialog?.destroy?.();
    } catch {
      // ignore
    }
    this._hyperlinkDialog = null;

    if (this._hyperlinkDialogHost) {
      try {
        this._hyperlinkDialogHost.remove();
      } catch {
        // ignore
      }
      this._hyperlinkDialogHost = null;
    }
  }


  _createConnectorPanel() {
    const el = document.createElement('div');
    el.innerHTML = `
      <div class="db-connector-panel-container">
        <div class="db-connector-content">
          <div class="db-connector-header-title">Connector Properties</div>

          <div class="db-prop-group">
            <div class="db-two-column-row">
              <div class="db-col">
                <label class="db-prop-label">Connector Type</label>
                <select data-ej="dropdown" data-prop="connectorType">
                  <option value="Straight">Straight</option>
                  <option value="Orthogonal">Orthogonal</option>
                  <option value="Bezier">Bezier</option>
                </select>
              </div>

              <div class="db-col-sm">
                <label class="db-prop-label">Stroke Color</label>
                <input data-ej="color" data-prop="strokeColor" type="color" value="#424242" />
              </div>
            </div>
          </div>

          <div class="db-prop-group">
            <div class="db-two-column-row">
              <div class="db-col">
                <label class="db-prop-label">Stroke Style</label>
                <input data-ej="dropdown" data-prop="strokeDashArray" data-dropdown-style="border-image" />
              </div>

              <div class="db-col-sm">
                <label class="db-prop-label">Thickness</label>
                <input data-ej="numeric" data-prop="strokeWidth" data-min="1" data-max="20" data-step="0.5" value="2" />
              </div>
            </div>
          </div>

          <div class="db-prop-group">
            <div class="db-two-column-row">
              <div class="db-col">
                <label class="db-prop-label">Start Arrow</label>
                <select data-ej="dropdown" data-prop="sourceDecorator">
                  ${this.renderDecoratorOptions('None')}
                </select>
              </div>
              <div class="db-col">
                <label class="db-prop-label">Size</label>
                <input data-ej="numeric" data-prop="startArrowSize" data-min="0" data-max="30" data-step="1" value="10" />
              </div>
            </div>
          </div>

          <div class="db-prop-group">
            <div class="db-two-column-row">
              <div class="db-col">
                <label class="db-prop-label">End Arrow</label>
                <select data-ej="dropdown" data-prop="targetDecorator">
                  ${this.renderDecoratorOptions('Arrow')}
                </select>
              </div>
              <div class="db-col">
                <label class="db-prop-label">Size</label>
                <input data-ej="numeric" data-prop="endArrowSize" data-min="0" data-max="30" data-step="1" value="10" />
              </div>
            </div>
          </div>

          <div class="db-prop-group">
            <input data-ej="checkbox" data-label="Bridging" data-prop="bridging" type="checkbox" />
          </div>

          <div class="db-prop-group">
            <label class="db-prop-label">Opacity</label>
            <div class="db-slider-container">
              <div data-ej="slider" data-prop="opacity" data-min="0" data-max="100" data-step="5" data-tooltip="false" data-value="100"></div>
              <span class="db-opacity-value" data-range-for="opacity">100</span>
            </div>
          </div>

          <div data-section="text" hidden>
            <div class="db-section-divider">
              <span class="db-section-title">Text</span>
            </div>

            <div class="db-prop-group">
              <div class="db-two-column-row">
                <div class="db-col">
                  <label class="db-prop-label">Font</label>
                  <select data-ej="dropdown" data-prop="fontFamily">
                    ${this.renderFontOptions('Arial')}
                  </select>
                </div>
                <div class="db-col-sm">
                  <label class="db-prop-label">Size</label>
                  <input data-ej="numeric" data-prop="fontSize" data-min="8" data-max="72" data-step="2" value="12" />
                </div>
              </div>
            </div>

            <div class="db-prop-group">
              <div class="db-two-column-row">
                <div class="db-col">
                  <label class="db-prop-label">Alignment</label>
                  <select data-ej="dropdown" data-prop="textPosition">
                    <option value="Before">Before</option>
                    <option value="Center">Center</option>
                    <option value="After">After</option>
                  </select>
                </div>
                <div class="db-col-sm">
                  <label class="db-prop-label">Font Color</label>
                  <input data-ej="color" data-prop="fontColor" type="color" value="#000000" />
                </div>
              </div>
            </div>

            <div class="db-format-buttons">
              <div class="format-btns">
                <button type="button" class="e-btn e-flat" style="font-weight:bold;min-width:32px"
                  data-action="toggle-bold" data-value="false">B</button>
                <button type="button" class="e-btn e-flat" style="font-style:italic;min-width:32px"
                  data-action="toggle-italic" data-value="false">I</button>
                <button type="button" class="e-btn e-flat" style="text-decoration:underline;min-width:32px"
                  data-action="toggle-underline" data-value="false">U</button>
              </div>

              <div class="e-btn-group" style="margin-left:30px">
                <button type="button" class="e-btn e-flat" title="Align Left"
                  data-action="textAlign-left"><span class="e-btn-icon e-icons e-align-left"></span></button>
                <button type="button" class="e-btn e-flat e-active" title="Align Center"
                  data-action="textAlign-center"><span class="e-btn-icon e-icons e-align-center"></span></button>
                <button type="button" class="e-btn e-flat" title="Align Right"
                  data-action="textAlign-right"><span class="e-btn-icon e-icons e-align-right"></span></button>
              </div>
            </div>

            <div class="db-prop-group">
              <label class="db-prop-label">Text Opacity</label>
              <div class="db-slider-container">
                <div data-ej="slider" data-prop="textOpacity" data-min="0" data-max="100" data-step="5" data-tooltip="false" data-value="100"></div>
                <span class="db-opacity-value" data-range-for="textOpacity">100</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    return el.firstElementChild;
  }


  _createMultiPanel() {
    const el = document.createElement('div');
    el.innerHTML = `
      <div class="pp-container db-property-editor-container">
        <div class="pp-section">
          <div class="pp-label">Background Type</div>
          <div class="pp-grid pp-grid-2-1">
            <div class="pp-field">
              <select data-ej="dropdown" data-prop="backgroundType">
                <option value="Solid">Solid</option>
                <option value="Gradient">Gradient</option>
              </select>
            </div>
            <div class="pp-field">
              <input data-ej="color" data-prop="fillColor" type="color" value="#6BA5D7" />
            </div>
          </div>

          <div data-section="gradient" hidden>
            <div class="pp-label">Gradient Style</div>
            <div class="pp-grid pp-grid-2-1">
              <div class="pp-field">
                <select data-ej="dropdown" data-prop="gradient.direction">
                  <option value="BottomToTop">BottomToTop</option>
                  <option value="TopToBottom">TopToBottom</option>
                  <option value="RightToLeft">RightToLeft</option>
                  <option value="LeftToRight">LeftToRight</option>
                </select>
              </div>
              <div class="pp-field">
                <input data-ej="color" data-prop="gradient.color2" type="color" value="#FFFFFF" />
              </div>
            </div>
          </div>

          <div class="pp-label">Border Type</div>
          <div class="pp-grid pp-grid-2-1">
            <div class="pp-field">
              <input data-ej="dropdown" data-prop="borderDashArray" data-dropdown-style="border-image" />
            </div>
            <div class="pp-field">
              <input data-ej="color" data-prop="strokeColor" type="color" value="#6BA5D7" />
            </div>
          </div>

          <div class="pp-label">Thickness</div>
          <div class="pp-grid pp-grid-2-1">
            <div class="pp-field">
              <input data-ej="numeric" data-prop="strokeWidth" data-min="0" data-max="20" data-step="1" value="1" />
            </div>
          </div>

          <div class="pp-row pp-opacity-row">
            <div class="pp-label">Opacity</div>
            <div data-ej="slider" data-prop="opacity" data-min="0" data-max="100" data-step="10" data-value="100"></div>
            <span class="opacity-text" data-range-for="opacity">100</span>
          </div>

          <div id="textPropertyContainer" class="db-text-prop-container" data-section="text" hidden>
            <div class="db-prop-separator"></div>
            <div class="pp-subheader">Text</div>
            <div class="pp-grid pp-grid-2-1">
              <div class="pp-field">
                <span class="pp-label">Font</span>
                <select data-ej="dropdown" data-prop="fontFamily">
                  ${this.renderFontOptions('Arial')}
                </select>
              </div>
              <div class="pp-field">
                <span class="pp-label">Size</span>
                <input data-ej="numeric" data-prop="fontSize" data-min="8" data-max="72" data-step="2" value="12" />
              </div>
            </div>

            <div class="pp-grid pp-grid-2-1">
              <div class="pp-field">
                <span class="pp-label">Alignment</span>
                <select data-ej="dropdown" data-prop="textPosition">
                  ${this.renderNodeTextPositionOptions('Center')}
                </select>
              </div>
              <div class="pp-field">
                <span class="pp-label">Font Color</span>
                <input data-ej="color" data-prop="fontColor" type="color" value="#FFFFFF" />
              </div>
            </div>

            <div class="pp-row pp-toolbar">
              <div class="format-btns">
                <button type="button" class="e-btn e-flat" style="font-weight:bold;min-width:32px"
                  data-action="toggle-bold" data-value="false">B</button>
                <button type="button" class="e-btn e-flat" style="font-style:italic;min-width:32px"
                  data-action="toggle-italic" data-value="false">I</button>
                <button type="button" class="e-btn e-flat" style="text-decoration:underline;min-width:32px"
                  data-action="toggle-underline" data-value="false">U</button>
              </div>

              <div class="e-btn-group" style="margin-left:30px">
                <button type="button" class="e-btn e-flat" title="Align Left"
                  data-action="textAlign-left"><span class="e-btn-icon e-icons e-align-left"></span></button>
                <button type="button" class="e-btn e-flat e-active" title="Align Center"
                  data-action="textAlign-center"><span class="e-btn-icon e-icons e-align-center"></span></button>
                <button type="button" class="e-btn e-flat" title="Align Right"
                  data-action="textAlign-right"><span class="e-btn-icon e-icons e-align-right"></span></button>
              </div>
            </div>

            <div class="pp-row pp-opacity-row">
              <div class="pp-label">Opacity</div>
              <div data-ej="slider" data-prop="textOpacity" data-min="0" data-max="100" data-step="10" data-value="100"></div>
              <span class="opacity-text" data-range-for="textOpacity">100</span>
            </div>
          </div>
        </div>
      </div>
    `;
    return el.firstElementChild;
  }

  _destroyEJ2() {
    for (const inst of this._ejInstances) {
      try {
        inst?.destroy?.();
      } catch {
        // ignore
      }
    }
    this._ejInstances = [];
  }

  // helper to update lock button UI consistently
  _setAspectRatioButtonState(enabled) {
    const lockBtn = this._panels.node?.querySelector?.('[data-action="toggle-aspectRatio"]');
    if (!(lockBtn instanceof HTMLElement)) return;
    lockBtn.dataset.value = enabled ? 'true' : 'false';
    const icon = lockBtn.querySelector('.e-btn-icon');
    if (!icon) return;
    icon.classList.toggle('e-lock', !!enabled);
    icon.classList.toggle('e-unlock', !enabled);
  }
  // helper to update text formatting button states (bold/italic/underline)
  _setTextFormattingButtonState(type, enabled, panelKey = this._activePanelKey) {
    const actionMap = {
      bold: 'toggle-bold',
      italic: 'toggle-italic',
      underline: 'toggle-underline',
    };
    const root = this._getPanelRoot(panelKey);
    const btn = root?.querySelector?.(`[data-action="${actionMap[type]}"]`);
    if (!(btn instanceof HTMLElement)) return;
    btn.dataset.value = enabled ? 'true' : 'false';
    btn.classList.toggle('e-active', !!enabled);
  }
  // helper to update text alignment button states
  _setTextAlignButtonState(align, panelKey = this._activePanelKey) {
    const root = this._getPanelRoot(panelKey);
    const leftBtn = root?.querySelector?.('[data-action="textAlign-left"]');
    const centerBtn = root?.querySelector?.('[data-action="textAlign-center"]');
    const rightBtn = root?.querySelector?.('[data-action="textAlign-right"]');
    if (leftBtn) leftBtn.classList.toggle('e-active', align === 'Left');
    if (centerBtn) centerBtn.classList.toggle('e-active', align === 'Center');
    if (rightBtn) rightBtn.classList.toggle('e-active', align === 'Right');
  }
  _normalizeOpacity(value) {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return 1;
    if (n > 1) return Math.max(0, Math.min(1, n / 100));
    return Math.max(0, Math.min(1, n));
  }

  _mountEJ2Controls(panelKey, root) {
    if (!(root instanceof HTMLElement)) return;

    // Numeric
    root.querySelectorAll('input[data-ej="numeric"]').forEach((el) => {
      const prop = el.dataset.prop;
      if (!prop) return;
      if (el.ej2_instances?.length) {
        const inst = el.ej2_instances[0];
        this._ejControls.set(this._controlKey(panelKey, prop), { kind: 'numeric', inst, hostEl: el });
        return;
      }
      const step = el.dataset.step !== undefined ? Number(el.dataset.step) : 1;
      const min = el.dataset.min !== undefined ? Number(el.dataset.min) : undefined;
      const max = el.dataset.max !== undefined ? Number(el.dataset.max) : undefined;
      const value = Number(el.value);

      const inst = new NumericTextBox({
        value: Number.isFinite(value) ? value : 0,
        step: Number.isFinite(step) ? step : 1,
        min: Number.isFinite(min) ? min : undefined,
        max: Number.isFinite(max) ? max : undefined,
        showSpinButton: true,
        format: 'n0',
        width: '100%',
        change: (args) => {
          if (this._isSyncing) return;
          this.handlePropChange(prop, args?.value);
        },
      });
      inst.appendTo(el);
      this._registerControl(panelKey, prop, 'numeric', inst, el);
    });

    // DropDownList (select element with existing options - standard dropdowns)
    root.querySelectorAll('select[data-ej="dropdown"]').forEach((el) => {
      const prop = el.dataset.prop;
      if (!prop) return;
      if (el.ej2_instances?.length) {
        const inst = el.ej2_instances[0];
        this._ejControls.set(this._controlKey(panelKey, prop), { kind: 'dropdown', inst, hostEl: el });
        return;
      }

      // Standard dropdown (uses existing <option> elements, no custom templates)
      const inst = new DropDownList({
        width: '100%',
        change: (args) => {
          if (this._isSyncing) return;
          this.handlePropChange(prop, args?.value);
        },
      });
      inst.appendTo(el);
      this._registerControl(panelKey, prop, 'dropdown', inst, el);
    });

    // DropDownList (input element with dataSource - border-image style)
    root.querySelectorAll('input[data-ej="dropdown"]').forEach((el) => {
      const prop = el.dataset.prop;
      if (!prop) return;
      if (el.ej2_instances?.length) {
        const inst = el.ej2_instances[0];
        this._ejControls.set(this._controlKey(panelKey, prop), { kind: 'dropdown', inst, hostEl: el });
        return;
      }

      // Border-image dropdown with SVG style icons
      const borderTypes = [
        { text: '', value: '', className: 'ddl-svg-style ddl_linestyle_none' },
        { text: '1,2', value: '1,2', className: 'ddl-svg-style ddl_linestyle_one_two' },
        { text: '3,3', value: '3,3', className: 'ddl-svg-style ddl_linestyle_three_three' },
        { text: '5,3', value: '5,3', className: 'ddl-svg-style ddl_linestyle_five_three' },
        { text: '4,4,1', value: '4,4,1', className: 'ddl-svg-style ddl_linestyle_four_four_one' },
      ];

      const inst = new DropDownList({
        dataSource: borderTypes,
        fields: { text: 'text', value: 'value' },
        width: '100%',
        itemTemplate: (data) => `<div class="db-ddl-template-style"><span class="${data?.className || ''}"></span></div>`,
        valueTemplate: (data) => `<div class="db-ddl-template-style"><span class="${data?.className || ''}"></span></div>`,
        change: (args) => {
          if (this._isSyncing) return;
          this.handlePropChange(prop, args?.value);
        },
      });
      inst.appendTo(el);
      this._registerControl(panelKey, prop, 'dropdown', inst, el);
    });

    // TextBox (use NumericTextBox for numbers; this is plain text)
    root.querySelectorAll('input[data-ej="textbox"]').forEach((el) => {
      const prop = el.dataset.prop;
      if (!prop) return;

      if (el.ej2_instances?.length) return;

      const inst = new TextBox({
        value: el.value,
        change: (args) => {
          if (this._isSyncing) return;
          this.handlePropChange(prop, args?.value);
        },
      });
      inst.appendTo(el);
      this._ejInstances.push(inst);
    });

    // CheckBox
    root.querySelectorAll('input[data-ej="checkbox"]').forEach((el) => {
      const prop = el.dataset.prop;
      if (!prop) return;
      if (el.ej2_instances?.length) {
        const inst = el.ej2_instances[0];
        this._ejControls.set(this._controlKey(panelKey, prop), { kind: 'checkbox', inst, hostEl: el });
        return;
      }
      const inst = new CheckBox({
        checked: el.checked,
        label: el.dataset.label || undefined,
        change: (args) => {
          if (this._isSyncing) return;
          this.handlePropChange(prop, !!args?.checked);
        },
      });
      inst.appendTo(el);
      this._registerControl(panelKey, prop, 'checkbox', inst, el);
    });

    // ColorPicker
    root.querySelectorAll('input[data-ej="color"]').forEach((el) => {
      const prop = el.dataset.prop;
      if (!prop) return;
      if (el.ej2_instances?.length) {
        const inst = el.ej2_instances[0];
        this._ejControls.set(this._controlKey(panelKey, prop), { kind: 'color', inst, hostEl: el });
        return;
      }
      const inst = new ColorPicker({
        value: el.value,
        mode: 'Palette',
        showButtons: false,
        change: (args) => {
          if (this._isSyncing) return;
          const hex = args?.currentValue?.hex || args?.value;
          this.handlePropChange(prop, hex);
        },
      });
      inst.appendTo(el);
      this._registerControl(panelKey, prop, 'color', inst, el);
    });

    // Slider
    root.querySelectorAll('div[data-ej="slider"]').forEach((el) => {
      const prop = el.dataset.prop;
      if (!prop) return;
      if (el.ej2_instances?.length) {
        const inst = el.ej2_instances[0];
        this._ejControls.set(this._controlKey(panelKey, prop), { kind: 'slider', inst, hostEl: el });
        return;
      }
      const min = el.dataset.min !== undefined ? Number(el.dataset.min) : 0;
      const max = el.dataset.max !== undefined ? Number(el.dataset.max) : 100;
      const step = el.dataset.step !== undefined ? Number(el.dataset.step) : 10;
      const value = el.dataset.value !== undefined ? Number(el.dataset.value) : 100;

      const tooltipVisible = el.dataset.tooltip === 'false' ? false : true;

      const inst = new Slider({
        min: Number.isFinite(min) ? min : 0,
        max: Number.isFinite(max) ? max : 100,
        step: Number.isFinite(step) ? step : 10,
        value: Number.isFinite(value) ? value : 100,
        type: 'MinRange',
        showButtons: false,
        tooltip: tooltipVisible ? { isVisible: true, placement: 'Before', showOn: 'Hover' } : { isVisible: false },
        change: (args) => {
          if (this._isSyncing) return;
          const v = args?.value;
          const span = root.querySelector(`[data-range-for="${prop}"]`);
          if (span) span.textContent = String(v ?? '');
          this.handlePropChange(prop, v);
        },
      });

      inst.appendTo(el);
      this._registerControl(panelKey, prop, 'slider', inst, el);
    });
  }

  _syncNodePanel(node) {
    const style = node?.style || {};
    const gradient = style.gradient || {};
    const isGradient = gradient.type === 'Linear' || gradient.type === 'Radial';
    const gradientStops = gradient.stops || [];
    const fillColor = this.toHex(style.fill || '#6BA5D7');
    const gradientColor2 = this.toHex(gradientStops[1]?.color || '#FFFFFF');
    const gradientDirection = this.inferGradientDirection(gradient);
    const dash = style.strokeDashArray || '';
    const opacityPercent = Math.round((style.opacity ?? 1) * 100);

    this._setControlValue('node', 'offsetX', Number(node?.offsetX || 0));
    this._setControlValue('node', 'offsetY', Number(node?.offsetY || 0));
    this._setControlValue('node', 'width', Number(node?.width || 100));
    this._setControlValue('node', 'height', Number(node?.height || 100));
    this._setControlValue('node', 'rotateAngle', Number(node?.rotateAngle || 0));

    const aspectRatio = this.nodeHasAspectRatio(node);
    this._setAspectRatioButtonState(!!aspectRatio);

    this._setControlValue('node', 'backgroundType', isGradient ? 'Gradient' : 'Solid');
    this._setControlValue('node', 'fillColor', fillColor);
    this._setSectionVisible('node', 'gradient', isGradient);
    this._setControlValue('node', 'gradient.direction', gradientDirection);
    this._setControlValue('node', 'gradient.color2', gradientColor2);

    this._setControlValue('node', 'borderDashArray', dash);
    this._setControlValue('node', 'strokeColor', this.toHex(style.strokeColor || '#6BA5D7'));
    this._setControlValue('node', 'strokeWidth', Number(style.strokeWidth || 1));
    this._setControlValue('node', 'opacity', opacityPercent);

    const annotation = node?.annotations?.[0] || null;
    const hasAnnotation = !!annotation;
    this._setSectionVisible('node', 'text', hasAnnotation);
    if (!hasAnnotation) return;

    const textOpacityPercent = Math.round(((annotation?.style?.opacity ?? 1) * 100));
    this._setControlValue('node', 'fontFamily', annotation?.style?.fontFamily || 'Arial');
    this._setControlValue('node', 'fontSize', Number(annotation?.style?.fontSize || 12));
    this._setControlValue('node', 'textPosition', this.inferNodeTextPosition(annotation?.offset));
    this._setControlValue('node', 'fontColor', this.toHex(annotation?.style?.color || '#FFFFFF'));
    this._setControlValue('node', 'textOpacity', textOpacityPercent);

    const bold = !!annotation?.style?.bold;
    const italic = !!annotation?.style?.italic;
    const underline = annotation?.style?.textDecoration === 'Underline';
    const textAlign = annotation?.style?.textAlign || 'Center';

    this._setTextFormattingButtonState('bold', bold, 'node');
    this._setTextFormattingButtonState('italic', italic, 'node');
    this._setTextFormattingButtonState('underline', underline, 'node');
    this._setTextAlignButtonState(textAlign, 'node');
  }

  _syncConnectorPanel(connectors) {
    const first = connectors?.[0] || null;
    if (!first) {
      this._setSectionVisible('connector', 'text', false);
      return;
    }

    const style = first?.style || {};
    const dash = style.strokeDashArray || '';
    const sourceShape = first?.sourceDecorator?.shape || 'None';
    const targetShape = first?.targetDecorator?.shape || 'Arrow';
    const opacityPercent = Math.round((style.opacity ?? 1) * 100);

    this._setControlValue('connector', 'connectorType', first?.type || 'Straight');
    this._setControlValue('connector', 'strokeColor', this.toHex(style.strokeColor || '#424242'));
    this._setControlValue('connector', 'strokeDashArray', dash);
    this._setControlValue('connector', 'strokeWidth', Number(style.strokeWidth || 2));
    this._setControlValue('connector', 'sourceDecorator', sourceShape);
    this._setControlValue('connector', 'startArrowSize', Number(first?.sourceDecorator?.width || 10));
    this._setControlValue('connector', 'targetDecorator', targetShape);
    this._setControlValue('connector', 'endArrowSize', Number(first?.targetDecorator?.width || 10));
    this._setControlValue('connector', 'bridging', this.connectorHasBridging(first));
    this._setControlValue('connector', 'opacity', opacityPercent);

    const hasAnnotation = (connectors || []).some((c) => (c?.annotations?.length || 0) > 0);
    this._setSectionVisible('connector', 'text', hasAnnotation);
    if (!hasAnnotation) return;

    const annotatedConnector = (connectors || []).find((c) => (c?.annotations?.length || 0) > 0) || first;
    const annotation = annotatedConnector?.annotations?.[0] || {};
    const textOpacityPercent = Math.round(((annotation?.style?.opacity ?? 1) * 100));

    const bold = !!annotation?.style?.bold;
    const italic = !!annotation?.style?.italic;
    const underline = annotation?.style?.textDecoration === 'Underline';
    const textAlign = annotation?.style?.textAlign || 'Center';

    this._setControlValue('connector', 'fontFamily', annotation?.style?.fontFamily || 'Arial');
    this._setControlValue('connector', 'fontSize', Number(annotation?.style?.fontSize || 12));
    this._setControlValue('connector', 'textPosition', annotation?.alignment || 'Center');
    this._setControlValue('connector', 'fontColor', this.toHex(annotation?.style?.color || '#000000'));
    this._setTextFormattingButtonState('bold', bold, 'connector');
    this._setTextFormattingButtonState('italic', italic, 'connector');
    this._setTextFormattingButtonState('underline', underline, 'connector');
    this._setTextAlignButtonState(textAlign, 'connector');
    this._setControlValue('connector', 'textOpacity', textOpacityPercent);
  }

  _syncMultiPanel({ nodes, connectors }) {
    const firstNode = nodes?.[0] || null;
    const nodeStyle = firstNode?.style || {};
    const gradient = nodeStyle.gradient || {};
    const isGradient = gradient.type === 'Linear' || gradient.type === 'Radial';
    const gradientStops = gradient.stops || [];
    const fillColor = this.toHex(nodeStyle.fill || '#6BA5D7');
    const gradientColor2 = this.toHex(gradientStops[1]?.color || '#FFFFFF');
    const gradientDirection = this.inferGradientDirection(gradient);
    const dash = nodeStyle.strokeDashArray || '';
    const opacityPercent = Math.round((nodeStyle.opacity ?? 1) * 100);

    this._setControlValue('multi', 'backgroundType', isGradient ? 'Gradient' : 'Solid');
    this._setControlValue('multi', 'fillColor', fillColor);
    this._setSectionVisible('multi', 'gradient', isGradient);
    this._setControlValue('multi', 'gradient.direction', gradientDirection);
    this._setControlValue('multi', 'gradient.color2', gradientColor2);

    this._setControlValue('multi', 'borderDashArray', dash);
    this._setControlValue('multi', 'strokeColor', this.toHex(nodeStyle.strokeColor || '#6BA5D7'));
    this._setControlValue('multi', 'strokeWidth', Number(nodeStyle.strokeWidth || 1));
    this._setControlValue('multi', 'opacity', opacityPercent);

    const annotatedNode = (nodes || []).find((n) => (n?.annotations?.length || 0) > 0);
    const annotatedConnector = (connectors || []).find((c) => (c?.annotations?.length || 0) > 0);
    const annotOwner = annotatedNode || annotatedConnector || null;
    const annotation = annotOwner?.annotations?.[0] || null;
    const hasAnnotation = !!annotation;
    this._setSectionVisible('multi', 'text', hasAnnotation);
    if (!hasAnnotation) return;

    const textOpacityPercent = Math.round(((annotation?.style?.opacity ?? 1) * 100));
    this._setControlValue('multi', 'fontFamily', annotation?.style?.fontFamily || 'Arial');
    this._setControlValue('multi', 'fontSize', Number(annotation?.style?.fontSize || 12));
    this._setControlValue('multi', 'textPosition', this.inferNodeTextPosition(annotation?.offset));
    this._setControlValue('multi', 'fontColor', this.toHex(annotation?.style?.color || '#FFFFFF'));
    this._setControlValue('multi', 'textOpacity', textOpacityPercent);

    const bold = !!annotation?.style?.bold;
    const italic = !!annotation?.style?.italic;
    const underline = annotation?.style?.textDecoration === 'Underline';
    const textAlign = annotation?.style?.textAlign || 'Center';
    this._setTextFormattingButtonState('bold', bold, 'multi');
    this._setTextFormattingButtonState('italic', italic, 'multi');
    this._setTextFormattingButtonState('underline', underline, 'multi');
    this._setTextAlignButtonState(textAlign, 'multi');
  }

  renderFontOptions(current) {
    const families = ['Arial', 'Verdana', 'Times New Roman', 'Courier New', 'Georgia', 'Comic Sans MS'];
    return families
      .map((f) => `<option value="${this.escapeAttr(f)}" ${f === current ? 'selected' : ''}>${f}</option>`)
      .join('');
  }

  renderDecoratorOptions(current) {
    const types = ['None', 'Arrow', 'Circle', 'Diamond', 'OpenArrow', 'Square', 'DoubleArrow'];
    return types
      .map((t) => `<option value="${t}" ${t === current ? 'selected' : ''}>${t}</option>`)
      .join('');
  }

  renderNodeTextPositionOptions(current) {
    const positions = ['TopLeft', 'TopCenter', 'TopRight', 'MiddleLeft', 'Center', 'MiddleRight', 'BottomLeft', 'BottomCenter', 'BottomRight'];
    return positions
      .map((p) => `<option value="${p}" ${p === (current || 'Center') ? 'selected' : ''}>${p}</option>`)
      .join('');
  }

  inferNodeTextPosition(offset) {
    const x = typeof offset?.x === 'number' ? offset.x : 0.5;
    const y = typeof offset?.y === 'number' ? offset.y : 0.5;

    const xKey = x <= 0.1 ? 'Left' : x >= 0.9 ? 'Right' : 'Center';
    const yKey = y <= 0.1 ? 'Top' : y >= 0.9 ? 'Bottom' : 'Middle';

    if (yKey === 'Middle' && xKey === 'Center') return 'Center';
    if (yKey === 'Middle') return `Middle${xKey}`;
    if (xKey === 'Center') return `${yKey}Center`;
    return `${yKey}${xKey}`;
  }

  inferGradientDirection(gradient) {
    if (!gradient) return 'TopToBottom';
    if (gradient.x2 === 100) return 'LeftToRight';
    if (gradient.x1 === 100) return 'RightToLeft';
    if (gradient.y1 === 100) return 'BottomToTop';
    return 'TopToBottom';
  }

  nodeHasAspectRatio(node) {
    try {
      const constraints = node?.constraints ?? 0;
      // NodeConstraints.AspectRatio = 1 << 20 (0x100000)
      return (constraints & 0x100000) === 0x100000;
    } catch {
      return false;
    }
  }

  connectorHasBridging(connector) {
    try {
      const constraints = connector?.constraints ?? 0;
      // ConnectorConstraints.Bridging = 1 << 8 (0x100)
      return (constraints & 0x100) === 0x100;
    } catch {
      return false;
    }
  }

  escapeAttr(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('"', '&quot;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  }

  toHex(value) {
    if (!value) return '#000000';
    const normalized = String(value).trim();
    if (normalized.startsWith('#')) return normalized;
    const rgbMatch = normalized.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if (rgbMatch) {
      const r = Number(rgbMatch[1]).toString(16).padStart(2, '0');
      const g = Number(rgbMatch[2]).toString(16).padStart(2, '0');
      const b = Number(rgbMatch[3]).toString(16).padStart(2, '0');
      return `#${r}${g}${b}`;
    }
    return '#000000';
  }
}