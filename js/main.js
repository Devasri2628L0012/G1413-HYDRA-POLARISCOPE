(() => {
  const view = new ResponsiveCanvas("canvas");
  const hudEl = document.getElementById("hud");
  const overlayEl = document.getElementById("overlay");

  const context = {
    level: 1,
    totalLevels: 3,
    score: 0,
    angle: 0,
    lastFrameTime: 0,
  };

  const stateManager = createStateManager(context);

  function resetRun() {
    context.level = 1;
    context.score = 0;
    context.angle = 0;
  }

  function completeCurrentLevel() {
    context.score += context.level * 100;
    if (context.level >= context.totalLevels) {
      stateManager.transition(GAME_STATES.VICTORY);
    } else {
      stateManager.transition(GAME_STATES.LEVEL_COMPLETE);
    }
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

  // Register all 6 game states
  stateManager
    .register(GAME_STATES.MENU, {
      onEnter() {
        hideHUD(hudEl);
        renderOverlayScreen(overlayEl, {
          title: "HYDRA POLARISCOPE",
          subtitle: "Calibrate the polarization rings and clear every level.",
          actions: [
            {
              label: "Start Game",
              variant: "primary",
              onClick: () => {
                resetRun();
                stateManager.transition(GAME_STATES.PLAYING);
              },
            },
          ],
        });
      },
      onUpdate(dt) {
        context.angle += dt * 0.35;
      },
      onRender(ctx, width, height) {
        view.clear("#0b0f14");
        drawPolariscope(ctx, width, height, context.angle, 0.45);
      },
    })
    .register(GAME_STATES.PLAYING, {
      onEnter() {
        hideOverlay(overlayEl);
        renderHUD(hudEl, {
          level: context.level,
          totalLevels: context.totalLevels,
          score: context.score,
          onPause: () => stateManager.transition(GAME_STATES.PAUSED),
          onCompleteLevel: completeCurrentLevel,
          onGameOver: () => stateManager.transition(GAME_STATES.GAME_OVER),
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
          title: "PAUSED",
          subtitle: "Take a breather. Ready to continue?",
          stats: [
            { label: "Level", value: `${context.level} / ${context.totalLevels}` },
            { label: "Score", value: context.score },
          ],
          actions: [
            {
              label: "Resume",
              variant: "primary",
              onClick: () => stateManager.transition(GAME_STATES.PLAYING),
            },
            {
              label: "Restart Level",
              variant: "secondary",
              onClick: () => {
                context.angle = 0;
                stateManager.transition(GAME_STATES.PLAYING);
              },
            },
            {
              label: "Main Menu",
              variant: "secondary",
              onClick: () => stateManager.transition(GAME_STATES.MENU),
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
          title: `LEVEL ${context.level} COMPLETE`,
          subtitle: "Polarization locked. Advance to the next stage.",
          stats: [
            { label: "Score", value: context.score },
            { label: "Next Level", value: context.level + 1 },
          ],
          actions: [
            {
              label: "Next Level",
              variant: "primary",
              onClick: () => {
                context.level += 1;
                context.angle = 0;
                stateManager.transition(GAME_STATES.PLAYING);
              },
            },
            {
              label: "Main Menu",
              variant: "secondary",
              onClick: () => stateManager.transition(GAME_STATES.MENU),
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
          title: "GAME OVER",
          subtitle: "The beam lost alignment. Try again?",
          stats: [
            { label: "Level", value: `${context.level} / ${context.totalLevels}` },
            { label: "Score", value: context.score },
          ],
          actions: [
            {
              label: "Try Again",
              variant: "primary",
              onClick: () => {
                resetRun();
                stateManager.transition(GAME_STATES.PLAYING);
              },
            },
            {
              label: "Main Menu",
              variant: "secondary",
              onClick: () => stateManager.transition(GAME_STATES.MENU),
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
          title: "VICTORY",
          subtitle: "All levels cleared! The Hydra Polariscope is fully aligned.",
          stats: [
            { label: "Levels Cleared", value: context.totalLevels },
            { label: "Final Score", value: context.score },
          ],
          actions: [
            {
              label: "Play Again",
              variant: "primary",
              onClick: () => {
                resetRun();
                stateManager.transition(GAME_STATES.PLAYING);
              },
            },
            {
              label: "Main Menu",
              variant: "secondary",
              onClick: () => stateManager.transition(GAME_STATES.MENU),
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

  // Keyboard shortcut for Pause / Resume
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" || event.key === "p" || event.key === "P") {
      if (stateManager.is(GAME_STATES.PLAYING)) {
        stateManager.transition(GAME_STATES.PAUSED);
      } else if (stateManager.is(GAME_STATES.PAUSED)) {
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
