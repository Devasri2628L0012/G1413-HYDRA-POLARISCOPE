(() => {
  const view = new ResponsiveCanvas("canvas");
  const hudEl = document.getElementById("hud");
  const overlayEl = document.getElementById("overlay");
  const sound = createSoundManager();

  const LEVELS = [
    {
      id: 1,
      name: "AND-Gate Polarity",
      difficulty: "Basic",
      description: "Align dual input beams through a single primary filter.",
    },
    {
      id: 2,
      name: "XOR Phase Shift",
      difficulty: "Medium",
      description: "Balance alternating phase inversions at higher frequency.",
    },
    {
      id: 3,
      name: "Hydra Core Matrix",
      difficulty: "Hard",
      description: "Stabilize the full multi-axis logic array.",
    },
  ];

  const context = {
    level: 1,
    selectedLevel: 1,
    totalLevels: LEVELS.length,
    score: 0,
    angle: 0,
    pulseTime: 0,
    lastFrameTime: 0,
    menuView: "MAIN",
    pointer: { x: -9999, y: -9999 },
  };

  const stateManager = createStateManager(context);

  function resetRun(startLevel = context.selectedLevel) {
    context.level = startLevel;
    context.score = 0;
    context.angle = 0;
  }

  function completeCurrentLevel() {
    sound.playSuccess();
    context.score += context.level * 100;
    if (context.level >= context.totalLevels) {
      stateManager.transition(GAME_STATES.VICTORY);
    } else {
      stateManager.transition(GAME_STATES.LEVEL_COMPLETE);
    }
  }

  function drawLogicCircuitBackground(ctx, width, height, time, pointer) {
    const gridSize = 64;
    const gateLabels = ["AND", "XOR", "NOT", "OR", "NAND"];

    ctx.save();

    // Subtle orthogonal circuit grid
    ctx.strokeStyle = "rgba(56, 189, 248, 0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= width; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = 0; y <= height; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    // Animated logic signal pulses along horizontal & vertical traces
    const pulseX = ((time * 140) % (width + 120)) - 60;
    const pulseY = ((time * 95) % (height + 120)) - 60;

    ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pulseX - 40, gridSize * 2);
    ctx.lineTo(pulseX + 40, gridSize * 2);
    ctx.moveTo(gridSize * 3, pulseY - 40);
    ctx.lineTo(gridSize * 3, pulseY + 40);
    ctx.stroke();

    // Interactive logic nodes that glow near the pointer
    let index = 0;
    for (let x = gridSize; x < width; x += gridSize * 2) {
      for (let y = gridSize; y < height; y += gridSize * 2) {
        const dx = pointer.x - x;
        const dy = pointer.y - y;
        const dist = Math.hypot(dx, dy);
        const proximity = Math.max(0, 1 - dist / 180);

        ctx.fillStyle = `rgba(56, 189, 248, ${0.15 + proximity * 0.65})`;
        ctx.beginPath();
        ctx.arc(x, y, 3 + proximity * 3, 0, Math.PI * 2);
        ctx.fill();

        if (proximity > 0.2) {
          ctx.fillStyle = `rgba(125, 211, 252, ${proximity * 0.85})`;
          ctx.font = "600 10px ui-monospace, SFMono-Regular, monospace";
          ctx.textAlign = "center";
          ctx.fillText(gateLabels[index % gateLabels.length], x, y - 10);
        }
        index += 1;
      }
    }

    ctx.restore();
  }

  function drawPolariscope(ctx, width, height, angle, alpha = 1) {
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.24;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);

    // Outer ring
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating polarization axis
    ctx.rotate(angle);
    ctx.strokeStyle = "rgba(125, 211, 252, 0.7)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-radius, 0);
    ctx.lineTo(radius, 0);
    ctx.moveTo(0, -radius);
    ctx.lineTo(0, radius);
    ctx.stroke();

    // Inner ring
    ctx.strokeStyle = "#0ea5e9";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.45, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function showMenuView(viewName) {
    context.menuView = viewName;

    if (viewName === "INSTRUCTIONS") {
      renderInstructionsPanel(overlayEl, {
        onHover: () => sound.playHover(),
        onBack: () => {
          sound.playClick();
          showMenuView("MAIN");
        },
      });
      return;
    }

    if (viewName === "LEVEL_SELECT") {
      renderLevelSelectPanel(overlayEl, {
        levels: LEVELS,
        selectedLevel: context.selectedLevel,
        onHover: () => sound.playHover(),
        onSelectLevel: (levelId) => {
          sound.playClick();
          context.selectedLevel = levelId;
          showMenuView("MAIN");
        },
        onBack: () => {
          sound.playClick();
          showMenuView("MAIN");
        },
      });
      return;
    }

    if (viewName === "SOUND_SETTINGS") {
      renderSoundSettingsPanel(overlayEl, {
        enabled: sound.isEnabled(),
        volume: sound.getVolume(),
        onHover: () => sound.playHover(),
        onToggleEnabled: () => {
          sound.setEnabled(!sound.isEnabled());
          showMenuView("SOUND_SETTINGS");
        },
        onChangeVolume: (vol) => {
          sound.setVolume(vol);
        },
        onTestSound: () => {
          sound.playStart();
        },
        onBack: () => {
          sound.playClick();
          showMenuView("MAIN");
        },
      });
      return;
    }

    renderLogicMenu(overlayEl, {
      selectedLevel: context.selectedLevel,
      soundEnabled: sound.isEnabled(),
      onHover: () => sound.playHover(),
      onStart: () => {
        sound.playStart();
        resetRun(context.selectedLevel);
        stateManager.transition(GAME_STATES.PLAYING);
      },
      onLevelSelect: () => {
        sound.playClick();
        showMenuView("LEVEL_SELECT");
      },
      onInstructions: () => {
        sound.playClick();
        showMenuView("INSTRUCTIONS");
      },
      onSoundSettings: () => {
        sound.playClick();
        showMenuView("SOUND_SETTINGS");
      },
    });
  }

  // Register all 6 game states
  stateManager
    .register(GAME_STATES.MENU, {
      onEnter() {
        hideHUD(hudEl);
        showMenuView("MAIN");
      },
      onUpdate(dt) {
        context.angle += dt * 0.35;
        context.pulseTime += dt;
      },
      onRender(ctx, width, height) {
        view.clear("#0b0f14");
        drawLogicCircuitBackground(ctx, width, height, context.pulseTime, context.pointer);
        drawPolariscope(ctx, width, height, context.angle, 0.35);
      },
    })
    .register(GAME_STATES.PLAYING, {
      onEnter() {
        hideOverlay(overlayEl);
        renderHUD(hudEl, {
          level: context.level,
          totalLevels: context.totalLevels,
          score: context.score,
          onPause: () => {
            sound.playClick();
            stateManager.transition(GAME_STATES.PAUSED);
          },
          onCompleteLevel: completeCurrentLevel,
          onGameOver: () => {
            sound.playError();
            stateManager.transition(GAME_STATES.GAME_OVER);
          },
        });
      },
      onUpdate(dt) {
        context.angle += dt * (0.6 + context.level * 0.25);
      },
      onRender(ctx, width, height) {
        view.clear("#0b0f14");
        drawPolariscope(ctx, width, height, context.angle, 1);

        ctx.save();
        ctx.fillStyle = "#94a3b8";
        ctx.font = "13px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Press P or Esc to pause", width / 2, height - 28);
        ctx.restore();
      },
    })
    .register(GAME_STATES.PAUSED, {
      onEnter() {
        renderOverlayScreen(overlayEl, {
          badge: "SYS // HALT",
          title: "PAUSED",
          subtitle: "Circuit suspended. Ready to resume?",
          cardClass: "overlay-card--logic",
          stats: [
            { label: "Level", value: `${context.level} / ${context.totalLevels}` },
            { label: "Score", value: context.score },
          ],
          actions: [
            {
              code: "01",
              label: "Resume",
              variant: "primary",
              onClick: () => {
                sound.playClick();
                stateManager.transition(GAME_STATES.PLAYING);
              },
            },
            {
              code: "02",
              label: "Restart Level",
              variant: "secondary",
              onClick: () => {
                sound.playClick();
                context.angle = 0;
                stateManager.transition(GAME_STATES.PLAYING);
              },
            },
            {
              code: "03",
              label: "Main Menu",
              variant: "secondary",
              onClick: () => {
                sound.playClick();
                stateManager.transition(GAME_STATES.MENU);
              },
            },
          ],
        });
      },
      onRender(ctx, width, height) {
        view.clear("#0b0f14");
        drawPolariscope(ctx, width, height, context.angle, 0.35);
      },
    })
    .register(GAME_STATES.LEVEL_COMPLETE, {
      onEnter() {
        hideHUD(hudEl);
        renderOverlayScreen(overlayEl, {
          badge: "OUTPUT // TRUE [1]",
          title: `LEVEL ${context.level} COMPLETE`,
          subtitle: "Polarization locked. Advance to the next logic stage.",
          cardClass: "overlay-card--logic",
          stats: [
            { label: "Score", value: context.score },
            { label: "Next Level", value: context.level + 1 },
          ],
          actions: [
            {
              code: "01",
              label: "Next Level",
              variant: "primary",
              onClick: () => {
                sound.playStart();
                context.level += 1;
                context.angle = 0;
                stateManager.transition(GAME_STATES.PLAYING);
              },
            },
            {
              code: "02",
              label: "Main Menu",
              variant: "secondary",
              onClick: () => {
                sound.playClick();
                stateManager.transition(GAME_STATES.MENU);
              },
            },
          ],
        });
      },
      onRender(ctx, width, height) {
        view.clear("#0b0f14");
        drawPolariscope(ctx, width, height, context.angle, 0.4);
      },
    })
    .register(GAME_STATES.GAME_OVER, {
      onEnter() {
        hideHUD(hudEl);
        renderOverlayScreen(overlayEl, {
          badge: "FAULT // OVERFLOW [0]",
          title: "GAME OVER",
          subtitle: "The logic beam lost alignment. Reinitialize?",
          cardClass: "overlay-card--logic",
          stats: [
            { label: "Level", value: `${context.level} / ${context.totalLevels}` },
            { label: "Score", value: context.score },
          ],
          actions: [
            {
              code: "01",
              label: "Try Again",
              variant: "primary",
              onClick: () => {
                sound.playStart();
                resetRun(context.selectedLevel);
                stateManager.transition(GAME_STATES.PLAYING);
              },
            },
            {
              code: "02",
              label: "Main Menu",
              variant: "secondary",
              onClick: () => {
                sound.playClick();
                stateManager.transition(GAME_STATES.MENU);
              },
            },
          ],
        });
      },
      onRender(ctx, width, height) {
        view.clear("#0b0f14");
        drawPolariscope(ctx, width, height, context.angle, 0.25);
      },
    })
    .register(GAME_STATES.VICTORY, {
      onEnter() {
        hideHUD(hudEl);
        renderOverlayScreen(overlayEl, {
          badge: "ALL GATES // STABILIZED",
          title: "VICTORY",
          subtitle: "All levels cleared! The Hydra Polariscope is fully aligned.",
          cardClass: "overlay-card--logic",
          stats: [
            { label: "Levels Cleared", value: context.totalLevels },
            { label: "Final Score", value: context.score },
          ],
          actions: [
            {
              code: "01",
              label: "Play Again",
              variant: "primary",
              onClick: () => {
                sound.playStart();
                resetRun(1);
                stateManager.transition(GAME_STATES.PLAYING);
              },
            },
            {
              code: "02",
              label: "Main Menu",
              variant: "secondary",
              onClick: () => {
                sound.playClick();
                stateManager.transition(GAME_STATES.MENU);
              },
            },
          ],
        });
      },
      onUpdate(dt) {
        context.angle += dt * 0.5;
      },
      onRender(ctx, width, height) {
        view.clear("#0b0f14");
        drawPolariscope(ctx, width, height, context.angle, 0.7);
      },
    });

  // Track pointer for interactive circuit nodes on canvas
  window.addEventListener("pointermove", (event) => {
    context.pointer.x = event.clientX;
    context.pointer.y = event.clientY;
  });

  // Keyboard shortcut for Pause / Resume
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" || event.key === "p" || event.key === "P") {
      if (stateManager.is(GAME_STATES.PLAYING)) {
        sound.playClick();
        stateManager.transition(GAME_STATES.PAUSED);
      } else if (stateManager.is(GAME_STATES.PAUSED)) {
        sound.playClick();
        stateManager.transition(GAME_STATES.PLAYING);
      }
    }
  });

  // Main loop
  function loop(timestamp) {
    const dt = context.lastFrameTime ? (timestamp - context.lastFrameTime) / 1000 : 0;
    context.lastFrameTime = timestamp;

    stateManager.update(Math.min(dt, 0.1));
    stateManager.render(view.ctx, view.width, view.height);

    requestAnimationFrame(loop);
  }

  stateManager.transition(GAME_STATES.MENU);
  requestAnimationFrame(loop);
})();
