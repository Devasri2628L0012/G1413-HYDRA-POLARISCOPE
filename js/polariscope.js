/**
 * Interactive Polariscope Array with rotatable cross filters that control
 * the visibility of hidden photoelastic stress lines on transparent bridges.
 * Supports smooth clockwise (CW) and counter-clockwise (CCW) rotation
 * via keyboard and mouse with directional visual feedback.
 */
function createPolariscopeArray(level = 1) {
  const presets = [
    { bridgeIndex: 0, targetDeg: 35, startDeg: 0, pattern: "SIMPLE_BEAM" },
    { bridgeIndex: 1, targetDeg: 70, startDeg: 25, pattern: "TORSION_HELIX" },
    { bridgeIndex: 2, targetDeg: 20, startDeg: 65, pattern: "ARCH_COMPRESSION" },
    { bridgeIndex: 3, targetDeg: 55, startDeg: 10, pattern: "NODAL_FRACTURE" },
  ];

  const isTutorial = level === 1;
  const activeCount = isTutorial ? 1 : Math.min(presets.length, level);
  const units = presets.slice(0, activeCount).map((preset, idx) => {
    const startRad = (preset.startDeg * Math.PI) / 180;
    return {
      id: idx + 1,
      bridgeIndex: preset.bridgeIndex,
      pattern: isTutorial ? "SIMPLE_BEAM" : idx === 0 ? "SHEAR_LATTICE" : preset.pattern,
      filterAngle: startRad,
      targetFilterAngle: startRad,
      targetAngle: (preset.targetDeg * Math.PI) / 180,
      visibility: 0,
      displayVisibility: 0,
      locked: false,
      justLocked: false,
      rotationDir: 0, // -1 = CCW, +1 = CW
      feedbackGlow: 0,
      driftSpeed: level >= 3 ? (idx % 2 === 0 ? 0.055 : -0.055) : 0,
    };
  });

  let selectedIndex = 0;
  let draggingIndex = -1;
  const UNIT_RADIUS = 30;

  function normalizeDelta(angle) {
    let a = angle;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function computeVisibility(angle, targetAngle) {
    const delta = angle - targetAngle;
    const raw = Math.cos(2 * delta);
    return Math.pow(raw, 2);
  }

  function updateUnitTargets() {
    for (const unit of units) {
      const wasLocked = unit.locked;
      unit.visibility = computeVisibility(unit.targetFilterAngle, unit.targetAngle);
      unit.locked = unit.visibility >= 0.92;
      if (!wasLocked && unit.locked) {
        unit.justLocked = true;
      }
    }
  }

  updateUnitTargets();
  for (const unit of units) {
    unit.displayVisibility = unit.visibility;
  }

  function getUnitPosition(bridge, width, height) {
    const offsetX = bridge.x < width / 2 ? -78 : 78;
    const x = Math.max(UNIT_RADIUS + 18, Math.min(width - UNIT_RADIUS - 18, bridge.x + offsetX));
    const y = Math.max(UNIT_RADIUS + 64, Math.min(height - UNIT_RADIUS - 48, bridge.y));
    return { x, y };
  }

  function findUnitAt(px, py, bridges, width, height) {
    for (let i = 0; i < units.length; i += 1) {
      const bridge = bridges[units[i].bridgeIndex];
      if (!bridge) continue;
      const pos = getUnitPosition(bridge, width, height);
      if (Math.hypot(px - pos.x, py - pos.y) <= UNIT_RADIUS + 12) {
        return i;
      }
    }
    return -1;
  }

  function applyAngleDelta(unit, delta) {
    if (Math.abs(delta) < 0.0005) return;
    unit.targetFilterAngle += delta;
    unit.rotationDir = delta > 0 ? 1 : -1;
    unit.feedbackGlow = 1;
    updateUnitTargets();
  }

  function setTargetFromPointer(unit, px, py, pos) {
    const pointerAngle = Math.atan2(py - pos.y, px - pos.x);
    const diff = normalizeDelta(pointerAngle - unit.targetFilterAngle);
    applyAngleDelta(unit, diff);
  }

  function handlePointerDown(px, py, bridges, width, height) {
    const hit = findUnitAt(px, py, bridges, width, height);
    if (hit !== -1) {
      selectedIndex = hit;
      draggingIndex = hit;
      const bridge = bridges[units[hit].bridgeIndex];
      const pos = getUnitPosition(bridge, width, height);
      setTargetFromPointer(units[hit], px, py, pos);
      return true;
    }
    return false;
  }

  function handlePointerMove(px, py, bridges, width, height) {
    if (draggingIndex === -1) return false;
    const unit = units[draggingIndex];
    const bridge = bridges[unit.bridgeIndex];
    if (!bridge) return false;
    const pos = getUnitPosition(bridge, width, height);
    setTargetFromPointer(unit, px, py, pos);
    return true;
  }

  function handlePointerUp() {
    const wasDragging = draggingIndex !== -1;
    draggingIndex = -1;
    return wasDragging;
  }

  function handleWheel(px, py, deltaY, bridges, width, height) {
    const hit = findUnitAt(px, py, bridges, width, height);
    const targetIdx = hit !== -1 ? hit : selectedIndex;
    if (hit !== -1) selectedIndex = hit;
    // Wheel down -> clockwise (+), Wheel up -> counter-clockwise (-)
    const step = Math.sign(deltaY) * 0.14;
    applyAngleDelta(units[targetIdx], step);
  }

  function rotateSelected(deltaRadians) {
    applyAngleDelta(units[selectedIndex], deltaRadians);
  }

  function selectNext() {
    selectedIndex = (selectedIndex + 1) % units.length;
  }

  function selectByIndex(index) {
    if (index >= 0 && index < units.length) {
      selectedIndex = index;
    }
  }

  function update(dt) {
    const smoothFactor = 1 - Math.exp(-16 * dt);
    const fadeFactor = Math.max(0, dt * 2.8);
    let newlyLockedCount = 0;

    for (let i = 0; i < units.length; i += 1) {
      const unit = units[i];
      if (unit.driftSpeed !== 0 && i !== draggingIndex) {
        unit.targetFilterAngle += unit.driftSpeed * dt;
      }
      unit.filterAngle += (unit.targetFilterAngle - unit.filterAngle) * smoothFactor;
      const liveVis = computeVisibility(unit.filterAngle, unit.targetAngle);
      unit.displayVisibility += (liveVis - unit.displayVisibility) * smoothFactor;
      unit.feedbackGlow = Math.max(0, unit.feedbackGlow - fadeFactor);

      unit.visibility = computeVisibility(unit.targetFilterAngle, unit.targetAngle);
      const wasLocked = unit.locked;
      unit.locked = unit.visibility >= 0.92;
      if (!wasLocked && unit.locked) {
        unit.justLocked = true;
      }

      if (unit.justLocked && unit.displayVisibility >= 0.88) {
        unit.justLocked = false;
        newlyLockedCount += 1;
      }
    }

    return newlyLockedCount;
  }

  function isAllAligned() {
    return units.every((u) => u.locked && u.displayVisibility >= 0.9);
  }

  function drawHiddenStressPattern(ctx, bridge, unit, time) {
    const visibility = unit.displayVisibility;
    if (visibility <= 0.05) return;

    const isHighlighted = unit.locked && visibility >= 0.88;
    const pulse = isHighlighted ? 0.85 + Math.sin(time * 5) * 0.15 : 1;

    ctx.save();
    ctx.translate(bridge.x, bridge.y);
    ctx.rotate(bridge.angle);
    ctx.globalAlpha = Math.min(1, visibility * pulse);

    const halfL = bridge.length / 2 - 4;
    const halfW = bridge.bridgeWidth / 2 - 2;

    if (isHighlighted) {
      // Luminous highlight aura around the bridge deck when aligned
      ctx.shadowColor = "rgba(52, 211, 153, 0.85)";
      ctx.shadowBlur = 12;
      ctx.strokeStyle = "rgba(110, 231, 183, 0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-halfL - 2, -halfW - 1, (halfL + 2) * 2, (halfW + 1) * 2, 5);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    if (unit.pattern === "SIMPLE_BEAM") {
      // Calm, simple single-axis stress line + 2 clean endpoint nodes
      ctx.strokeStyle = isHighlighted ? "#6ee7b7" : "rgba(56, 189, 248, 0.92)";
      ctx.lineWidth = isHighlighted ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.moveTo(-halfL, 0);
      ctx.lineTo(halfL, 0);
      ctx.stroke();

      for (const nx of [-halfL * 0.55, halfL * 0.55]) {
        ctx.fillStyle = isHighlighted ? "#6ee7b7" : "#7dd3fc";
        ctx.beginPath();
        ctx.arc(nx, 0, isHighlighted ? 4 : 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (unit.pattern === "SHEAR_LATTICE") {
      // Crisscrossing photoelastic shear bands
      const cols = 4;
      const stepX = (halfL * 2) / cols;
      ctx.lineWidth = isHighlighted ? 1.8 : 1.3;
      for (let i = 0; i < cols; i += 1) {
        const x1 = -halfL + i * stepX;
        const x2 = x1 + stepX;
        ctx.strokeStyle = isHighlighted ? "#6ee7b7" : "rgba(56, 189, 248, 0.9)";
        ctx.beginPath();
        ctx.moveTo(x1, -halfW);
        ctx.lineTo(x2, halfW);
        ctx.moveTo(x1, halfW);
        ctx.lineTo(x2, -halfW);
        ctx.stroke();
      }
    } else if (unit.pattern === "TORSION_HELIX") {
      // Dual intertwined torsion waves
      const colors = isHighlighted
        ? ["#6ee7b7", "#fbbf24"]
        : ["rgba(56, 189, 248, 0.9)", "rgba(244, 114, 182, 0.9)"];
      for (let p = 0; p < 2; p += 1) {
        ctx.strokeStyle = colors[p];
        ctx.lineWidth = isHighlighted ? 1.9 : 1.4;
        ctx.beginPath();
        for (let x = -halfL; x <= halfL; x += 4) {
          const t = (x + halfL) / (halfL * 2);
          const y = Math.sin(t * Math.PI * 3 + p * Math.PI + time * 2.5) * halfW * 0.78;
          if (x === -halfL) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else if (unit.pattern === "ARCH_COMPRESSION") {
      // Symmetric load-bearing compression arches
      ctx.strokeStyle = isHighlighted ? "#fde047" : "rgba(251, 191, 36, 0.9)";
      ctx.lineWidth = isHighlighted ? 1.9 : 1.4;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(-halfL, dir * halfW * 0.8);
        ctx.quadraticCurveTo(0, -dir * halfW * 0.65, halfL, dir * halfW * 0.8);
        ctx.stroke();
      }
      ctx.fillStyle = isHighlighted ? "#6ee7b7" : "#38bdf8";
      ctx.beginPath();
      ctx.arc(0, 0, isHighlighted ? 4 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // NODAL_FRACTURE: radiating stress fissures & interference rings
      const nodes = [-halfL * 0.55, 0, halfL * 0.55];
      for (const nx of nodes) {
        ctx.strokeStyle = isHighlighted ? "#6ee7b7" : "rgba(244, 114, 182, 0.9)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(nx, 0, 3 + visibility * 5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = isHighlighted ? "#fde047" : "rgba(56, 189, 248, 0.85)";
        ctx.beginPath();
        ctx.moveTo(nx - 6, -halfW * 0.75);
        ctx.lineTo(nx + 6, halfW * 0.75);
        ctx.moveTo(nx + 6, -halfW * 0.75);
        ctx.lineTo(nx - 6, halfW * 0.75);
        ctx.stroke();
      }
    }

    if (level >= 4) {
      // Compound multi-harmonic photoelastic interference lines for final challenge
      ctx.strokeStyle = isHighlighted ? "rgba(253, 224, 71, 0.9)" : "rgba(167, 139, 250, 0.75)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let x = -halfL; x <= halfL; x += 5) {
        const t = (x + halfL) / (halfL * 2);
        const y = Math.sin(t * Math.PI * 5 - time * 3.5) * halfW * 0.45;
        if (x === -halfL) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawRotationFeedbackArc(ctx, unit) {
    if (unit.feedbackGlow <= 0.02 || unit.rotationDir === 0) return;

    const arcRadius = UNIT_RADIUS + 7;
    const isCW = unit.rotationDir > 0;
    const startAngle = unit.filterAngle - (isCW ? 0.75 : -0.75);
    const endAngle = unit.filterAngle;

    ctx.save();
    ctx.globalAlpha = unit.feedbackGlow * 0.9;
    ctx.strokeStyle = isCW ? "#38bdf8" : "#a78bfa";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, arcRadius, startAngle, endAngle, !isCW);
    ctx.stroke();

    // Directional arrowhead at endAngle
    const tipX = Math.cos(endAngle) * arcRadius;
    const tipY = Math.sin(endAngle) * arcRadius;
    const tangent = endAngle + (isCW ? Math.PI / 2 : -Math.PI / 2);

    ctx.fillStyle = isCW ? "#38bdf8" : "#a78bfa";
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - Math.cos(tangent - 0.45) * 6, tipY - Math.sin(tangent - 0.45) * 6);
    ctx.lineTo(tipX - Math.cos(tangent + 0.45) * 6, tipY - Math.sin(tangent + 0.45) * 6);
    ctx.closePath();
    ctx.fill();
    if (level >= 4) {
      // Compound multi-harmonic photoelastic interference lines for final challenge
      ctx.strokeStyle = isHighlighted ? "rgba(253, 224, 71, 0.9)" : "rgba(167, 139, 250, 0.75)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let x = -halfL; x <= halfL; x += 5) {
        const t = (x + halfL) / (halfL * 2);
        const y = Math.sin(t * Math.PI * 5 - time * 3.5) * halfW * 0.45;
        if (x === -halfL) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawPolariscopeUnit(ctx, unit, pos, bridge, isSelected, time) {
    ctx.save();

    // Optical link beam from polariscope to bridge
    ctx.strokeStyle = unit.locked
      ? "rgba(52, 211, 153, 0.65)"
      : `rgba(56, 189, 248, ${0.2 + unit.displayVisibility * 0.5})`;
    ctx.lineWidth = isSelected ? 2 : 1.25;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineTo(bridge.x, bridge.y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.translate(pos.x, pos.y);

    // Subtle selection halo
    if (isSelected) {
      ctx.strokeStyle = "rgba(125, 211, 252, 0.25)";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, UNIT_RADIUS + 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Smooth CW/CCW rotation arc feedback
    drawRotationFeedbackArc(ctx, unit);

    // Tutorial target-angle guide arc on the single polariscope
    if (isTutorial && !unit.locked) {
      const pulseGuide = 0.35 + Math.sin(time * 3.5) * 0.2;
      ctx.save();
      ctx.rotate(unit.targetAngle);
      ctx.strokeStyle = `rgba(52, 211, 153, ${pulseGuide})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(-UNIT_RADIUS + 4, 0);
      ctx.lineTo(UNIT_RADIUS - 4, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Outer housing bezel
    ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
    ctx.beginPath();
    ctx.arc(0, 0, UNIT_RADIUS, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = unit.locked
      ? "#34d399"
      : isSelected
        ? "#7dd3fc"
        : "rgba(56, 189, 248, 0.45)";
    ctx.lineWidth = isSelected ? 2.5 : 1.5;
    ctx.stroke();

    // Rotatable cross filter (orthogonal polarizer blades)
    ctx.save();
    ctx.rotate(unit.filterAngle);

    ctx.strokeStyle = unit.locked ? "#6ee7b7" : "#38bdf8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-UNIT_RADIUS + 5, 0);
    ctx.lineTo(UNIT_RADIUS - 5, 0);
    ctx.moveTo(0, -UNIT_RADIUS + 5);
    ctx.lineTo(0, UNIT_RADIUS - 5);
    ctx.stroke();

    // Filter grip handle
    ctx.fillStyle = isSelected ? "#f8fafc" : "#7dd3fc";
    ctx.beginPath();
    ctx.arc(UNIT_RADIUS - 5, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Readout badge below unit with CW/CCW indicator when active
    const pct = Math.round(unit.displayVisibility * 100);
    const dirTag =
      unit.feedbackGlow > 0.15 ? (unit.rotationDir > 0 ? " ↻" : " ↺") : "";
    ctx.fillStyle = unit.locked ? "#6ee7b7" : "#cbd5e1";
    ctx.font = "600 10px ui-monospace, SFMono-Regular, monospace";
    ctx.textAlign = "center";
    ctx.fillText(`F${unit.id} ${pct}%${dirTag}`, 0, UNIT_RADIUS + 15);

    if (level >= 4) {
      // Compound multi-harmonic photoelastic interference lines for final challenge
      ctx.strokeStyle = isHighlighted ? "rgba(253, 224, 71, 0.9)" : "rgba(167, 139, 250, 0.75)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let x = -halfL; x <= halfL; x += 5) {
        const t = (x + halfL) / (halfL * 2);
        const y = Math.sin(t * Math.PI * 5 - time * 3.5) * halfW * 0.45;
        if (x === -halfL) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  function render(ctx, bridges, width, height, time) {
    for (let i = 0; i < units.length; i += 1) {
      const unit = units[i];
      const bridge = bridges[unit.bridgeIndex];
      if (!bridge) continue;

      drawHiddenStressPattern(ctx, bridge, unit, time);
      const pos = getUnitPosition(bridge, width, height);
      drawPolariscopeUnit(ctx, unit, pos, bridge, i === selectedIndex, time);
    }
  }

  return {
    units,
    update,
    render,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleWheel,
    rotateSelected,
    selectNext,
    selectByIndex,
    isAllAligned,
  };
}
