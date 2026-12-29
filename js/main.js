(() => {
  const view = new ResponsiveCanvas("canvas");
  const { ctx } = view;

  function render() {
    view.clear("#0b0f14");

    const cx = view.width / 2;
    const cy = view.height / 2;
    const radius = Math.min(view.width, view.height) * 0.25;

    ctx.save();
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#e6edf3";
    ctx.font = "600 18px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("HYDRA POLARISCOPE", cx, cy);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "13px system-ui, -apple-system, sans-serif";
    ctx.fillText(`${Math.round(view.width)} × ${Math.round(view.height)}`, cx, cy + 28);
    ctx.restore();
  }

  view.onResize(render);
  render();
})();
