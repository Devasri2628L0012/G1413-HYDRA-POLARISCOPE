/**
 * Reusable DOM UI helper functions for overlays and HUD.
 */
function createElement(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function createButton({ label, onClick, variant = "primary" }) {
  const button = createElement("button", `btn btn--${variant}`, label);
  button.type = "button";
  button.addEventListener("click", onClick);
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
function renderOverlayScreen(container, { title, subtitle, stats = [], actions = [] }) {
  clearContainer(container);
  container.classList.add("is-visible");

  const card = createElement("div", "overlay-card");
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
 * Renders the reusable gameplay HUD bar.
 */
function renderHUD(container, { level, totalLevels, score, onPause, onCompleteLevel, onGameOver }) {
  clearContainer(container);
  container.classList.add("is-visible");

  const left = createElement("div", "hud-group");
  left.appendChild(createElement("span", "hud-badge", `Level ${level} / ${totalLevels}`));
  left.appendChild(createElement("span", "hud-badge", `Score: ${score}`));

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
