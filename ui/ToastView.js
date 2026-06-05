import { Toast } from "@syncfusion/ej2-notifications";

export class ToastView {
  constructor(container) {
    this.container = container;
    this.toastInstance = null;
    this.initializeToast();
  }

  initializeToast() {
    this.toastInstance = new Toast({
      position: { X: 'Right', Y: 'Top' },
      timeOut: 3000,
      target: '#diagram'
    });
    this.toastInstance.appendTo(this.container);
  }

  show(message) {
    this.toastInstance.content = message;
    this.toastInstance.show();
  }
}