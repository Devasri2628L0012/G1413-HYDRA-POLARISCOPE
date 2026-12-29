/**
 * Two-chute water distribution system with independent supply requirements
 * and safe limit monitoring.
 */
function createOutputChuteSystem(level = 1) {
  const levelPresets = [
    {
      a: { label: "CHUTE A", targetMin: 0.15, targetMax: 0.4, safeLimit: 0.95 },
      b: { label: "CHUTE B", targetMin: 0.15, targetMax: 0.4, safeLimit: 0.95 },
    },
    {
      a: { label: "CHUTE A", targetMin: 0.62, targetMax: 0.82, safeLimit: 0.96 },
      b: { label: "CHUTE B", targetMin: 0.42, targetMax: 0.62, safeLimit: 0.84 },
    },
    {
      a: { label: "CHUTE A", targetMin: 0.45, targetMax: 0.72, safeLimit: 1.0 },
      b: { label: "CHUTE B", targetMin: 0.65, targetMax: 0.92, safeLimit: 1.1 },
    },
    {
      a: { label: "CHUTE A", targetMin: 0.7, targetMax: 0.95, safeLimit: 1.12 },
      b: { label: "CHUTE B", targetMin: 0.45, targetMax: 0.68, safeLimit: 0.98 },
    },
    {
      a: { label: "CHUTE A", targetMin: 0.72, targetMax: 0.92, safeLimit: 1.06 },
      b: { label: "CHUTE B", targetMin: 0.55, targetMax: 0.76, safeLimit: 0.94 },
    },
  ];

  const preset = levelPresets[Math.min(levelPresets.length - 1, Math.max(0, level - 1))];

  // Split ratio: fraction of total throughput routed to Chute A (remainder goes to Chute B)
  let splitRatio = 0.5;
  let overflowTimer = 0;
  let demandPhase = 0;
  let unstableAccum = 0;
  let lastImbalance = 0;
  let lastSignedDiff = 0;
  const dynamicShift = level >= 3;
  const OVERFLOW_GRACE_SECONDS = 3.2;
  const IMBALANCE_THRESHOLD = 0.32;

  const chutes = [
    {
      id: "A",
      yFrac: 0.34,
      ...preset.a,
      baseMin: preset.a.targetMin,
      baseMax: preset.a.targetMax,
      currentFlow: 0.5,
      status: "BALANCED",
    },
    {
      id: "B",
      yFrac: 0.66,
      ...preset.b,
      baseMin: preset.b.targetMin,
      baseMax: preset.b.targetMax,
      currentFlow: 0.5,
      status: "BALANCED",
    },
  ];

  function setSplitRatio(value) {
    splitRatio = Math.max(0.1, Math.min(0.9, Number(value)));
  }

  function getSplitRatio() {
    return splitRatio;
  }

  function adjustSplit(delta) {
    setSplitRatio(splitRatio + delta);
  }

  function evaluateChute(chute, targetFlow, dt) {
    const smooth = 1 - Math.exp(-8 * dt);
    chute.currentFlow += (targetFlow - chute.currentFlow) * smooth;

    if (chute.currentFlow > chute.safeLimit) {
      chute.status = "OVERFLOW";
    } else if (chute.currentFlow < chute.targetMin) {
      chute.status = "LOW";
    } else if (chute.currentFlow > chute.targetMax) {
      chute.status = "HIGH";
    } else {
      chute.status = "BALANCED";
    }
  }

  function update(dt, throughput) {
    if (dynamicShift) {
      demandPhase += dt;
      const shift = Math.sin(demandPhase * 0.35) * 0.14;
      chutes[0].targetMin = Math.max(0.2, chutes[0].baseMin + shift);
      chutes[0].targetMax = Math.min(chutes[0].safeLimit - 0.08, chutes[0].baseMax + shift);
      chutes[1].targetMin = Math.max(0.2, chutes[1].baseMin - shift);
      chutes[1].targetMax = Math.min(chutes[1].safeLimit - 0.08, chutes[1].baseMax - shift);
    }

    const flowA = throughput * splitRatio;
    const flowB = throughput * (1 - splitRatio);

    evaluateChute(chutes[0], flowA, dt);
    evaluateChute(chutes[1], flowB, dt);

    const anyOverflow = chutes.some((c) => c.status === "OVERFLOW");
    if (anyOverflow) {
      overflowTimer += dt;
    } else {
      overflowTimer = Math.max(0, overflowTimer - dt * 1.5);
    }

    lastSignedDiff = chutes[0].currentFlow - chutes[1].currentFlow;
    lastImbalance = Math.abs(lastSignedDiff);
    const isUnstable = lastImbalance > IMBALANCE_THRESHOLD || anyOverflow;

    let penaltyTriggered = false;
    if (isUnstable) {
      unstableAccum += dt;
      if (unstableAccum >= 1.2) {
        unstableAccum -= 1.2;
        penaltyTriggered = true;
      }
    } else {
      unstableAccum = 0;
    }

    return {
      overflowed: overflowTimer >= OVERFLOW_GRACE_SECONDS,
      anyOverflow,
      overflowProgress: Math.min(1, overflowTimer / OVERFLOW_GRACE_SECONDS),
      imbalance: lastImbalance,
      isUnstable,
      penaltyTriggered,
    };
  }

  function isBalanced() {
    return chutes.every((c) => c.status === "BALANCED");
  }

  function drawChute(ctx, chute, width, height, time) {
    const cx = width - 86;
    const cy = height * chute.yFrac;
    const boxW = 132;
    const boxH = 74;
    const left = cx - boxW / 2;
    const top = cy - boxH / 2;

    ctx.save();

    // Incoming spillway stream from delta
    const streamAlpha = Math.min(0.85, 0.25 + chute.currentFlow * 0.45);
    ctx.strokeStyle =
      chute.status === "OVERFLOW"
        ? `rgba(248, 113, 113, ${streamAlpha})`
        : `rgba(56, 189, 248, ${streamAlpha})`;
    ctx.lineWidth = Math.max(4, Math.min(18, chute.currentFlow * 12));
    ctx.beginPath();
    ctx.moveTo(left - 56, cy);
    ctx.lineTo(left, cy);
    ctx.stroke();

    // Animated flow pulse in spillway
    ctx.save();
    ctx.setLineDash([8, 12]);
    ctx.lineDashOffset = -time * (40 + chute.currentFlow * 55);
    ctx.strokeStyle = "rgba(224, 242, 254, 0.65)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Chute housing
    ctx.fillStyle = "rgba(13, 20, 34, 0.9)";
    ctx.beginPath();
    ctx.roundRect(left, top, boxW, boxH, 10);
    ctx.fill();

    const borderColors = {
      BALANCED: "#34d399",
      LOW: "#38bdf8",
      HIGH: "#fbbf24",
      OVERFLOW: "#ef4444",
    };
    ctx.strokeStyle = borderColors[chute.status] || "#38bdf8";
    ctx.lineWidth = chute.status === "OVERFLOW" ? 2.2 : 1.5;
    ctx.stroke();

    // Header label & live flow value
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "700 10px ui-monospace, SFMono-Regular, monospace";
    ctx.textAlign = "left";
    ctx.fillText(dynamicShift ? `${chute.label} ~` : chute.label, left + 10, top + 17);

    ctx.fillStyle = borderColors[chute.status];
    ctx.textAlign = "right";
    ctx.fillText(`${chute.currentFlow.toFixed(2)}x`, left + boxW - 10, top + 17);

    // Gauge track
    const gaugeX = left + 10;
    const gaugeY = top + 28;
    const gaugeW = boxW - 20;
    const gaugeH = 12;
    const maxScale = 1.4;

    ctx.fillStyle = "rgba(30, 41, 59, 0.9)";
    ctx.beginPath();
    ctx.roundRect(gaugeX, gaugeY, gaugeW, gaugeH, 4);
    ctx.fill();

    // Target requirement band (green zone)
    const reqStart = (chute.targetMin / maxScale) * gaugeW;
    const reqEnd = (chute.targetMax / maxScale) * gaugeW;
    ctx.fillStyle = "rgba(52, 211, 153, 0.28)";
    ctx.fillRect(gaugeX + reqStart, gaugeY, Math.max(4, reqEnd - reqStart), gaugeH);

    // Current flow fill
    const fillW = Math.min(gaugeW, (chute.currentFlow / maxScale) * gaugeW);
    ctx.fillStyle = borderColors[chute.status];
    ctx.beginPath();
    ctx.roundRect(gaugeX, gaugeY, fillW, gaugeH, 4);
    ctx.fill();

    // Safe limit marker line
    const safeX = gaugeX + Math.min(gaugeW - 2, (chute.safeLimit / maxScale) * gaugeW);
    ctx.strokeStyle = "#f87171";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(safeX, gaugeY - 3);
    ctx.lineTo(safeX, gaugeY + gaugeH + 3);
    ctx.stroke();

    // Footer status & requirement range
    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 9px ui-monospace, SFMono-Regular, monospace";
    ctx.textAlign = "left";
    ctx.fillText(
      `REQ ${chute.targetMin.toFixed(2)}-${chute.targetMax.toFixed(2)}`,
      left + 10,
      top + 58
    );

    ctx.fillStyle = borderColors[chute.status];
    ctx.textAlign = "right";
    ctx.fillText(chute.status, left + boxW - 10, top + 58);

    ctx.restore();
  }

  function drawBalanceMeter(ctx, width, height) {
    const cx = width - 86;
    const cy = height * 0.5;
    const boxW = 132;
    const boxH = 44;
    const left = cx - boxW / 2;
    const top = cy - boxH / 2;
    const isUnstable = lastImbalance > IMBALANCE_THRESHOLD;

    ctx.save();

    ctx.fillStyle = "rgba(13, 20, 34, 0.9)";
    ctx.beginPath();
    ctx.roundRect(left, top, boxW, boxH, 8);
    ctx.fill();

    ctx.strokeStyle = isUnstable ? "#f87171" : "rgba(56, 189, 248, 0.45)";
    ctx.lineWidth = isUnstable ? 1.8 : 1.2;
    ctx.stroke();

    // Header
    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 9px ui-monospace, SFMono-Regular, monospace";
    ctx.textAlign = "left";
    ctx.fillText("BALANCE Δ", left + 8, top + 14);

    ctx.fillStyle = isUnstable ? "#fca5a5" : "#6ee7b7";
    ctx.textAlign = "right";
    ctx.fillText(
      isUnstable ? `UNSTABLE ${lastImbalance.toFixed(2)}` : `${lastImbalance.toFixed(2)} OK`,
      left + boxW - 8,
      top + 14
    );

    // Center-zero meter track
    const trackX = left + 12;
    const trackY = top + 25;
    const trackW = boxW - 24;
    const trackH = 8;

    ctx.fillStyle = "rgba(30, 41, 59, 0.95)";
    ctx.beginPath();
    ctx.roundRect(trackX, trackY, trackW, trackH, 4);
    ctx.fill();

    // Stable center band
    const safeFrac = Math.min(1, IMBALANCE_THRESHOLD / 0.7);
    const bandW = trackW * safeFrac;
    ctx.fillStyle = "rgba(52, 211, 153, 0.28)";
    ctx.fillRect(cx - bandW / 2, trackY, bandW, trackH);

    // Center tick
    ctx.strokeStyle = "rgba(226, 232, 240, 0.5)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, trackY - 2);
    ctx.lineTo(cx, trackY + trackH + 2);
    ctx.stroke();

    // Needle position (-0.7 .. +0.7 mapped to track)
    const norm = Math.max(-1, Math.min(1, lastSignedDiff / 0.7));
    const needleX = cx + norm * (trackW / 2 - 3);
    ctx.fillStyle = isUnstable ? "#ef4444" : "#38bdf8";
    ctx.beginPath();
    ctx.arc(needleX, trackY + trackH / 2, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function render(ctx, width, height, time) {
    for (const chute of chutes) {
      drawChute(ctx, chute, width, height, time);
    }

    drawBalanceMeter(ctx, width, height);

    if (overflowTimer > 0.05) {
      const pct = Math.min(1, overflowTimer / OVERFLOW_GRACE_SECONDS);
      ctx.save();
      ctx.fillStyle = "rgba(239, 68, 68, 0.9)";
      ctx.font = "700 12px ui-monospace, SFMono-Regular, monospace";
      ctx.textAlign = "center";
      ctx.fillText(
        `! SAFE LIMIT EXCEEDED — REDUCE FLOW OR REBALANCE (${Math.round(pct * 100)}%) !`,
        width / 2,
        74
      );
      ctx.restore();
    }
  }

  return {
    chutes,
    update,
    render,
    setSplitRatio,
    getSplitRatio,
    adjustSplit,
    isBalanced,
  };
}
