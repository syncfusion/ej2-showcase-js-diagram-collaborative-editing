import { createSpinner, showSpinner, hideSpinner } from '@syncfusion/ej2-popups';

export class SpinnerView {
  constructor(container) {
    this.container = container;
    this.spinnerEl = container.querySelector('#spinner');

    try {
      if (this.spinnerEl) createSpinner({ target: this.spinnerEl });
    }
    catch { /* ignore */ }
  }

  show() {
    try {
      if (this.spinnerEl) {
        showSpinner(this.spinnerEl);
        this.container.classList.remove('is-hidden');
        return;
      }
    }
    catch { /* ignore */ }
  }

  hide() {
    try {
      if (this.spinnerEl) {
        hideSpinner(this.spinnerEl);
        this.container.classList.add('is-hidden');
        return;
      }
    }
    catch { /* ignore */ }

  }
}
