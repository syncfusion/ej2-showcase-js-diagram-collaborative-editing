import { Dialog } from '@syncfusion/ej2-popups';
import { ListView } from '@syncfusion/ej2-lists';

export class ManagePalettesDialog {
  constructor({ getPreviewImageUrl, onApply, onCancel }) {
    this.getPreviewImageUrl = getPreviewImageUrl;
    this.onApply = onApply;
    this.onCancel = onCancel;

    this.dialog = null;
    this.listView = null;

    this._dialogHost = null;
    this._listHost = null;
    this._previewHost = null;
    this._img = null;
    this._placeholder = null;

    this._selectedId = 'flow';
    this._paletteMeta = [];

    this._closingReason = null;
  }

  init() {
    this._dialogHost = document.createElement('div');
    this._dialogHost.id = 'moreShapesDialog';
    this._dialogHost.className = 'shapes-dialog';

    const inner = document.createElement('div');
    inner.className = 'shapes-dialog-inner';

    const left = document.createElement('div');
    left.className = 'shapes-dialog-left';
    this._listHost = document.createElement('div');
    this._listHost.id = 'moreShapesList';
    left.appendChild(this._listHost);

    const right = document.createElement('div');
    right.className = 'shapes-dialog-right';
    this._previewHost = right;

    this._img = document.createElement('img');
    this._img.className = 'preview-image';
    this._img.alt = 'Palette Preview';
    this._img.addEventListener('error', () => this._showPlaceholder());

    this._placeholder = document.createElement('div');
    this._placeholder.className = 'placeholder';
    this._placeholder.innerHTML =
      '<span class="e-icons e-image"></span><p>Select a shape category to preview</p>';

    right.appendChild(this._placeholder);

    inner.appendChild(left);
    inner.appendChild(right);
    this._dialogHost.appendChild(inner);

    document.body.appendChild(this._dialogHost);

    this.dialog = new Dialog({
      header: 'Shapes',
      width: '700px',
      height: '500px',
      isModal: true,
      showCloseIcon: true,
      visible: false,
      closeOnEscape: true,
      cssClass: 'shapes-dialog',
      animationSettings: { effect: 'FadeZoom' },
      buttons: [
        {
          buttonModel: { content: 'Apply', isPrimary: true, cssClass: 'e-primary' },
          click: () => this._apply(),
        },
        {
          buttonModel: { content: 'Cancel' },
          click: () => this._cancel(),
        },
      ],
      close: () => {
        // Matches Angular: closing via X/Escape behaves like Cancel (discard).
        // If we initiated the close from Apply/Cancel, avoid double-calling.
        if (this._closingReason === 'apply') {
          this._closingReason = null;
          return;
        }
        if (this._closingReason === 'cancel') {
          this._closingReason = null;
          return;
        }
        this._cancel();
      },
    });

    this.dialog.appendTo(this._dialogHost);

    // Create once; update dataSource + checked state on each open.
    this.listView = new ListView({
      dataSource: [],
      fields: { text: 'text', id: 'id', isChecked: 'isChecked' },
      showCheckBox: true,
      select: (args) => {
        const selected = args?.data?.id;
        if (selected) this._selectPreview(selected);
      },
    });

    this.listView.appendTo(this._listHost);
  }

  open(paletteMeta) {
    if (!this.dialog) this.init();

    this._paletteMeta = Array.isArray(paletteMeta) ? paletteMeta : [];

    // Default preview selection
    this._selectedId = this._paletteMeta.some((p) => p.id === 'flow') ? 'flow' : (this._paletteMeta[0]?.id || 'flow');

    this._updateListViewData();
    this._selectPreview(this._selectedId);

    this.dialog.show();
  }

  destroy() {
    this.listView?.destroy();
    this.listView = null;

    this.dialog?.destroy();
    this.dialog = null;

    this._dialogHost?.remove();
    this._dialogHost = null;
  }

  _updateListViewData() {
    if (!this.listView) return;

    // Build a fresh data array each time (no mutation of passed paletteMeta).
    const palettesData = this._paletteMeta.map((p) => ({
      id: p.id,
      text: p.displayName,
      isChecked: !!p.enabled,
    }));

    this.listView.dataSource = palettesData;
    this.listView.dataBind?.();
  }

  _selectPreview(paletteId) {
    this._selectedId = paletteId;

    const url = this.getPreviewImageUrl?.(paletteId);
    if (!url) {
      this._showPlaceholder();
      return;
    }

    this._img.src = url;
    this._img.removeAttribute('style');

    this._previewHost.innerHTML = '';
    this._previewHost.appendChild(this._img);
  }

  _showPlaceholder() {
    this._previewHost.innerHTML = '';
    this._previewHost.appendChild(this._placeholder);
  }

  _apply() {
    // In ListView checkbox mode, checked items are tracked as selected items.
    // (This matches Syncfusion's own internal behavior: checked LIs get `e-selected`.)
    const selectedResult = this.listView?.getSelectedItems?.();
    const enabledIds = Array.isArray(selectedResult?.data) ? selectedResult.data.map((item) => item.id) : [];

    this._closingReason = 'apply';
    this.dialog?.hide();
    this.onApply?.(enabledIds);
  }

  _cancel() {
    this._closingReason = 'cancel';
    if (this.dialog?.visible) this.dialog.hide();
    this.onCancel?.();
  }
}
