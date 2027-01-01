/* 模型/思考强度选择器：DSH 风格两级菜单、滑条、弹层关闭与状态同步；弹层私有状态归本模块。 */
(function () {
  'use strict';
  function create(env) {
    var modelPickerPopover = null;
    var AI_MODELS = env.AI_MODELS;
    var AI_PROVIDER = env.AI_PROVIDER;
    var AI_REASONING_EFFORTS = env.AI_REASONING_EFFORTS;
    var DEFAULT_AI_MODEL = env.DEFAULT_AI_MODEL;
    var DEFAULT_AI_REASONING_EFFORT = env.DEFAULT_AI_REASONING_EFFORT;
    var aiPreferences = env.aiPreferences;
    var appendConversationEvent = env.appendConversationEvent;
    var chat = env.chat;
    var closeUsagePopover = env.closeUsagePopover;
    var closeWorkspacePicker = env.closeWorkspacePicker;
    var codexEffortIndex = env.codexEffortIndex;
    var codexPctFromIndex = env.codexPctFromIndex;
    var codexValueColorFor = env.codexValueColorFor;
    var conversationScroll = env.conversationScroll;
    var createCodexEffortSlider = env.createCodexEffortSlider;
    var getActiveConversation = env.getActiveConversation;
    var getAiEffort = env.getAiEffort;
    var getAiModel = env.getAiModel;
    var isImeComposing = env.isImeComposing;
    var modelPickerBtn = env.modelPickerBtn;
    var paintCodexEffort = env.paintCodexEffort;
    var renderComposerStats = env.renderComposerStats;
    var renderSessionList = env.renderSessionList;
    var renderTrajectoryView = env.renderTrajectoryView;
    var saveAiPreferences = env.saveAiPreferences;
    var saveHistoryState = env.saveHistoryState;
    var updateBackToBottomButton = env.updateBackToBottomButton;
    function updateModelPickerTrigger() {
      if (!modelPickerBtn) return;
      var model = getAiModel(aiPreferences.model) || getAiModel(DEFAULT_AI_MODEL);
      var effort = getAiEffort(aiPreferences.reasoningEffort) || getAiEffort(DEFAULT_AI_REASONING_EFFORT);
      var nameEl = modelPickerBtn.querySelector('.model-name');
      var effortEl = modelPickerBtn.querySelector('.reasoning-level');
      if (nameEl) nameEl.textContent = model.name;
      var effortIndex = codexEffortIndex(effort.id);
      var effortPct = codexPctFromIndex(effortIndex, AI_REASONING_EFFORTS.length);
      var effortColor = effort.id === 'off' ? '' : codexValueColorFor(effortPct);
      if (effortEl) {
        effortEl.textContent = effort.name;
        effortEl.style.color = effortColor;
      }
      var label = '选择模型和思考强度：' + model.name + '，' + effort.name;
      modelPickerBtn.setAttribute('aria-label', label);
      modelPickerBtn.title = label;
    }

    function syncModelControlsState() {
      if (modelPickerBtn) modelPickerBtn.disabled = chat.busy;
      if (!modelPickerPopover) return;
      modelPickerPopover.querySelectorAll('button').forEach(function (control) { control.disabled = chat.busy; });
      var root = modelPickerPopover.querySelector('.ces-slider-root');
      if (root) {
        root.setAttribute('data-busy', chat.busy ? '1' : '0');
        var track = root.querySelector('.ces-track');
        if (track) {
          track.tabIndex = chat.busy ? -1 : 0;
          track.setAttribute('aria-disabled', chat.busy ? 'true' : 'false');
        }
      }
    }

    function updateModelPickerPanel() {
      if (!modelPickerPopover) return;
      var model = getAiModel(aiPreferences.model) || getAiModel(DEFAULT_AI_MODEL);
      var preferenceEffort = getAiEffort(aiPreferences.reasoningEffort) || getAiEffort(DEFAULT_AI_REASONING_EFFORT);
      var effortIndex = codexEffortIndex(preferenceEffort.id);
      var sliderRoot = modelPickerPopover.querySelector('.ces-slider-root');
      modelPickerPopover.querySelectorAll('[data-model-option]').forEach(function (option) {
        option.setAttribute('aria-checked', option.getAttribute('data-model-option') === model.id ? 'true' : 'false');
      });
      var currentModel = modelPickerPopover.querySelector('.model-picker-cell-value');
      if (currentModel) currentModel.textContent = model.name;
      if (sliderRoot) paintCodexEffort(sliderRoot, codexPctFromIndex(effortIndex, AI_REASONING_EFFORTS.length), effortIndex);
      syncModelControlsState();
      updateModelPickerTrigger();
    }

    function applyModelSelection(modelId) {
      if (chat.busy || !getAiModel(modelId)) return;
      var previousModelId = aiPreferences.model;
      aiPreferences.model = modelId;
      saveAiPreferences();
      updateModelPickerTrigger();
      updateModelPickerPanel();
      if (previousModelId !== modelId) {
        var conversation = getActiveConversation();
        if (conversation) {
          var changedAt = Date.now();
          var selectedEffort = getAiEffort(aiPreferences.reasoningEffort) || getAiEffort(DEFAULT_AI_REASONING_EFFORT);
          appendConversationEvent(conversation, 'model/selection', {
            provider: AI_PROVIDER,
            model: modelId,
            reasoningEffort: selectedEffort.id
          }, changedAt);
          conversation.updatedAt = changedAt;
          saveHistoryState();
          renderComposerStats();
          renderSessionList();
          if (env.isTrajectoryActive()) renderTrajectoryView(conversation);
        }
      }
    }

    function applyReasoningEffort(effortId) {
      if (chat.busy || !getAiEffort(effortId)) return;
      var previousEffortId = aiPreferences.reasoningEffort;
      aiPreferences.reasoningEffort = effortId;
      saveAiPreferences();
      updateModelPickerTrigger();
      updateModelPickerPanel();
      if (previousEffortId !== effortId) {
        var conversation = getActiveConversation();
        if (conversation) {
          var changedAt = Date.now();
          appendConversationEvent(conversation, 'model/selection', {
            provider: AI_PROVIDER,
            model: getAiModel(aiPreferences.model) ? aiPreferences.model : DEFAULT_AI_MODEL,
            reasoningEffort: effortId
          }, changedAt);
          conversation.updatedAt = changedAt;
          saveHistoryState();
          renderSessionList();
          if (env.isTrajectoryActive()) renderTrajectoryView(conversation);
        }
      }
    }

    function positionModelPicker() {
      if (!modelPickerPopover || !modelPickerBtn) return;
      var triggerRect = modelPickerBtn.getBoundingClientRect();
      var width = modelPickerPopover.offsetWidth;
      var height = modelPickerPopover.offsetHeight;
      var gutter = 8;
      var left = Math.max(gutter, Math.min(triggerRect.right - width, window.innerWidth - width - gutter));
      var top = triggerRect.top - height - 10;
      if (top < gutter) top = triggerRect.bottom + 10;
      if (top + height > window.innerHeight - gutter) top = Math.max(gutter, window.innerHeight - height - gutter);
      modelPickerPopover.style.left = Math.round(left) + 'px';
      modelPickerPopover.style.top = Math.round(top) + 'px';
    }

    function closeModelPicker(restoreFocus) {
      if (!modelPickerPopover) return;
      modelPickerPopover.remove();
      modelPickerPopover = null;
      if (modelPickerBtn) {
        modelPickerBtn.setAttribute('aria-expanded', 'false');
        if (restoreFocus && modelPickerBtn.isConnected) modelPickerBtn.focus();
      }
    }

    function showModelPickerPane(panel, pane, focus) {
      if (!panel) return;
      panel.setAttribute('data-pane', pane);
      var rootPane = panel.querySelector('[data-model-pane="root"]');
      var modelPane = panel.querySelector('[data-model-pane="model"]');
      if (rootPane) rootPane.hidden = pane !== 'root';
      if (modelPane) modelPane.hidden = pane !== 'model';
      positionModelPicker();
      if (!focus) return;
      if (pane === 'model') {
        var target = panel.querySelector('.model-option[aria-checked="true"]')
          || panel.querySelector('.model-option');
        if (target) target.focus({ preventScroll: true });
      } else {
        var cell = panel.querySelector('[data-open-model-list]');
        if (cell) cell.focus({ preventScroll: true });
      }
    }

    function openModelPicker() {
      if (!modelPickerBtn || chat.busy) return;
      closeUsagePopover(false);
      closeWorkspacePicker(false);
      closeModelPicker(false);
      var panel = document.createElement('div');
      panel.className = 'model-picker-popover';
      panel.id = 'modelPickerPanel';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-label', '模型与思考强度');
      panel.tabIndex = -1;

      var rootPane = document.createElement('div');
      rootPane.className = 'model-picker-root';
      rootPane.setAttribute('data-model-pane', 'root');
      var modelCell = document.createElement('button');
      modelCell.type = 'button';
      modelCell.className = 'model-picker-cell';
      modelCell.setAttribute('data-open-model-list', '');
      modelCell.title = '选择模型';
      modelCell.innerHTML = '<span class="model-picker-cell-label">模型</span><span class="model-picker-cell-value"></span><svg class="icon model-picker-cell-chevron" aria-hidden="true"><use href="#i-chevron"/></svg>';
      modelCell.addEventListener('click', function () { showModelPickerPane(panel, 'model', true); });
      rootPane.appendChild(modelCell);

      var effortSection = document.createElement('section');
      effortSection.className = 'effort-section';
      effortSection.setAttribute('data-effort-section', '');
      effortSection.setAttribute('aria-label', '思考强度');
      var effortHeading = document.createElement('div');
      effortHeading.className = 'model-picker-heading';
      var effortHeadingLabel = document.createElement('span');
      effortHeadingLabel.textContent = '思考强度';
      var effortHeadingValue = document.createElement('span');
      effortHeadingValue.className = 'effort-current-value';
      effortHeading.appendChild(effortHeadingLabel);
      effortHeading.appendChild(effortHeadingValue);
      var effortControl = createCodexEffortSlider();
      effortSection.appendChild(effortHeading);
      effortSection.appendChild(effortControl);
      rootPane.appendChild(effortSection);

      var modelPane = document.createElement('div');
      modelPane.className = 'model-picker-model-pane';
      modelPane.setAttribute('data-model-pane', 'model');
      modelPane.setAttribute('role', 'group');
      modelPane.setAttribute('aria-label', '模型');
      modelPane.hidden = true;
      var modelList = document.createElement('div');
      modelList.className = 'model-option-list';
      modelList.id = 'modelPickerOptions';
      modelList.setAttribute('role', 'menu');
      modelList.setAttribute('aria-label', '模型');
      var modelGroup = document.createElement('div');
      modelGroup.className = 'model-option-group';
      modelGroup.setAttribute('role', 'group');
      modelGroup.setAttribute('aria-labelledby', 'modelPickerProviderLabel');
      var providerLabel = document.createElement('div');
      providerLabel.className = 'model-option-group-label';
      providerLabel.id = 'modelPickerProviderLabel';
      providerLabel.textContent = 'DeepSeek API';
      modelGroup.appendChild(providerLabel);
      AI_MODELS.forEach(function (model) {
        var option = document.createElement('button');
        option.type = 'button';
        option.className = 'model-option';
        option.setAttribute('role', 'menuitemradio');
        option.setAttribute('data-model-option', model.id);
        option.setAttribute('aria-checked', 'false');
        option.tabIndex = -1;
        option.title = '请求模型 ID：' + model.id;
        option.innerHTML = '<span class="model-option-copy"><span class="model-option-name"></span></span><svg class="icon model-option-check" aria-hidden="true"><use href="#i-check"/></svg>';
        option.querySelector('.model-option-name').textContent = model.name;
        option.addEventListener('click', function () {
          applyModelSelection(model.id);
          closeModelPicker(true);
        });
        option.addEventListener('keydown', function (event) {
          var visible = Array.prototype.slice.call(panel.querySelectorAll('[data-model-option]'));
          var index = visible.indexOf(option);
          var next = null;
          if (event.key === 'ArrowDown') next = visible[(index + 1) % visible.length];
          else if (event.key === 'ArrowUp') next = visible[(index - 1 + visible.length) % visible.length];
          else if (event.key === 'Home') next = visible[0];
          else if (event.key === 'End') next = visible[visible.length - 1];
          if (next) { event.preventDefault(); next.focus({ preventScroll: true }); }
        });
        modelGroup.appendChild(option);
      });
      modelList.appendChild(modelGroup);
      modelPane.appendChild(modelList);

      panel.appendChild(rootPane);
      panel.appendChild(modelPane);
      // 指针按在浮层按钮上时不让它抢走对话框焦点。虽然没有搜索输入框了，这仍能避免触屏
      // pointerdown/pointerup 之间焦点来回切换造成按钮位移、点击落空。
      panel.addEventListener('mousedown', function (event) {
        if (event.button !== 0 || !event.target.closest) return;
        if (event.target.closest('button')) event.preventDefault();
      });
      document.body.appendChild(panel);
      modelPickerPopover = panel;
      modelPickerBtn.setAttribute('aria-expanded', 'true');
      updateModelPickerPanel();
      showModelPickerPane(panel, 'root', false);
      positionModelPicker();
      modelCell.focus({ preventScroll: true });
    }

    modelPickerBtn.addEventListener('click', function (event) {
      event.stopPropagation();
      if (modelPickerPopover) closeModelPicker(true);
      else openModelPicker();
    });
    document.addEventListener('click', function (event) {
      if (!modelPickerPopover) return;
      if (modelPickerPopover.contains(event.target) || (modelPickerBtn && modelPickerBtn.contains(event.target))) return;
      closeModelPicker(false);
    });
    document.addEventListener('keydown', function (event) {
      if (isImeComposing(event)) return;
      if (event.key !== 'Escape' || !modelPickerPopover) return;
      event.preventDefault();
      if (modelPickerPopover.getAttribute('data-pane') === 'model') {
        showModelPickerPane(modelPickerPopover, 'root', true);
        return;
      }
      closeModelPicker(true);
    });
    document.addEventListener('click', function (event) {
      if (!env.getUsagePopover()) return;
      if (env.getUsagePopover().contains(event.target)) return;
      if (env.getUsagePopoverTrigger() && env.getUsagePopoverTrigger().contains(event.target)) return;
      closeUsagePopover(false);
    });
    document.addEventListener('keydown', function (event) {
      if (isImeComposing(event)) return;
      if (event.key !== 'Escape' || !env.getUsagePopover()) return;
      event.preventDefault();
      closeUsagePopover(true);
    });
    if (conversationScroll) conversationScroll.addEventListener('scroll', function () {
      if (env.getUsagePopover()) closeUsagePopover(false);
      updateBackToBottomButton();
    }, { passive: true });

    return {
      updateModelPickerTrigger: updateModelPickerTrigger,
      syncModelControlsState: syncModelControlsState,
      updateModelPickerPanel: updateModelPickerPanel,
      applyModelSelection: applyModelSelection,
      applyReasoningEffort: applyReasoningEffort,
      positionModelPicker: positionModelPicker,
      closeModelPicker: closeModelPicker,
      showModelPickerPane: showModelPickerPane,
      openModelPicker: openModelPicker
    };
  }
  window.ZBAIModelPicker = { create: create };
})();
