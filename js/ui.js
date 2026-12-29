/**
 * Reusable DOM UI helper functions for overlays, logic-themed menus, and HUD.
 */
function createElement(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function createButton({
  label,
  code,
  onClick,
  onHover,
  variant = "primary",
  className = "",
}) {
  const button = createElement("button", `btn btn--${variant} ${className}`.trim());
  button.type = "button";

  if (code) {
    button.appendChild(createElement("span", "btn-code", code));
  }
  button.appendChild(createElement("span", "btn-label", label));

  if (onClick) {
    button.addEventListener("click", onClick);
  }
  if (onHover) {
    button.addEventListener("mouseenter", onHover);
  }
  return button;
}

function clearContainer(container) {
  if (container) {
    container.innerHTML = "";
  }
}

/**
 * Renders a reusable centered overlay screen card.
 */
function renderOverlayScreen(
  container,
  { badge, title, subtitle, stats = [], bodyContent = null, actions = [], cardClass = "" }
) {
  clearContainer(container);
  container.classList.add("is-visible");

  const card = createElement("div", `overlay-card ${cardClass}`.trim());

  if (badge) {
    card.appendChild(createElement("div", "overlay-badge", badge));
  }

  card.appendChild(createElement("h1", "overlay-title", title));

  if (subtitle) {
    card.appendChild(createElement("p", "overlay-subtitle", subtitle));
  }

  if (stats.length > 0) {
    const statsRow = createElement("div", "overlay-stats");
    for (const stat of stats) {
      const item = createElement("div", "stat-item");
      item.appendChild(createElement("span", "stat-label", stat.label));
      item.appendChild(createElement("span", "stat-value", String(stat.value)));
      statsRow.appendChild(item);
    }
    card.appendChild(statsRow);
  }

  if (bodyContent) {
    card.appendChild(bodyContent);
  }

  if (actions.length > 0) {
    const actionsRow = createElement("div", "overlay-actions");
    for (const action of actions) {
      actionsRow.appendChild(createButton(action));
    }
    card.appendChild(actionsRow);
  }

  container.appendChild(card);
}

function hideOverlay(container) {
  clearContainer(container);
  container.classList.remove("is-visible");
}

/**
 * Renders the interactive logic-themed Main Menu.
 */
function renderLogicMenu(
  container,
  { selectedLevel, soundEnabled, onStart, onInstructions, onLevelSelect, onSoundSettings, onHover }
) {
  const statusStrip = createElement("div", "logic-status-strip");
  statusStrip.appendChild(createElement("span", "logic-chip", `NODE: LVL_0${selectedLevel}`));
  statusStrip.appendChild(
    createElement("span", `logic-chip ${soundEnabled ? "is-active" : ""}`, `AUDIO: ${soundEnabled ? "ON" : "OFF"}`)
  );

  renderOverlayScreen(container, {
    badge: "LOGIC // POLARISCOPE_SYS v1.0",
    title: "HYDRA POLARISCOPE",
    subtitle: "Route polarized logic beams through calibrated gates and stabilize every circuit.",
    bodyContent: statusStrip,
    cardClass: "overlay-card--logic",
    actions: [
      {
        code: "01",
        label: "Start Game",
        variant: "primary",
        onClick: onStart,
        onHover,
      },
      {
        code: "02",
        label: "Level Selection",
        variant: "secondary",
        onClick: onLevelSelect,
        onHover,
      },
      {
        code: "03",
        label: "Instructions",
        variant: "secondary",
        onClick: onInstructions,
        onHover,
      },
      {
        code: "04",
        label: `Sound Settings (${soundEnabled ? "ON" : "OFF"})`,
        variant: "secondary",
        onClick: onSoundSettings,
        onHover,
      },
    ],
  });
}

/**
 * Renders the Instructions panel.
 */
function renderInstructionsPanel(container, { onBack, onHover }) {
  const list = createElement("div", "logic-panel");

  const rules = [
    { gate: "AND", text: "Align the polarization axis with active logic nodes to charge the circuit." },
    { gate: "XOR", text: "Monitor phase shifts as level frequency increases across stages." },
    { gate: "SYS", text: "Press P or Esc during gameplay to pause, restart, or return to menu." },
  ];

  for (const rule of rules) {
    const row = createElement("div", "logic-rule");
    row.appendChild(createElement("span", "logic-gate-tag", rule.gate));
    row.appendChild(createElement("p", "logic-rule-text", rule.text));
    list.appendChild(row);
  }

  renderOverlayScreen(container, {
    badge: "MANUAL // TRUTH_TABLE",
    title: "INSTRUCTIONS",
    subtitle: "Core logic rules & controls",
    bodyContent: list,
    cardClass: "overlay-card--logic",
    actions: [
      {
        code: "00",
        label: "Back to Menu",
        variant: "primary",
        onClick: onBack,
        onHover,
      },
    ],
  });
}

/**
 * Renders the Level Selection panel.
 */
function renderLevelSelectPanel(
  container,
  {
    levels,
    selectedLevel,
    unlockedLevel = 1,
    completedLevels = [],
    bestScores = {},
    onSelectLevel,
    onResetProgress,
    onBack,
    onHover,
  }
) {
  const grid = createElement("div", "level-grid");

  for (const lvl of levels) {
    const isUnlocked = lvl.id <= unlockedLevel;
    const isSelected = lvl.id === selectedLevel && isUnlocked;
    const isCompleted = completedLevels.includes(lvl.id);
    const best = bestScores[lvl.id];

    const classes = [
      "level-card",
      isSelected ? "is-selected" : "",
      !isUnlocked ? "is-locked" : "",
    ]
      .filter(Boolean)
      .join(" ");

    const item = createElement("button", classes);
    item.type = "button";
    item.disabled = !isUnlocked;

    const header = createElement("div", "level-card-head");
    header.appendChild(
      createElement(
        "span",
        "level-code",
        isUnlocked ? `0${lvl.id}${isCompleted ? " • CLEARED" : ""}` : `0${lvl.id} • LOCKED`
      )
    );
    header.appendChild(
      createElement(
        "span",
        "level-diff",
        best ? `${lvl.difficulty} • BEST ${best}` : lvl.difficulty
      )
    );

    item.appendChild(header);
    item.appendChild(createElement("div", "level-name", lvl.name));
    item.appendChild(
      createElement(
        "div",
        "level-desc",
        isUnlocked ? lvl.description : `Complete Level 0${lvl.id - 1} to unlock this stage.`
      )
    );

    if (isUnlocked) {
      item.addEventListener("click", () => onSelectLevel(lvl.id));
      if (onHover) item.addEventListener("mouseenter", onHover);
    }
    grid.appendChild(item);
  }

  const actions = [];
  if (onResetProgress) {
    actions.push({
      code: "RST",
      label: "Reset Progress",
      variant: "danger",
      onClick: onResetProgress,
      onHover,
    });
  }
  actions.push({
    code: "00",
    label: "Back to Menu",
    variant: "secondary",
    onClick: onBack,
    onHover,
  });

  renderOverlayScreen(container, {
    badge: `SECTOR // UNLOCKED ${unlockedLevel}/${levels.length}`,
    title: "LEVEL SELECTION",
    subtitle: "Choose an unlocked logic circuit to initialize",
    bodyContent: grid,
    cardClass: "overlay-card--logic",
    actions,
  });
}

/**
 * Renders the Sound Settings panel.
 */
function renderSoundSettingsPanel(
  container,
  { enabled, volumes, onToggleEnabled, onChangeChannelVolume, onTestSound, onBack, onHover }
) {
  const panel = createElement("div", "logic-panel");

  // Audio toggle row
  const toggleRow = createElement("div", "setting-row");
  toggleRow.appendChild(createElement("span", "setting-label", "Master Audio"));
  const toggleBtn = createButton({
    label: enabled ? "ENABLED [1]" : "MUTED [0]",
    variant: enabled ? "primary" : "danger",
    onClick: onToggleEnabled,
    onHover,
    className: "btn--compact",
  });
  toggleRow.appendChild(toggleBtn);
  panel.appendChild(toggleRow);

  const channels = [
    { key: "master", label: "Master Gain" },
    { key: "music", label: "Background Music" },
    { key: "water", label: "Flowing Water" },
    { key: "sfx", label: "Filters, Gates & Alerts" },
  ];

  for (const ch of channels) {
    const val = volumes[ch.key] ?? 0.5;
    const row = createElement("div", "setting-row setting-row--stack");
    const header = createElement("div", "setting-row-head");
    header.appendChild(createElement("span", "setting-label", ch.label));
    const valueLabel = createElement("span", "setting-value", `${Math.round(val * 100)}%`);
    header.appendChild(valueLabel);

    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = "0";
    slider.max = "100";
    slider.value = String(Math.round(val * 100));
    slider.className = "logic-slider";
    slider.addEventListener("input", (e) => {
      const nextVol = Number(e.target.value) / 100;
      valueLabel.textContent = `${e.target.value}%`;
      onChangeChannelVolume(ch.key, nextVol);
    });

    row.appendChild(header);
    row.appendChild(slider);
    panel.appendChild(row);
  }

  renderOverlayScreen(container, {
    badge: "SYS // AUDIO_MIXER",
    title: "SOUND SETTINGS",
    subtitle: "Independent channel volume controls",
    bodyContent: panel,
    cardClass: "overlay-card--logic",
    actions: [
      {
        code: "TX",
        label: "Test Signal",
        variant: "secondary",
        onClick: onTestSound,
        onHover,
      },
      {
        code: "00",
        label: "Back to Menu",
        variant: "primary",
        onClick: onBack,
        onHover,
      },
    ],
  });
}

/**
 * Renders the reusable gameplay HUD bar.
 */
function formatTimer(seconds) {
  if (seconds === null || seconds === undefined) return "Calm";
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function updateHUDTimer(seconds) {
  const el = document.getElementById("hud-timer");
  if (!el) return;
  el.textContent = `Time: ${formatTimer(seconds)}`;
  el.classList.remove("hud-badge--warn", "hud-badge--danger");
  if (seconds !== null && seconds !== undefined) {
    if (seconds <= 8) el.classList.add("hud-badge--danger");
    else if (seconds <= 18) el.classList.add("hud-badge--warn");
  }
}

function updateHUDScore(score) {
  const el = document.getElementById("hud-score");
  if (el) {
    el.textContent = `Score: ${score}`;
  }
}

function renderHUD(
  container,
  {
    level,
    totalLevels,
    score,
    timeRemaining = null,
    throughput = 1.0,
    splitRatio = 0.5,
    onThroughputChange,
    onSplitChange,
    onPause,
    onCompleteLevel,
    onGameOver,
  }
) {
  clearContainer(container);
  container.classList.add("is-visible");

  const left = createElement("div", "hud-group");
  left.appendChild(createElement("span", "hud-badge", `Level ${level} / ${totalLevels}`));
  const scoreBadge = createElement("span", "hud-badge", `Score: ${score}`);
  scoreBadge.id = "hud-score";
  left.appendChild(scoreBadge);

  const timerBadge = createElement("span", "hud-badge", `Time: ${formatTimer(timeRemaining)}`);
  timerBadge.id = "hud-timer";
  left.appendChild(timerBadge);

  if (onThroughputChange) {
    const flowControl = createElement("div", "hud-flow");
    const flowLabel = createElement("span", "hud-flow-label", `Flow ${throughput.toFixed(1)}x`);
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = "0.2";
    slider.max = "2.5";
    slider.step = "0.1";
    slider.value = String(throughput);
    slider.className = "hud-flow-slider";
    slider.setAttribute("aria-label", "Canal water throughput");
    slider.addEventListener("input", (e) => {
      const nextVal = Number(e.target.value);
      flowLabel.textContent = `Flow ${nextVal.toFixed(1)}x`;
      onThroughputChange(nextVal);
    });
    flowControl.appendChild(flowLabel);
    flowControl.appendChild(slider);
    left.appendChild(flowControl);
  }

  if (onSplitChange) {
    const splitControl = createElement("div", "hud-flow");
    const pctA = Math.round(splitRatio * 100);
    const splitLabel = createElement("span", "hud-flow-label", `A/B ${pctA}/${100 - pctA}`);
    const splitSlider = document.createElement("input");
    splitSlider.type = "range";
    splitSlider.min = "0.1";
    splitSlider.max = "0.9";
    splitSlider.step = "0.02";
    splitSlider.value = String(splitRatio);
    splitSlider.className = "hud-flow-slider";
    splitSlider.setAttribute("aria-label", "Chute A and B distribution split");
    splitSlider.addEventListener("input", (e) => {
      const nextSplit = Number(e.target.value);
      const a = Math.round(nextSplit * 100);
      splitLabel.textContent = `A/B ${a}/${100 - a}`;
      onSplitChange(nextSplit);
    });
    splitControl.appendChild(splitLabel);
    splitControl.appendChild(splitSlider);
    left.appendChild(splitControl);
  }

  const right = createElement("div", "hud-group");
  if (onCompleteLevel) {
    right.appendChild(createButton({ label: "Complete Level", onClick: onCompleteLevel, variant: "secondary" }));
  }
  if (onGameOver) {
    right.appendChild(createButton({ label: "Game Over", onClick: onGameOver, variant: "danger" }));
  }
  if (onPause) {
    right.appendChild(createButton({ label: "Pause", onClick: onPause, variant: "secondary" }));
  }

  container.appendChild(left);
  container.appendChild(right);
}

function hideHUD(container) {
  clearContainer(container);
  container.classList.remove("is-visible");
}
