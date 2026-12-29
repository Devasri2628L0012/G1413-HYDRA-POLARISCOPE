(() => {
  const view = new ResponsiveCanvas("canvas");
  const hudEl = document.getElementById("hud");
  const overlayEl = document.getElementById("overlay");
  const sound = createSoundManager();
  const world = createDeltaWorldRenderer();

  const LEVELS = [
    {
      id: 1,
      name: "Calm Tutorial",
      difficulty: "Tutorial",
      timeLimit: null,
      description: "One polariscope, simple stress pattern, and gentle water flow.",
    },
    {
      id: 2,
      name: "Split Delta Gates",
      difficulty: "Moderate",
      timeLimit: 75,
      description: "Two simultaneous stress targets, split canal lanes, competing chutes, and a 75s timer.",
    },
    {
      id: 3,
      name: "Interconnected Surge",
      difficulty: "Coordinated",
      timeLimit: 90,
      description: "Interconnected waterways, three rotating filters, and shifting chute demands.",
    },
    {
      id: 4,
      name: "Silt & Floodgate Matrix",
      difficulty: "Hard",
      timeLimit: 75,
      description: "Moving silt blockages, unstable flow, restricted canal section, and silted locks.",
    },
    {
      id: 5,
      name: "Hydra Core Finale",
      difficulty: "Master",
      timeLimit: 60,
      description: "4 rotating filters, complex stress patterns, dynamic floodgates, and simultaneous chute balancing.",
    },
  ];

  const PROGRESS_KEY = "hydra_polariscope_progress";

  function loadProgress() {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          unlockedLevel: Math.max(1, Math.min(LEVELS.length, Number(parsed.unlockedLevel) || 1)),
          completedLevels: Array.isArray(parsed.completedLevels) ? parsed.completedLevels : [],
          bestScores: parsed.bestScores && typeof parsed.bestScores === "object" ? parsed.bestScores : {},
        };
      }
    } catch {
      // Ignore storage errors
    }
    return { unlockedLevel: 1, completedLevels: [], bestScores: {} };
  }

  function saveProgress() {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage errors
    }
  }

  let progress = loadProgress();

  const context = {
    level: 1,
    selectedLevel: progress.unlockedLevel,
    totalLevels: LEVELS.length,
    score: 0,
    levelStartScore: 0,
    timeRemaining: null,
    elapsedInLevel: 0,
    balanceTick: 0,
    levelBreakdown: { discovery: 0, alignment: 0, throughput: 0, speedBonus: 0 },
    performanceGrade: "A // OPTIMAL",
    failureReason: "The logic beam lost alignment. Reinitialize?",
    angle: 0,
    pulseTime: 0,
    lastFrameTime: 0,
    menuView: "MAIN",
    pointer: { x: -9999, y: -9999 },
    polariscopeArray: null,
    chuteSystem: null,
    alignTimer: 0,
    levelClearedTriggered: false,
  };

  const stateManager = createStateManager(context);
  const heldKeys = new Set();

  function initLevelArray(level) {
    const levelDef = LEVELS[level - 1] || LEVELS[0];
    world.reset();
    context.polariscopeArray = createPolariscopeArray(level);
    context.chuteSystem = createOutputChuteSystem(level);
    context.timeRemaining = levelDef.timeLimit;
    context.elapsedInLevel = 0;
    context.balanceTick = 0;
    context.levelBreakdown = { discovery: 0, alignment: 0, throughput: 0, speedBonus: 0 };
    context.alignTimer = 0;
    context.levelClearedTriggered = false;
    context.angle = 0;
    context.levelStartScore = context.score;

    if (level === 1) {
      world.setFlowConfig({
        throughput: 0.5,
        turbulence: 0.45,
        splitLanes: false,
        interconnectedBoost: false,
        siltEnabled: false,
        restrictedSection: false,
        unstableFlow: false,
        floodgatesEnabled: false,
      });
    } else {
      world.setFlowConfig({
        throughput: 1.0,
        turbulence: 1.0,
        splitLanes: true,
        interconnectedBoost: level >= 3,
        siltEnabled: level >= 4,
        restrictedSection: level >= 4,
        unstableFlow: level >= 4,
        floodgatesEnabled: level >= 3,
      });
    }
  }

  function resetRun(startLevel = context.selectedLevel) {
    context.level = startLevel;
    context.score = 0;
    context.angle = 0;
    initLevelArray(startLevel);
  }

  function completeCurrentLevel() {
    sound.playSuccess();

    // 1. Accurate filter alignment bonus
    const filterCount = context.polariscopeArray ? context.polariscopeArray.units.length : 1;
    const highPrecision = context.polariscopeArray ? context.polariscopeArray.getHighPrecisionCount() : 0;
    const alignmentBonus = filterCount * 40 + highPrecision * 35;

    // 2. Quick level completion bonus
    const speedBonus =
      context.timeRemaining !== null
        ? Math.round(context.timeRemaining * 6)
        : context.elapsedInLevel < 30
          ? 75
          : 25;

    context.levelBreakdown.alignment = alignmentBonus;
    context.levelBreakdown.speedBonus = speedBonus;

    const completionAward = alignmentBonus + speedBonus;
    context.score += completionAward;
    updateHUDScore(context.score);

    const levelTotalScore =
      context.levelBreakdown.discovery +
      context.levelBreakdown.throughput +
      alignmentBonus +
      speedBonus;

    if (highPrecision === filterCount && speedBonus >= 120) {
      context.performanceGrade = "S // MASTER";
    } else if (highPrecision >= Math.max(1, filterCount - 1)) {
      context.performanceGrade = "A // OPTIMAL";
    } else {
      context.performanceGrade = "B // STABLE";
    }

    if (!progress.completedLevels.includes(context.level)) {
      progress.completedLevels.push(context.level);
    }
    const prevBest = progress.bestScores[context.level] || 0;
    if (levelTotalScore > prevBest) {
      progress.bestScores[context.level] = levelTotalScore;
    }
    if (context.level >= progress.unlockedLevel && context.level < context.totalLevels) {
      progress.unlockedLevel = context.level + 1;
    }
    context.selectedLevel = Math.min(progress.unlockedLevel, context.level + 1);
    saveProgress();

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
        unlockedLevel: progress.unlockedLevel,
        completedLevels: progress.completedLevels,
        bestScores: progress.bestScores,
        onHover: () => sound.playHover(),
        onSelectLevel: (levelId) => {
          if (levelId > progress.unlockedLevel) return;
          sound.playClick();
          context.selectedLevel = levelId;
          showMenuView("MAIN");
        },
        onResetProgress: () => {
          sound.playClick();
          progress = { unlockedLevel: 1, completedLevels: [], bestScores: {} };
          context.selectedLevel = 1;
          saveProgress();
          showMenuView("LEVEL_SELECT");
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
        volumes: sound.getVolumes(),
        onHover: () => sound.playHover(),
        onToggleEnabled: () => {
          sound.setEnabled(!sound.isEnabled());
          showMenuView("SOUND_SETTINGS");
        },
        onChangeChannelVolume: (channel, vol) => {
          sound.setChannelVolume(channel, vol);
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
        sound.stopWater();
        showMenuView("MAIN");
      },
      onUpdate(dt) {
        context.angle += dt * 0.35;
        context.pulseTime += dt;
        world.update(dt, view.width, view.height);
      },
      onRender(ctx, width, height) {
        view.clear("#0b0f14");
        drawLogicCircuitBackground(ctx, width, height, context.pulseTime, context.pointer);
        world.render(ctx, width, height, {
          angle: context.angle,
          time: context.pulseTime,
          polariscopeAlpha: 0.45,
        });
      },
    })
    .register(GAME_STATES.PLAYING, {
      onEnter() {
        hideOverlay(overlayEl);
        if (!context.polariscopeArray) {
          initLevelArray(context.level);
        }
        sound.startMusic();
        sound.startWater();
        sound.setWaterIntensity(world.getEffectiveThroughput());
        renderHUD(hudEl, {
          level: context.level,
          totalLevels: context.totalLevels,
          score: context.score,
          timeRemaining: context.timeRemaining,
          throughput: world.getThroughput(),
          splitRatio: context.chuteSystem.getSplitRatio(),
          onThroughputChange: (val) => world.setThroughput(val),
          onSplitChange: (val) => context.chuteSystem.setSplitRatio(val),
          onPause: () => {
            sound.playClick();
            stateManager.transition(GAME_STATES.PAUSED);
          },
          onCompleteLevel: completeCurrentLevel,
          onGameOver: () => {
            sound.playError();
            context.failureReason = "Manual abort: Canal operations were halted.";
            stateManager.transition(GAME_STATES.GAME_OVER);
          },
        });
      },
      onUpdate(dt) {
        context.angle += dt * (0.6 + context.level * 0.25);
        context.pulseTime += dt;
        context.elapsedInLevel += dt;

        const newlySilted = world.update(dt, view.width, view.height);
        if (newlySilted > 0) {
          sound.playFloodgate("lock");
        }
        sound.setWaterIntensity(world.getEffectiveThroughput());

        if (context.timeRemaining !== null) {
          context.timeRemaining = Math.max(0, context.timeRemaining - dt);
          updateHUDTimer(context.timeRemaining);
          if (context.timeRemaining <= 0) {
            sound.playError();
            context.failureReason = "Time expired: Calibration was not completed before the timer ran out.";
            stateManager.transition(GAME_STATES.GAME_OVER);
            return;
          }
        }

        if (context.polariscopeArray) {
          const rotSpeed = 2.1; // rad/s
          if (heldKeys.has("ArrowLeft") || heldKeys.has("KeyA") || heldKeys.has("KeyQ")) {
            context.polariscopeArray.rotateSelected(-rotSpeed * dt);
            sound.playFilterRotate(-1);
          }
          if (heldKeys.has("ArrowRight") || heldKeys.has("KeyD") || heldKeys.has("KeyE")) {
            context.polariscopeArray.rotateSelected(rotSpeed * dt);
            sound.playFilterRotate(1);
          }

          const newlyLocked = context.polariscopeArray.update(dt);
          if (newlyLocked > 0) {
            sound.playSuccess();
            const discoveryPts = newlyLocked * 50;
            context.score += discoveryPts;
            context.levelBreakdown.discovery += discoveryPts;
            updateHUDScore(context.score);
          }

          let chutesBalanced = true;
          if (context.chuteSystem) {
            const chuteStatus = context.chuteSystem.update(dt, world.getEffectiveThroughput());
            if (chuteStatus.overflowed) {
              sound.playError();
              if (world.hasSiltedGate()) {
                context.failureReason =
                  "Floodgate lock failure: A silted floodgate blocked an essential canal route.";
              } else if (chuteStatus.isUnstable) {
                context.failureReason =
                  "Severe water imbalance: Output chute distribution became unstable.";
              } else {
                context.failureReason =
                  "Chute overflow: Water supply exceeded the safe limit.";
              }
              stateManager.transition(GAME_STATES.GAME_OVER);
              return;
            }
            if (chuteStatus.penaltyTriggered && context.level >= 2) {
              context.score = Math.max(0, context.score - 15);
              updateHUDScore(context.score);
              if (context.timeRemaining !== null) {
                context.timeRemaining = Math.max(0, context.timeRemaining - 1.5);
                updateHUDTimer(context.timeRemaining);
              }
              sound.playWarningAlert();
            }
            chutesBalanced = context.chuteSystem.isBalanced();
            if (chutesBalanced && !chuteStatus.anyOverflow) {
              context.balanceTick += dt;
              if (context.balanceTick >= 1.0) {
                context.balanceTick -= 1.0;
                context.score += 10;
                context.levelBreakdown.throughput += 10;
                updateHUDScore(context.score);
              }
            }
          }

          if (context.polariscopeArray.isAllAligned() && chutesBalanced) {
            context.alignTimer += dt;
            if (!context.levelClearedTriggered && context.alignTimer >= 0.65) {
              context.levelClearedTriggered = true;
              completeCurrentLevel();
            }
          } else {
            context.alignTimer = 0;
          }
        }
      },
      onExit() {
        heldKeys.clear();
      },
      onRender(ctx, width, height) {
        view.clear("#0b0f14");
        world.render(ctx, width, height, {
          angle: context.angle,
          time: context.pulseTime,
          polariscopeAlpha: 1,
        });

        if (context.polariscopeArray) {
          const bridges = world.getBridges(width, height, context.pulseTime);
          context.polariscopeArray.render(ctx, bridges, width, height, context.pulseTime);
        }

        if (context.chuteSystem) {
          context.chuteSystem.render(ctx, width, height, context.pulseTime);
        }

        if (context.level === 1 && context.polariscopeArray) {
          const isLocked = context.polariscopeArray.isAllAligned();
          const guideText = isLocked
            ? "TUTORIAL: Stress pattern aligned! Advancing to next stage..."
            : "TUTORIAL: Drag filter F1 or hold D / → (CW) to align with the green guide and reveal the bridge stress line.";

          ctx.save();
          ctx.fillStyle = "rgba(13, 20, 34, 0.85)";
          ctx.strokeStyle = isLocked ? "rgba(52, 211, 153, 0.6)" : "rgba(56, 189, 248, 0.45)";
          ctx.lineWidth = 1;
          const boxW = Math.min(width - 40, 620);
          const boxX = (width - boxW) / 2;
          const boxY = 66;
          ctx.beginPath();
          ctx.roundRect(boxX, boxY, boxW, 34, 8);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = isLocked ? "#6ee7b7" : "#e2e8f0";
          ctx.font = "600 12px system-ui, -apple-system, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(guideText, width / 2, boxY + 17);
          ctx.restore();
        }

        ctx.save();
        ctx.fillStyle = "#94a3b8";
        ctx.font = "12px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(
          "Mouse: Drag/Scroll filter • Keys: A/Q/← (CCW)  D/E/→ (CW) • Tab or 1-4: Select • P/Esc: Pause",
          width / 2,
          height - 22
        );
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
                context.score = context.levelStartScore;
                initLevelArray(context.level);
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
        world.render(ctx, width, height, {
          angle: context.angle,
          time: context.pulseTime,
          polariscopeAlpha: 0.4,
        });
      },
    })
    .register(GAME_STATES.LEVEL_COMPLETE, {
      onEnter() {
        hideHUD(hudEl);
        sound.stopWater();
        renderOverlayScreen(overlayEl, {
          badge: `PERFORMANCE // ${context.performanceGrade}`,
          title: `LEVEL ${context.level} COMPLETE`,
          subtitle: "Polarization locked. Review your performance and advance.",
          cardClass: "overlay-card--logic",
          stats: [
            { label: "Discovery", value: `+${context.levelBreakdown.discovery}` },
            { label: "Alignment", value: `+${context.levelBreakdown.alignment}` },
            { label: "Throughput", value: `+${context.levelBreakdown.throughput}` },
            { label: "Speed Bonus", value: `+${context.levelBreakdown.speedBonus}` },
            { label: "Total Score", value: context.score },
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
                initLevelArray(context.level);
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
        world.render(ctx, width, height, {
          angle: context.angle,
          time: context.pulseTime,
          polariscopeAlpha: 0.5,
        });
      },
    })
    .register(GAME_STATES.GAME_OVER, {
      onEnter() {
        hideHUD(hudEl);
        sound.stopWater();
        renderOverlayScreen(overlayEl, {
          badge: "FAULT // SYSTEM HALT",
          title: "GAME OVER",
          subtitle: context.failureReason,
          cardClass: "overlay-card--logic",
          stats: [
            { label: "Level", value: `${context.level} / ${context.totalLevels}` },
            { label: "Score", value: context.score },
          ],
          actions: [
            {
              code: "01",
              label: "Retry",
              variant: "primary",
              onClick: () => {
                sound.playStart();
                context.score = context.levelStartScore;
                initLevelArray(context.level);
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
        world.render(ctx, width, height, {
          angle: context.angle,
          time: context.pulseTime,
          polariscopeAlpha: 0.3,
        });
      },
    })
    .register(GAME_STATES.VICTORY, {
      onEnter() {
        hideHUD(hudEl);
        sound.stopWater();
        renderOverlayScreen(overlayEl, {
          badge: "ALL GATES // STABILIZED",
          title: "VICTORY",
          subtitle: "Congratulations! You have mastered the Hydra Polariscope!",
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
        context.pulseTime += dt;
        world.update(dt, view.width, view.height);
      },
      onRender(ctx, width, height) {
        view.clear("#0b0f14");
        world.render(ctx, width, height, {
          angle: context.angle,
          time: context.pulseTime,
          polariscopeAlpha: 0.85,
        });
      },
    });

  // Pointer interaction for silted floodgate locks & rotatable polariscope cross filters
  view.canvas.addEventListener("pointerdown", (event) => {
    if (!stateManager.is(GAME_STATES.PLAYING)) return;

    if (world.handlePointerDown(event.clientX, event.clientY, view.width, view.height)) {
      sound.playFloodgate("flush");
      return;
    }

    if (!context.polariscopeArray) return;
    const bridges = world.getBridges(view.width, view.height, context.pulseTime);
    if (context.polariscopeArray.handlePointerDown(event.clientX, event.clientY, bridges, view.width, view.height)) {
      sound.playClick();
    }
  });

  window.addEventListener("pointermove", (event) => {
    context.pointer.x = event.clientX;
    context.pointer.y = event.clientY;
    if (stateManager.is(GAME_STATES.PLAYING) && context.polariscopeArray) {
      const bridges = world.getBridges(view.width, view.height, context.pulseTime);
      if (context.polariscopeArray.handlePointerMove(event.clientX, event.clientY, bridges, view.width, view.height)) {
        sound.playFilterRotate(1);
      }
    }
  });

  window.addEventListener("pointerup", () => {
    if (context.polariscopeArray) {
      context.polariscopeArray.handlePointerUp();
    }
  });

  view.canvas.addEventListener(
    "wheel",
    (event) => {
      if (!stateManager.is(GAME_STATES.PLAYING) || !context.polariscopeArray) return;
      event.preventDefault();
      const bridges = world.getBridges(view.width, view.height, context.pulseTime);
      context.polariscopeArray.handleWheel(event.clientX, event.clientY, event.deltaY, bridges, view.width, view.height);
      sound.playFilterRotate(event.deltaY);
    },
    { passive: false }
  );

  // Keyboard shortcuts for Pause/Resume & continuous CW/CCW Polariscope rotation
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" || event.key === "p" || event.key === "P") {
      if (stateManager.is(GAME_STATES.PLAYING)) {
        sound.playClick();
        stateManager.transition(GAME_STATES.PAUSED);
      } else if (stateManager.is(GAME_STATES.PAUSED)) {
        sound.playClick();
        stateManager.transition(GAME_STATES.PLAYING);
      }
      return;
    }

    if (!stateManager.is(GAME_STATES.PLAYING) || !context.polariscopeArray) return;

    heldKeys.add(event.code);

    if (event.key === "Tab") {
      event.preventDefault();
      sound.playHover();
      context.polariscopeArray.selectNext();
    } else if (event.key >= "1" && event.key <= "4") {
      sound.playHover();
      context.polariscopeArray.selectByIndex(Number(event.key) - 1);
    }
  });

  window.addEventListener("keyup", (event) => {
    heldKeys.delete(event.code);
  });

  window.addEventListener("blur", () => {
    heldKeys.clear();
  });

  // Main loop with error guard so animation never freezes
  function loop(timestamp) {
    const dt = context.lastFrameTime ? (timestamp - context.lastFrameTime) / 1000 : 0;
    context.lastFrameTime = timestamp;

    try {
      stateManager.update(Math.min(dt, 0.1));
      stateManager.render(view.ctx, view.width, view.height);
    } catch (err) {
      console.error("Game loop error:", err);
    }

    requestAnimationFrame(loop);
  }

  stateManager.transition(GAME_STATES.MENU);
  requestAnimationFrame(loop);
})();
