import { shell } from "/shell.js";

export function initTour(shellRef) {
  const shell = shellRef;
  const { t, $, $$, modal, toast, emit, getPluginState } = shell;
  const getDonations = () => getPluginState("donations")?.rules;
  const getMobGroups = () => getPluginState("actions")?.mobGroups;

  function tourSwitchGroupTab(kind) {
    $$(".sub-tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.groupTab === kind));
    $$(".groups-panel").forEach((p) => p.classList.toggle("active", p.id === "groups-panel-" + kind));
    $$(".groups-actions").forEach((a) => a.classList.toggle("active", a.id === "groups-actions-" + kind));
    window.__chzzkObserveGroupBadgeTargets?.();
  }

  function tourOpenGroupDrawer(index, kind) {
    document.querySelector(`#${kind}-groups-list tr[data-idx="${index}"]`)?.click();
  }

  function tourOpenNewRuleDrawer(listName) {
    const btn = listName === "donations" ? $("#add-donation") : $("#add-subscription");
    btn?.click();
  }

  const TOUR_STEP_META = [
    { titleKey: "tour.step.0.title", bodyKey: "tour.step.0.body" },
    { target: "#status-kpi", titleKey: "tour.step.1.title", bodyKey: "tour.step.1.body" },
    {
      target: "#open-settings",
      interact: "click",
      interactHintKey: "tour.step.2.interactHint",
      titleKey: "tour.step.2.title",
      bodyKey: "tour.step.2.body",
      validate: () => !$("#settings-modal").classList.contains("hidden")
    },
    {
      target: "#settings-modal",
      modalFocus: true,
      titleKey: "tour.step.3.title",
      bodyKey: "tour.step.3.body",
      before: () => {
        if ($("#settings-modal").classList.contains("hidden")) shell.openSettingsModal();
      }
    },
    {
      highlightTarget: "#settings-modal",
      modalFocus: true,
      interact: "click",
      interactTarget: "#settings-cancel, #settings-close",
      interactHintKey: "tour.step.4.interactHint",
      titleKey: "tour.step.4.title",
      bodyKey: "tour.step.4.body",
      validate: () => $("#settings-modal").classList.contains("hidden"),
      before: () => {
        if ($("#settings-modal").classList.contains("hidden")) shell.openSettingsModal();
      }
    },
    { target: "#tour-donation-rules", titleKey: "tour.step.5.title", bodyKey: "tour.step.5.body" },
    {
      target: "#add-donation",
      interact: "click",
      interactHintKey: "tour.step.6.interactHint",
      titleKey: "tour.step.6.title",
      bodyKey: "tour.step.6.body",
      validate: () => !$("#edit-modal").classList.contains("hidden"),
      onInteract: () => {
        if (modal.state.modal?.isNew && modal.state.modal.listName === "donations") {
          tourDemoRuleId = (getDonations() || [])[modal.state.modal.index]?.id ?? null;
        }
      }
    },
    {
      target: "#edit-modal",
      modalFocus: true,
      titleKey: "tour.step.7.title",
      bodyKey: "tour.step.7.body",
      before: () => {
        if ($("#edit-modal").classList.contains("hidden") && modal.state.modal?.mode === "rule") modal.openModal();
      }
    },
    {
      highlightTarget: "#edit-modal",
      modalFocus: true,
      interact: "click",
      interactTarget: "#modal-cancel, #modal-close",
      interactHintKey: "tour.step.8.interactHint",
      titleKey: "tour.step.8.title",
      bodyKey: "tour.step.8.body",
      validate: () => $("#edit-modal").classList.contains("hidden"),
      onInteract: () => cleanupTourDemoRule(),
      before: () => {
        if ($("#edit-modal").classList.contains("hidden") && modal.state.modal?.mode === "rule") modal.openModal();
      }
    },
    { target: "#tour-subscription-rules", titleKey: "tour.step.9.title", bodyKey: "tour.step.9.body" },
    {
      target: "#tour-groups",
      titleKey: "tour.step.10.title",
      bodyKey: "tour.step.10.body",
      before: () => tourSwitchGroupTab("mob")
    },
    {
      target: "#mob-groups-list tr",
      interact: "click",
      interactHintKey: "tour.step.11.interactHint",
      titleKey: "tour.step.11.title",
      bodyKey: "tour.step.11.body",
      validate: () => !$("#edit-modal").classList.contains("hidden") && modal.state.modal?.mode === "group",
      before: () => tourSwitchGroupTab("mob")
    },
    {
      highlightTarget: "#edit-modal",
      modalFocus: true,
      titleKey: "tour.step.12.title",
      bodyKey: "tour.step.12.body",
      before: () => {
        if ($("#edit-modal").classList.contains("hidden") && (getMobGroups() || [])?.length) {
          tourOpenGroupDrawer(0, "mob");
        }
      }
    },
    {
      highlightTarget: "#edit-modal",
      modalFocus: true,
      interact: "click",
      interactTarget: "#modal-cancel, #modal-close",
      interactHintKey: "tour.step.13.interactHint",
      titleKey: "tour.step.13.title",
      bodyKey: "tour.step.13.body",
      validate: () => $("#edit-modal").classList.contains("hidden"),
      before: () => {
        if ($("#edit-modal").classList.contains("hidden") && (getMobGroups() || [])?.length) {
          tourOpenGroupDrawer(0, "mob");
        }
      }
    },
    {
      target: ".sub-tab[data-group-tab=\"debuff\"]",
      interact: "click",
      interactHintKey: "tour.step.14.interactHint",
      titleKey: "tour.step.14.title",
      bodyKey: "tour.step.14.body",
      validate: () => $("#groups-panel-debuff")?.classList.contains("active")
    },
    { target: "#groups-panel-debuff", titleKey: "tour.step.15.title", bodyKey: "tour.step.15.body" },
    {
      target: "#tour-history",
      titleKey: "tour.step.16.title",
      bodyKey: "tour.step.16.body",
      before: () => tourSwitchGroupTab("mob")
    },
    {
      target: "#save-donations",
      interact: "click",
      interactHintKey: "tour.step.17.interactHint",
      titleKey: "tour.step.17.title",
      bodyKey: "tour.step.17.body"
    },
    {
      target: "#apply-reload-btn",
      titleKey: "tour.step.18.title",
      bodyKey: "tour.step.18.body",
      bodyArgs: () => [t("cmd.reload")],
      fallbackTarget: ".topbar-actions"
    },
    {
      target: "#tour-help",
      titleKey: "tour.step.19.title",
      bodyKey: "tour.step.19.body",
      before: () => {
        const help = $("#tour-help");
        if (help) help.open = true;
      }
    }
  ];

  function buildTourSteps() {
    return TOUR_STEP_META.map((meta) => {
      const step = { ...meta };
      step.title = t(meta.titleKey);
      const bodyArgs = meta.bodyArgs ? meta.bodyArgs() : [];
      step.body = bodyArgs.length ? t(meta.bodyKey, ...bodyArgs) : t(meta.bodyKey);
      if (meta.interactHintKey) step.interactHint = t(meta.interactHintKey);
      delete step.titleKey;
      delete step.bodyKey;
      delete step.interactHintKey;
      delete step.bodyArgs;
      return step;
    });
  }

  let TOUR_STEPS = buildTourSteps();

  let tourIndex = 0;
  let tourActive = false;
  let tourTargetEl = null;
  let tourHighlightEl = null;
  let tourDemoRuleId = null;
  let tourClickHandler = null;
  let tourInteractEl = null;
  let tourInteractTimer = null;
  let tourLayoutTimer = null;
  let tourScrollEl = null;
  let tourLayoutBound = false;

  function cleanupTourDemoRule() {
    if (!tourDemoRuleId) return;
    const idx = (getDonations() || []).findIndex((r) => r.id === tourDemoRuleId);
    if (idx >= 0) {
      (getDonations() || []).splice(idx, 1);
      sortAllRules();
      emit("donations:render");
    }
    tourDemoRuleId = null;
  }

  function clearTourInteract() {
    if (tourInteractTimer) {
      clearTimeout(tourInteractTimer);
      tourInteractTimer = null;
    }
    if (tourClickHandler && tourInteractEl) {
      tourInteractEl.removeEventListener("click", tourClickHandler, true);
    }
    tourClickHandler = null;
    tourInteractEl = null;
    $("#tour-wait-hint")?.classList.add("hidden");
  }

  function positionTourHighlight(el) {
    const backdrop = $("#tour-backdrop");
    const ring = $("#tour-ring");
    if (!el) {
      backdrop.style.clipPath = "none";
      ring.classList.add("hidden");
      return;
    }
    const pad = 10;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      ring.classList.add("hidden");
      return;
    }
    const x = Math.max(0, rect.left - pad);
    const y = Math.max(0, rect.top - pad);
    const w = Math.min(window.innerWidth - x, rect.width + pad * 2);
    const h = Math.min(window.innerHeight - y, rect.height + pad * 2);
    const W = window.innerWidth;
    const H = window.innerHeight;
    backdrop.style.clipPath =
      `polygon(evenodd, 0 0, ${W}px 0, ${W}px ${H}px, 0 ${H}px, 0 0, ` +
      `${x}px ${y}px, ${x + w}px ${y}px, ${x + w}px ${y + h}px, ${x}px ${y + h}px, ${x}px ${y}px)`;
    ring.classList.remove("hidden");
    ring.style.top = y + "px";
    ring.style.left = x + "px";
    ring.style.width = w + "px";
    ring.style.height = h + "px";
  }

  function positionTourCard(targetEl, step) {
    const card = $("#tour-card");
    if (!card) return;

    card.style.left = "50%";
    card.style.transform = "translateX(-50%)";

    const margin = 16;
    if (!targetEl) {
      card.style.top = "auto";
      card.style.bottom = "24px";
      return;
    }

    if (step?.modalFocus) {
      card.style.top = margin + "px";
      card.style.bottom = "auto";
      return;
    }

    const rect = targetEl.getBoundingClientRect();
    const cardH = card.offsetHeight || 180;
    const vh = window.innerHeight;
    const spaceBelow = vh - rect.bottom;
    const spaceAbove = rect.top;

    if (spaceBelow >= cardH + margin * 2) {
      card.style.top = Math.round(rect.bottom + margin) + "px";
      card.style.bottom = "auto";
    } else if (spaceAbove >= cardH + margin * 2) {
      card.style.top = Math.round(Math.max(margin, rect.top - cardH - margin)) + "px";
      card.style.bottom = "auto";
    } else {
      card.style.top = margin + "px";
      card.style.bottom = "auto";
    }
  }

  function refreshTourLayout() {
    if (!tourActive) return;
    const step = TOUR_STEPS[tourIndex];
    if (tourHighlightEl) {
      positionTourHighlight(tourHighlightEl);
      positionTourCard(tourHighlightEl, step);
    } else {
      positionTourHighlight(null);
      positionTourCard(null, step);
    }
  }

  function scheduleTourLayoutRefresh() {
    refreshTourLayout();
    requestAnimationFrame(() => {
      refreshTourLayout();
      requestAnimationFrame(refreshTourLayout);
    });
    if (tourLayoutTimer) clearTimeout(tourLayoutTimer);
    tourLayoutTimer = setTimeout(refreshTourLayout, 80);
    setTimeout(refreshTourLayout, 200);
  }

  function bindTourLayoutListeners() {
    if (tourLayoutBound) return;
    tourLayoutBound = true;
    tourScrollEl = $(".dashboard-main");
    window.addEventListener("resize", refreshTourLayout);
    tourScrollEl?.addEventListener("scroll", refreshTourLayout, { passive: true });
  }

  function unbindTourLayoutListeners() {
    if (!tourLayoutBound) return;
    tourLayoutBound = false;
    window.removeEventListener("resize", refreshTourLayout);
    tourScrollEl?.removeEventListener("scroll", refreshTourLayout);
    tourScrollEl = null;
  }

  function setupTourInteract(step, target) {
    clearTourInteract();
    const waitHint = $("#tour-wait-hint");
    const nextBtn = $("#tour-next");

    if (!step.interact || (!target && !step.interactTarget)) {
      waitHint.classList.add("hidden");
      nextBtn.disabled = false;
      nextBtn.classList.remove("hidden");
      return;
    }

    waitHint.textContent = step.interactHint || t("tour.interactHint.default");
    waitHint.classList.remove("hidden");
    nextBtn.disabled = true;
    nextBtn.classList.add("hidden");

    const clickSelector = step.interactTarget || step.target;
    tourInteractEl = typeof clickSelector === "string" && clickSelector.includes(",")
      ? document
      : target;
    tourClickHandler = (e) => {
      if (clickSelector && !e.target.closest(clickSelector)) return;
      const finishInteract = () => {
        if (step.validate && !step.validate()) return false;
        if (step.onInteract) step.onInteract();
        clearTourInteract();
        nextBtn.classList.remove("hidden");
        nextBtn.disabled = false;
        tourNext();
        return true;
      };
      // 버블 단계 핸들러(모달 열기 등)가 먼저 실행되도록 한 틱 지연
      setTimeout(() => {
        if (!finishInteract()) {
          tourInteractTimer = setTimeout(finishInteract, 320);
        }
      }, 0);
    };
    tourInteractEl.addEventListener("click", tourClickHandler, true);
  }

  function startTour(fromIndex) {
    tourIndex = fromIndex ?? 0;
    tourActive = true;
    tourDemoRuleId = null;
    document.body.classList.add("tour-active");
    bindTourLayoutListeners();
    $("#tour-overlay").classList.remove("hidden");
    $("#tour-overlay").setAttribute("aria-hidden", "false");
    showTourStep();
  }

  function endTour() {
    tourActive = false;
    clearTourInteract();
    if (tourLayoutTimer) {
      clearTimeout(tourLayoutTimer);
      tourLayoutTimer = null;
    }
    cleanupTourDemoRule();
    modal.cancelModal();
    shell.closeSettingsModal();
    tourSwitchGroupTab("mob");
    unbindTourLayoutListeners();
    document.body.classList.remove("tour-active", "tour-focus-modal");
    $("#tour-overlay").classList.add("hidden");
    $("#tour-overlay").setAttribute("aria-hidden", "true");
    positionTourHighlight(null);
    const card = $("#tour-card");
    if (card) {
      card.style.top = "auto";
      card.style.bottom = "24px";
    }
    if (tourTargetEl) {
      tourTargetEl.classList.remove("tour-target-active", "tour-target-elevated");
      tourTargetEl = null;
    }
    tourHighlightEl = null;
  }

  function isTourVisible(el) {
    return el && !el.classList.contains("hidden") && el.getClientRects().length > 0;
  }

  function resolveTourTarget(step) {
    const selectors = [step.target, step.fallbackTarget, step.fallbackTarget2].filter(Boolean);
    for (const sel of selectors) {
      const el = $(sel);
      if (!el) continue;
      if (isTourVisible(el)) return el;
      if (step.modalFocus && !el.classList.contains("hidden")) return el;
    }
    return null;
  }

  function resolveTourHighlight(step) {
    const selectors = [step.highlightTarget, step.target, step.fallbackTarget, step.fallbackTarget2].filter(Boolean);
    for (const sel of selectors) {
      const el = $(sel);
      if (!el) continue;
      if (isTourVisible(el)) return el;
      if (step.modalFocus && !el.classList.contains("hidden")) return el;
    }
    return null;
  }

  function showTourStep() {
    clearTourInteract();
    const step = TOUR_STEPS[tourIndex];
    if (step.before) step.before();

    document.body.classList.toggle("tour-focus-modal", !!step.modalFocus);

    $("#tour-title").textContent = step.title;
    $("#tour-body").textContent = step.body;
    $("#tour-progress").textContent = t("tour.progress", tourIndex + 1, TOUR_STEPS.length);
    $("#tour-prev").disabled = tourIndex === 0;
    $("#tour-next").textContent = tourIndex === TOUR_STEPS.length - 1 ? t("tour.done") : t("tour.next");
    $("#tour-next").disabled = false;
    $("#tour-next").classList.remove("hidden");

    if (tourTargetEl) {
      tourTargetEl.classList.remove("tour-target-active", "tour-target-elevated");
      tourTargetEl = null;
    }
    tourHighlightEl = null;

    const target = resolveTourTarget(step);
    const highlightEl = resolveTourHighlight(step);
    const applyHighlight = () => {
      if (!tourActive) return;
      tourHighlightEl = highlightEl;
      if (target && !step.modalFocus) {
        tourTargetEl = target;
        target.classList.add("tour-target-active");
        if (!step.modalFocus) target.classList.add("tour-target-elevated");
      }
      refreshTourLayout();
      setupTourInteract(step, target || highlightEl);
    };

    const scrollEl = highlightEl || target;
    if (scrollEl && !step.modalFocus) {
      scrollEl.scrollIntoView({ behavior: "instant", block: "center" });
      applyHighlight();
      scheduleTourLayoutRefresh();
    } else {
      applyHighlight();
      scheduleTourLayoutRefresh();
    }
  }

  function tourNext() {
    if (tourIndex >= TOUR_STEPS.length - 1) {
      endTour();
      const help = $("#tour-help");
      if (help) {
        help.open = true;
        help.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      return;
    }
    tourIndex += 1;
    showTourStep();
  }

  function tourPrev() {
    if (tourIndex <= 0) return;
    tourIndex -= 1;
    showTourStep();
  }

  $("#start-tour").addEventListener("click", () => startTour(0));
  $("#start-tour-top").addEventListener("click", () => startTour(0));
  $("#tour-next").addEventListener("click", tourNext);
  $("#tour-prev").addEventListener("click", tourPrev);
  $("#tour-skip").addEventListener("click", endTour);
  $("#tour-close").addEventListener("click", endTour);

  $("#tour-next")?.addEventListener("click", tourNext);
  $("#tour-prev")?.addEventListener("click", tourPrev);
  $("#tour-skip")?.addEventListener("click", endTour);
  $("#tour-close")?.addEventListener("click", endTour);

  return { startTour, endTour, showTourStep, rebuildSteps: buildTourSteps, isActive: () => tourActive };
}
