/**
 * Responsive HTML5 Canvas manager with HiDPI (devicePixelRatio) scaling.
 */
class ResponsiveCanvas {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) {
      throw new Error(`Canvas element "#${canvasId}" not found.`);
    }

    this.ctx = this.canvas.getContext("2d");
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this._onResizeCallbacks = [];

    this._handleResize = this._handleResize.bind(this);
    window.addEventListener("resize", this._handleResize);
    this._handleResize();
  }

  _handleResize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    this.width = rect.width;
    this.height = rect.height;

    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);

    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    for (const callback of this._onResizeCallbacks) {
      callback(this.width, this.height, this.dpr);
    }
  }

  onResize(callback) {
    this._onResizeCallbacks.push(callback);
  }

  clear(color = "#0b0f14") {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  destroy() {
    window.removeEventListener("resize", this._handleResize);
  }
}
