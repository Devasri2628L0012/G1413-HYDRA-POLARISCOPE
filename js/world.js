/**
 * Reusable HTML5 Canvas renderer for braided delta canals, interconnected waterways,
 * transparent glass bridges, and a decorative futuristic polariscope structure.
 */
function createDeltaWorldRenderer(initialFlow = {}) {
  const flowConfig = {
    throughput: typeof initialFlow.throughput === "number" ? initialFlow.throughput : 1.0,
    turbulence: typeof initialFlow.turbulence === "number" ? initialFlow.turbulence : 1.0,
    splitLanes: Boolean(initialFlow.splitLanes),
    interconnectedBoost: Boolean(initialFlow.interconnectedBoost),
    siltEnabled: Boolean(initialFlow.siltEnabled),
    restrictedSection: Boolean(initialFlow.restrictedSection),
    unstableFlow: Boolean(initialFlow.unstableFlow),
    floodgatesEnabled: Boolean(initialFlow.floodgatesEnabled),
    baseParticleSpeed: 0.14,
  };

  let flowPhase = 0;

  const floodgates = [
    { id: 1, canalIndex: 0, xFrac: 0.44, freq: 0.55, phase: 0.0, silted: false, siltTimer: 0, cooldown: 5.5, flushFlash: 0 },
    { id: 2, canalIndex: 2, xFrac: 0.52, freq: 0.7, phase: 2.1, silted: false, siltTimer: 0, cooldown: 9.0, flushFlash: 0 },
  ];

  const canalDefs = [
    { offsetY: -0.26, amp: 0.065, freq: 2.1, phase: 0.0, width: 28, speed: 46, flowRate: 0.9, particles: 9 },
    { offsetY: -0.09, amp: 0.08, freq: 1.7, phase: 1.4, width: 34, speed: 58, flowRate: 1.2, particles: 12 },
    { offsetY: 0.09, amp: 0.08, freq: 1.9, phase: 2.8, width: 34, speed: 52, flowRate: 1.1, particles: 12 },
    { offsetY: 0.26, amp: 0.065, freq: 2.2, phase: 4.1, width: 26, speed: 44, flowRate: 0.85, particles: 9 },
  ];

  // Physics-driven water particles for collision detection
  const waterParticles = [];
  const PARTICLES_PER_CANAL = 14;
  for (let c = 0; c < canalDefs.length; c += 1) {
    for (let i = 0; i < PARTICLES_PER_CANAL; i += 1) {
      waterParticles.push({
        canalIndex: c,
        xFrac: i / PARTICLES_PER_CANAL,
        x: 0,
        y: 0,
        vx: 0,
        vy: (Math.random() - 0.5) * 18,
        radius: 2.6,
        ripple: 0,
        initialized: false,
      });
    }
  }

  const siltBlockages = [
    { canalIndex: 0, phaseOffset: 0.1, speed: 0.09, length: 42 },
    { canalIndex: 1, phaseOffset: 0.55, speed: 0.12, length: 48 },
    { canalIndex: 2, phaseOffset: 0.3, speed: 0.1, length: 44 },
    { canalIndex: 3, phaseOffset: 0.78, speed: 0.08, length: 40 },
  ];

  function setThroughput(value) {
    flowConfig.throughput = Math.max(0.2, Math.min(2.5, Number(value)));
  }

  function getThroughput() {
    return flowConfig.throughput;
  }

  function setFlowConfig(partial = {}) {
    if (typeof partial.throughput === "number") setThroughput(partial.throughput);
    if (typeof partial.turbulence === "number") {
      flowConfig.turbulence = Math.max(0.2, Math.min(2.5, partial.turbulence));
    }
    if (typeof partial.splitLanes === "boolean") {
      flowConfig.splitLanes = partial.splitLanes;
    }
    if (typeof partial.interconnectedBoost === "boolean") {
      flowConfig.interconnectedBoost = partial.interconnectedBoost;
    }
    if (typeof partial.siltEnabled === "boolean") {
      flowConfig.siltEnabled = partial.siltEnabled;
    }
    if (typeof partial.restrictedSection === "boolean") {
      flowConfig.restrictedSection = partial.restrictedSection;
    }
    if (typeof partial.unstableFlow === "boolean") {
      flowConfig.unstableFlow = partial.unstableFlow;
    }
    if (typeof partial.floodgatesEnabled === "boolean") {
      flowConfig.floodgatesEnabled = partial.floodgatesEnabled;
    }
  }

  function getFloodgateOpenness(gate, phase) {
    if (gate.silted) return 0.2;
    return 0.5 + 0.45 * Math.sin(phase * gate.freq + gate.phase);
  }

  function hasSiltedGate() {
    return flowConfig.floodgatesEnabled && floodgates.some((g) => g.silted);
  }

  function handlePointerDown(px, py, width, height) {
    if (!flowConfig.floodgatesEnabled) return false;
    for (const gate of floodgates) {
      const canal = canalDefs[gate.canalIndex];
      const gx = width * gate.xFrac;
      const gy = getCanalY(canal, gx, width, height, flowPhase);
      if (Math.hypot(px - gx, py - gy) <= 28) {
        if (gate.silted) {
          gate.silted = false;
          gate.siltTimer = 0;
          gate.cooldown = 10 + gate.id * 2;
          gate.flushFlash = 1;
          return true;
        }
      }
    }
    return false;
  }

  function getEffectiveThroughput() {
    let effective = flowConfig.throughput;
    if (flowConfig.unstableFlow) {
      const surge =
        1 +
        0.16 * Math.sin(flowPhase * 1.45) +
        0.08 * Math.cos(flowPhase * 3.1);
      effective *= surge;
    }
    if (flowConfig.floodgatesEnabled) {
      const avgOpen =
        floodgates.reduce((sum, g) => sum + getFloodgateOpenness(g, flowPhase), 0) /
        floodgates.length;
      effective *= 0.75 + avgOpen * 0.45;
    }
    return Math.max(0.2, effective);
  }

  function getFlowConfig() {
    return { ...flowConfig };
  }

  function updateParticles(dt, width, height) {
    if (!width || !height) return;
    const tp = flowConfig.throughput;

    for (const p of waterParticles) {
      const canal = canalDefs[p.canalIndex];
      if (!p.initialized) {
        p.x = p.xFrac * width;
        p.y = getCanalY(canal, p.x, width, height, flowPhase);
        p.vx = canal.speed * 1.6 * tp;
        p.initialized = true;
      }

      // Advance particle along canal flow
      const targetVx = canal.speed * 1.75 * canal.flowRate * tp;
      p.vx += (targetVx - p.vx) * Math.min(1, dt * 4);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.ripple = Math.max(0, p.ripple - dt * 2.5);

      // Wrap around screen horizontally
      if (p.x > width + 20) {
        p.x = -16;
        p.y = getCanalY(canal, p.x, width, height, flowPhase) + (Math.random() - 0.5) * canal.width * 0.4;
        p.vy = (Math.random() - 0.5) * 16;
      } else if (p.x < -24) {
        p.x = -16;
        p.vx = Math.abs(targetVx);
      }

      // 1. Canal boundary collision detection (including restricted bottleneck)
      const yCenter = getCanalY(canal, p.x, width, height, flowPhase);
      const inRestricted =
        flowConfig.restrictedSection &&
        Math.abs(p.x - width * 0.58) <= Math.max(38, width * 0.045);
      const halfW = canal.width * (inRestricted ? 0.28 : 0.44);

      if (p.y - p.radius < yCenter - halfW) {
        p.y = yCenter - halfW + p.radius;
        p.vy = Math.abs(p.vy) * 0.7 + 10;
        p.ripple = 1;
      } else if (p.y + p.radius > yCenter + halfW) {
        p.y = yCenter + halfW - p.radius;
        p.vy = -Math.abs(p.vy) * 0.7 - 10;
        p.ripple = 1;
      }

      // 2. Floodgate collision detection
      if (flowConfig.floodgatesEnabled) {
        for (const gate of floodgates) {
          if (gate.canalIndex !== p.canalIndex) continue;
          const gx = width * gate.xFrac;
          const gy = getCanalY(canal, gx, width, height, flowPhase);
          const openness = getFloodgateOpenness(gate, flowPhase);
          const gap = canal.width * 0.48 * openness;

          if (Math.abs(p.x - gx) < 8 + p.radius && Math.abs(p.y - gy) > gap - p.radius) {
            // Deflect off closed gate leaf toward center gap
            p.x = gx - (8 + p.radius);
            p.vx = -Math.abs(p.vx) * 0.35;
            p.vy += p.y > gy ? -45 : 45;
            p.ripple = 1;
          }
        }
      }

      // 3. Environment obstacle collision: Moving silt blockages
      if (flowConfig.siltEnabled) {
        for (const silt of siltBlockages) {
          if (silt.canalIndex !== p.canalIndex) continue;
          const u = (flowPhase * silt.speed + silt.phaseOffset) % 1;
          const sx = -30 + u * (width + 60);
          const sy = getCanalY(canal, sx, width, height, flowPhase);
          const halfSiltL = silt.length * 0.5 + p.radius;
          const halfSiltH = canal.width * 0.34 + p.radius;

          if (Math.abs(p.x - sx) < halfSiltL && Math.abs(p.y - sy) < halfSiltH) {
            p.vy += p.y >= sy ? 55 : -55;
            p.vx *= 0.65;
            p.ripple = 1;
          }
        }
      }

      // 4. Environment obstacle collision: Central polariscope pier
      const cx = width / 2;
      const cy = height / 2;
      const pierRadius = Math.min(width, height) * 0.075;
      const dx = p.x - cx;
      const dy = p.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > 0 && dist < pierRadius + p.radius) {
        const nx = dx / dist;
        const ny = dy / dist;
        p.x = cx + nx * (pierRadius + p.radius + 1);
        p.y = cy + ny * (pierRadius + p.radius + 1);
        p.vx += nx * 40;
        p.vy += ny * 40;
        p.ripple = 1;
      }
    }
  }

  function reset() {
    flowPhase = 0;
    for (const gate of floodgates) {
      gate.silted = false;
      gate.siltTimer = 0;
      gate.flushFlash = 0;
      gate.cooldown = gate.id === 1 ? 5.5 : 9.0;
    }
    for (const p of waterParticles) {
      p.initialized = false;
      p.ripple = 0;
      p.vy = (Math.random() - 0.5) * 18;
    }
  }

  function update(dt, width = 0, height = 0) {
    flowPhase += dt * flowConfig.throughput;
    let newlySiltedCount = 0;

    if (flowConfig.floodgatesEnabled) {
      for (const gate of floodgates) {
        gate.flushFlash = Math.max(0, gate.flushFlash - dt * 2.5);
        if (gate.silted) {
          gate.siltTimer -= dt;
          if (gate.siltTimer <= 0) {
            gate.silted = false;
            gate.cooldown = 8 + gate.id * 2;
          }
        } else {
          gate.cooldown -= dt;
          if (gate.cooldown <= 0) {
            gate.silted = true;
            gate.siltTimer = 9.0; // Temporarily restricts flow for 9s unless flushed
            newlySiltedCount += 1;
          }
        }
      }
    }

    updateParticles(dt, width, height);
    return newlySiltedCount;
  }

  function getCanalY(canal, x, width, height, phase) {
    const t = x / Math.max(width, 1);
    const base = height * (0.5 + canal.offsetY);
    const wave =
      Math.sin(t * Math.PI * canal.freq + canal.phase + phase * 0.25 * flowConfig.turbulence) *
      height *
      canal.amp;
    const secondary =
      Math.cos(t * Math.PI * (canal.freq * 1.6) - canal.phase) *
      height *
      (canal.amp * 0.35);
    return base + wave + secondary;
  }

  function evalQuadBezier(p0, p1, p2, t) {
    const inv = 1 - t;
    return {
      x: inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x,
      y: inv * inv * p0.y + 2 * inv * t * p1.y + t * t * p2.y,
    };
  }

  function drawBraidedCanals(ctx, width, height, phase) {
    const step = 18;
    const tpNorm = Math.min(1, flowConfig.throughput / 2.5);

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Interconnected cross-link waterways between adjacent braided canals
    const linkXFractions = flowConfig.interconnectedBoost
      ? [0.16, 0.28, 0.4, 0.54, 0.68, 0.82]
      : [0.22, 0.38, 0.62, 0.78];
    for (let i = 0; i < canalDefs.length - 1; i += 1) {
      const cA = canalDefs[i];
      const cB = canalDefs[i + 1];
      for (let j = 0; j < linkXFractions.length; j += 1) {
        if (!flowConfig.interconnectedBoost && (i + j) % 2 !== 0) continue;
        const x1 = width * linkXFractions[j];
        const x2 = x1 + width * 0.06 * (i % 2 === 0 ? 1 : -1);
        const y1 = getCanalY(cA, x1, width, height, phase);
        const y2 = getCanalY(cB, x2, width, height, phase);
        const cx = (x1 + x2) / 2 + 16;
        const cy = (y1 + y2) / 2;

        // Canal bed
        ctx.strokeStyle = "rgba(8, 47, 73, 0.75)";
        ctx.lineWidth = 18;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(cx, cy, x2, y2);
        ctx.stroke();

        // Glowing water core scaled by throughput
        ctx.strokeStyle = `rgba(14, 165, 233, ${0.2 + tpNorm * 0.28})`;
        ctx.lineWidth = 10;
        ctx.stroke();

        // Animated water packets moving through the cross-link canal
        const linkParticles = 3;
        for (let p = 0; p < linkParticles; p += 1) {
          const t = (phase * 0.45 + p / linkParticles + (i + j) * 0.17) % 1;
          const pt = evalQuadBezier({ x: x1, y: y1 }, { x: cx, y: cy }, { x: x2, y: y2 }, t);
          ctx.fillStyle = `rgba(165, 243, 252, ${0.4 + tpNorm * 0.45})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 2.2 + tpNorm * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Main braided delta canals
    for (let c = 0; c < canalDefs.length; c += 1) {
      const canal = canalDefs[c];
      ctx.beginPath();
      for (let x = -20; x <= width + 20; x += step) {
        const y = getCanalY(canal, x, width, height, phase);
        if (x === -20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      // Outer bank glow
      ctx.strokeStyle = "rgba(6, 78, 99, 0.45)";
      ctx.lineWidth = canal.width + 10;
      ctx.stroke();

      // Deep water channel
      ctx.strokeStyle = "rgba(8, 51, 68, 0.88)";
      ctx.lineWidth = canal.width;
      ctx.stroke();

      // Luminous current stream
      ctx.strokeStyle = `rgba(34, 211, 238, ${0.18 + tpNorm * 0.26})`;
      ctx.lineWidth = canal.width * 0.45;
      ctx.stroke();

      // Animated flow dashes
      ctx.save();
      ctx.setLineDash([14, 28]);
      ctx.lineDashOffset = -phase * canal.speed;
      ctx.strokeStyle = `rgba(165, 243, 252, ${0.28 + tpNorm * 0.35})`;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Split canal lane divider (dual parallel lanes when enabled)
      if (flowConfig.splitLanes) {
        ctx.save();
        ctx.setLineDash([10, 10]);
        ctx.strokeStyle = "rgba(15, 23, 42, 0.85)";
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }

      // Render physics-driven water particles & collision ripples
      for (const p of waterParticles) {
        if (p.canalIndex !== c || !p.initialized) continue;
        ctx.fillStyle =
          p.ripple > 0.2
            ? `rgba(253, 224, 71, ${0.45 + p.ripple * 0.5})`
            : `rgba(186, 230, 253, ${0.45 + tpNorm * 0.45})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius + tpNorm * 1.1, 0, Math.PI * 2);
        ctx.fill();

        if (p.ripple > 0.15) {
          ctx.strokeStyle = `rgba(125, 211, 252, ${p.ripple * 0.65})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius + (1 - p.ripple) * 7, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // Restricted canal bottleneck section
    if (flowConfig.restrictedSection) {
      const rx = width * 0.58;
      const rw = Math.max(76, width * 0.09);
      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      ctx.strokeStyle = "rgba(251, 191, 36, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(rx - rw / 2, height * 0.16, rw, height * 0.68);
      ctx.setLineDash([]);

      ctx.fillStyle = "rgba(251, 191, 36, 0.85)";
      ctx.font = "700 9px ui-monospace, SFMono-Regular, monospace";
      ctx.textAlign = "center";
      ctx.fillText("RESTRICTED CANAL SECTION", rx, height * 0.16 - 6);
      ctx.restore();
    }

    // Moving silt blockages drifting along canals
    if (flowConfig.siltEnabled) {
      for (const silt of siltBlockages) {
        const canal = canalDefs[silt.canalIndex];
        const u = (phase * silt.speed + silt.phaseOffset) % 1;
        const sx = -30 + u * (width + 60);
        const sy = getCanalY(canal, sx, width, height, phase);
        const syNext = getCanalY(canal, sx + 12, width, height, phase);
        const slopeAngle = Math.atan2(syNext - sy, 12);

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(slopeAngle);
        ctx.fillStyle = "rgba(146, 64, 14, 0.88)";
        ctx.strokeStyle = "rgba(245, 158, 11, 0.7)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-silt.length / 2, -canal.width * 0.34, silt.length, canal.width * 0.68, 7);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Dynamic floodgates across canals
    if (flowConfig.floodgatesEnabled) {
      for (const gate of floodgates) {
        const canal = canalDefs[gate.canalIndex];
        const gx = width * gate.xFrac;
        const gy = getCanalY(canal, gx, width, height, phase);
        const openness = getFloodgateOpenness(gate, phase);
        const gap = canal.width * 0.48 * openness;

        ctx.save();
        ctx.translate(gx, gy);

        // Gate pylons
        ctx.fillStyle = gate.silted ? "rgba(120, 53, 15, 0.95)" : "rgba(15, 23, 42, 0.92)";
        ctx.strokeStyle = gate.silted
          ? "#f59e0b"
          : gate.flushFlash > 0.1
            ? "#34d399"
            : openness < 0.35
              ? "#f87171"
              : "#38bdf8";
        ctx.lineWidth = gate.silted ? 2 : 1.5;

        // Upper & lower sliding gate leaves
        const leafH = Math.max(4, canal.width * 0.55 - gap);
        ctx.fillRect(-7, -canal.width * 0.65, 14, leafH);
        ctx.strokeRect(-7, -canal.width * 0.65, 14, leafH);

        ctx.fillRect(-7, gap, 14, leafH);
        ctx.strokeRect(-7, gap, 14, leafH);

        // Status indicator dot
        ctx.fillStyle = gate.silted
          ? "#f59e0b"
          : openness < 0.35
            ? "#ef4444"
            : openness > 0.7
              ? "#34d399"
              : "#fbbf24";
        ctx.beginPath();
        ctx.arc(0, -canal.width * 0.85, 3.5, 0, Math.PI * 2);
        ctx.fill();

        if (gate.silted) {
          ctx.fillStyle = "#fde047";
          ctx.font = "700 9px ui-monospace, SFMono-Regular, monospace";
          ctx.textAlign = "center";
          ctx.fillText("SILTED LOCK (CLICK)", 0, canal.width * 0.95 + 8);
        } else if (gate.flushFlash > 0.1) {
          ctx.fillStyle = "#6ee7b7";
          ctx.font = "700 9px ui-monospace, SFMono-Regular, monospace";
          ctx.textAlign = "center";
          ctx.fillText("FLUSHED", 0, canal.width * 0.95 + 8);
        }

        ctx.restore();
      }
    }

    ctx.restore();
  }

  function drawTransparentBridge(ctx, x, y, length, angle, bridgeWidth = 24) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const halfL = length / 2;
    const halfW = bridgeWidth / 2;

    // Subtle shadow on water beneath bridge
    ctx.fillStyle = "rgba(2, 6, 23, 0.35)";
    ctx.fillRect(-halfL + 4, -halfW + 6, length, bridgeWidth);

    // Translucent glass deck
    const grad = ctx.createLinearGradient(0, -halfW, 0, halfW);
    grad.addColorStop(0, "rgba(186, 230, 253, 0.28)");
    grad.addColorStop(0.5, "rgba(56, 189, 248, 0.12)");
    grad.addColorStop(1, "rgba(186, 230, 253, 0.28)");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(-halfL, -halfW, length, bridgeWidth, 6);
    ctx.fill();

    // Crystalline glass rails
    ctx.strokeStyle = "rgba(125, 211, 252, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Transparent bridge water-surface reflection sheen
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-halfL, -halfW, length, bridgeWidth, 6);
    ctx.clip();

    const sheenGrad = ctx.createLinearGradient(-halfL, -halfW, halfL, halfW);
    sheenGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
    sheenGrad.addColorStop(0.45, "rgba(186, 230, 253, 0.22)");
    sheenGrad.addColorStop(0.55, "rgba(224, 242, 254, 0.06)");
    sheenGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(-halfL, -halfW, length, bridgeWidth);

    // Mirrored underside water reflection streaks
    ctx.strokeStyle = "rgba(56, 189, 248, 0.28)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-halfL + 8, halfW - 3);
    ctx.lineTo(halfL - 8, halfW - 3);
    ctx.stroke();
    ctx.restore();

    // Structural ribs & energy nodes
    const ribs = 4;
    ctx.strokeStyle = "rgba(224, 242, 254, 0.35)";
    ctx.lineWidth = 1;
    for (let i = 1; i < ribs; i += 1) {
      const rx = -halfL + (length / ribs) * i;
      ctx.beginPath();
      ctx.moveTo(rx, -halfW + 2);
      ctx.lineTo(rx, halfW - 2);
      ctx.stroke();
    }

    // Restricted canal bottleneck section
    if (flowConfig.restrictedSection) {
      const rx = width * 0.58;
      const rw = Math.max(76, width * 0.09);
      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      ctx.strokeStyle = "rgba(251, 191, 36, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(rx - rw / 2, height * 0.16, rw, height * 0.68);
      ctx.setLineDash([]);

      ctx.fillStyle = "rgba(251, 191, 36, 0.85)";
      ctx.font = "700 9px ui-monospace, SFMono-Regular, monospace";
      ctx.textAlign = "center";
      ctx.fillText("RESTRICTED CANAL SECTION", rx, height * 0.16 - 6);
      ctx.restore();
    }

    // Moving silt blockages drifting along canals
    if (flowConfig.siltEnabled) {
      for (const silt of siltBlockages) {
        const canal = canalDefs[silt.canalIndex];
        const u = (phase * silt.speed + silt.phaseOffset) % 1;
        const sx = -30 + u * (width + 60);
        const sy = getCanalY(canal, sx, width, height, phase);
        const syNext = getCanalY(canal, sx + 12, width, height, phase);
        const slopeAngle = Math.atan2(syNext - sy, 12);

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(slopeAngle);
        ctx.fillStyle = "rgba(146, 64, 14, 0.88)";
        ctx.strokeStyle = "rgba(245, 158, 11, 0.7)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-silt.length / 2, -canal.width * 0.34, silt.length, canal.width * 0.68, 7);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Dynamic floodgates across canals
    if (flowConfig.floodgatesEnabled) {
      for (const gate of floodgates) {
        const canal = canalDefs[gate.canalIndex];
        const gx = width * gate.xFrac;
        const gy = getCanalY(canal, gx, width, height, phase);
        const openness = getFloodgateOpenness(gate, phase);
        const gap = canal.width * 0.48 * openness;

        ctx.save();
        ctx.translate(gx, gy);

        // Gate pylons
        ctx.fillStyle = gate.silted ? "rgba(120, 53, 15, 0.95)" : "rgba(15, 23, 42, 0.92)";
        ctx.strokeStyle = gate.silted
          ? "#f59e0b"
          : gate.flushFlash > 0.1
            ? "#34d399"
            : openness < 0.35
              ? "#f87171"
              : "#38bdf8";
        ctx.lineWidth = gate.silted ? 2 : 1.5;

        // Upper & lower sliding gate leaves
        const leafH = Math.max(4, canal.width * 0.55 - gap);
        ctx.fillRect(-7, -canal.width * 0.65, 14, leafH);
        ctx.strokeRect(-7, -canal.width * 0.65, 14, leafH);

        ctx.fillRect(-7, gap, 14, leafH);
        ctx.strokeRect(-7, gap, 14, leafH);

        // Status indicator dot
        ctx.fillStyle = gate.silted
          ? "#f59e0b"
          : openness < 0.35
            ? "#ef4444"
            : openness > 0.7
              ? "#34d399"
              : "#fbbf24";
        ctx.beginPath();
        ctx.arc(0, -canal.width * 0.85, 3.5, 0, Math.PI * 2);
        ctx.fill();

        if (gate.silted) {
          ctx.fillStyle = "#fde047";
          ctx.font = "700 9px ui-monospace, SFMono-Regular, monospace";
          ctx.textAlign = "center";
          ctx.fillText("SILTED LOCK (CLICK)", 0, canal.width * 0.95 + 8);
        } else if (gate.flushFlash > 0.1) {
          ctx.fillStyle = "#6ee7b7";
          ctx.font = "700 9px ui-monospace, SFMono-Regular, monospace";
          ctx.textAlign = "center";
          ctx.fillText("FLUSHED", 0, canal.width * 0.95 + 8);
        }

        ctx.restore();
      }
    }

    ctx.restore();
  }

  const bridgeSpots = [
    { canalIndex: 0, xFrac: 0.3, angle: 0.18 },
    { canalIndex: 1, xFrac: 0.72, angle: -0.15 },
    { canalIndex: 2, xFrac: 0.26, angle: -0.12 },
    { canalIndex: 3, xFrac: 0.68, angle: 0.2 },
  ];

  function getBridges(width, height, time) {
    const activePhase = typeof time === "number" ? flowPhase : flowPhase;
    return bridgeSpots.map((spot) => {
      const canal = canalDefs[spot.canalIndex];
      const x = width * spot.xFrac;
      const y = getCanalY(canal, x, width, height, activePhase);
      return {
        x,
        y,
        length: 78,
        angle: Math.PI / 2 + spot.angle,
        bridgeWidth: 22,
      };
    });
  }

  function drawAllBridges(ctx, width, height, time) {
    const bridges = getBridges(width, height, time);
    for (const b of bridges) {
      drawTransparentBridge(ctx, b.x, b.y, b.length, b.angle, b.bridgeWidth);
    }
  }

  function drawFuturisticPolariscope(ctx, width, height, angle, time, alpha = 1) {
    const cx = width / 2;
    const cy = height / 2;
    const baseRadius = Math.min(width, height) * 0.24;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);

    // Octagonal floating delta foundation
    const sides = 8;
    const padRadius = baseRadius * 1.18;
    ctx.beginPath();
    for (let i = 0; i < sides; i += 1) {
      const a = (i / sides) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(a) * padRadius;
      const py = Math.sin(a) * padRadius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Outer calibrated ring with degree ticks
    ctx.save();
    ctx.rotate(angle * 0.4);
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, baseRadius, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 24; i += 1) {
      const tickAngle = (i / 24) * Math.PI * 2;
      const inner = i % 6 === 0 ? baseRadius - 12 : baseRadius - 6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(tickAngle) * inner, Math.sin(tickAngle) * inner);
      ctx.lineTo(Math.cos(tickAngle) * baseRadius, Math.sin(tickAngle) * baseRadius);
      ctx.strokeStyle = i % 6 === 0 ? "#7dd3fc" : "rgba(56, 189, 248, 0.45)";
      ctx.lineWidth = i % 6 === 0 ? 2 : 1;
      ctx.stroke();
    }
    ctx.restore();

    // Counter-rotating analyzer prism ring
    ctx.save();
    ctx.rotate(-angle * 0.85);
    ctx.strokeStyle = "rgba(167, 139, 250, 0.75)";
    ctx.lineWidth = 1.75;
    ctx.setLineDash([18, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, baseRadius * 0.74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Rotating polarization cross-axis & optical lenses
    ctx.save();
    ctx.rotate(angle);
    ctx.strokeStyle = "rgba(125, 211, 252, 0.75)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-baseRadius * 0.92, 0);
    ctx.lineTo(baseRadius * 0.92, 0);
    ctx.moveTo(0, -baseRadius * 0.92);
    ctx.lineTo(0, baseRadius * 0.92);
    ctx.stroke();

    // Optical prism nodes on cardinal points
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2;
      const nx = Math.cos(a) * baseRadius * 0.74;
      const ny = Math.sin(a) * baseRadius * 0.74;
      ctx.fillStyle = i % 2 === 0 ? "#38bdf8" : "#a78bfa";
      ctx.beginPath();
      ctx.arc(nx, ny, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Inner core lens with subtle pulse
    const pulse = 1 + Math.sin(time * 2.5) * 0.06;
    const coreGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, baseRadius * 0.42 * pulse);
    coreGrad.addColorStop(0, "rgba(186, 230, 253, 0.55)");
    coreGrad.addColorStop(0.55, "rgba(14, 165, 233, 0.2)");
    coreGrad.addColorStop(1, "rgba(14, 165, 233, 0)");

    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, baseRadius * 0.42 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#0ea5e9";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, baseRadius * 0.42, 0, Math.PI * 2);
    ctx.stroke();

    // Restricted canal bottleneck section
    if (flowConfig.restrictedSection) {
      const rx = width * 0.58;
      const rw = Math.max(76, width * 0.09);
      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      ctx.strokeStyle = "rgba(251, 191, 36, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(rx - rw / 2, height * 0.16, rw, height * 0.68);
      ctx.setLineDash([]);

      ctx.fillStyle = "rgba(251, 191, 36, 0.85)";
      ctx.font = "700 9px ui-monospace, SFMono-Regular, monospace";
      ctx.textAlign = "center";
      ctx.fillText("RESTRICTED CANAL SECTION", rx, height * 0.16 - 6);
      ctx.restore();
    }

    // Moving silt blockages drifting along canals
    if (flowConfig.siltEnabled) {
      for (const silt of siltBlockages) {
        const canal = canalDefs[silt.canalIndex];
        const u = (phase * silt.speed + silt.phaseOffset) % 1;
        const sx = -30 + u * (width + 60);
        const sy = getCanalY(canal, sx, width, height, phase);
        const syNext = getCanalY(canal, sx + 12, width, height, phase);
        const slopeAngle = Math.atan2(syNext - sy, 12);

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(slopeAngle);
        ctx.fillStyle = "rgba(146, 64, 14, 0.88)";
        ctx.strokeStyle = "rgba(245, 158, 11, 0.7)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-silt.length / 2, -canal.width * 0.34, silt.length, canal.width * 0.68, 7);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Dynamic floodgates across canals
    if (flowConfig.floodgatesEnabled) {
      for (const gate of floodgates) {
        const canal = canalDefs[gate.canalIndex];
        const gx = width * gate.xFrac;
        const gy = getCanalY(canal, gx, width, height, phase);
        const openness = getFloodgateOpenness(gate, phase);
        const gap = canal.width * 0.48 * openness;

        ctx.save();
        ctx.translate(gx, gy);

        // Gate pylons
        ctx.fillStyle = gate.silted ? "rgba(120, 53, 15, 0.95)" : "rgba(15, 23, 42, 0.92)";
        ctx.strokeStyle = gate.silted
          ? "#f59e0b"
          : gate.flushFlash > 0.1
            ? "#34d399"
            : openness < 0.35
              ? "#f87171"
              : "#38bdf8";
        ctx.lineWidth = gate.silted ? 2 : 1.5;

        // Upper & lower sliding gate leaves
        const leafH = Math.max(4, canal.width * 0.55 - gap);
        ctx.fillRect(-7, -canal.width * 0.65, 14, leafH);
        ctx.strokeRect(-7, -canal.width * 0.65, 14, leafH);

        ctx.fillRect(-7, gap, 14, leafH);
        ctx.strokeRect(-7, gap, 14, leafH);

        // Status indicator dot
        ctx.fillStyle = gate.silted
          ? "#f59e0b"
          : openness < 0.35
            ? "#ef4444"
            : openness > 0.7
              ? "#34d399"
              : "#fbbf24";
        ctx.beginPath();
        ctx.arc(0, -canal.width * 0.85, 3.5, 0, Math.PI * 2);
        ctx.fill();

        if (gate.silted) {
          ctx.fillStyle = "#fde047";
          ctx.font = "700 9px ui-monospace, SFMono-Regular, monospace";
          ctx.textAlign = "center";
          ctx.fillText("SILTED LOCK (CLICK)", 0, canal.width * 0.95 + 8);
        } else if (gate.flushFlash > 0.1) {
          ctx.fillStyle = "#6ee7b7";
          ctx.font = "700 9px ui-monospace, SFMono-Regular, monospace";
          ctx.textAlign = "center";
          ctx.fillText("FLUSHED", 0, canal.width * 0.95 + 8);
        }

        ctx.restore();
      }
    }

    ctx.restore();
  }

  function render(ctx, width, height, { angle = 0, time = 0, polariscopeAlpha = 1 } = {}) {
    drawBraidedCanals(ctx, width, height, flowPhase);
    drawAllBridges(ctx, width, height, flowPhase);
    drawFuturisticPolariscope(ctx, width, height, angle, time, polariscopeAlpha);
  }

  return {
    update,
    reset,
    render,
    getBridges,
    handlePointerDown,
    hasSiltedGate,
    setThroughput,
    getThroughput,
    getEffectiveThroughput,
    setFlowConfig,
    getFlowConfig,
  };
}
