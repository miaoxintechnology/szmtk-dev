/* 提问工具（ask_user_question）的参数校验、问题卡片、过程披露行与已答气泡。
   UI 对齐当前安装的 DSH 0.4.0-alpha.1 QuestionComposer / QuestionReplyView；所有 DOM、历史状态和
   主页面回调通过 create(env) 注入，模块内部只持有当前待答卡片这一份私有状态。 */
(function () {
  'use strict';

  function create(env) {
    var isHistoryObject = env.isHistoryObject;
    var assistantMarkdown = env.assistantMarkdown;
    var enhanceLazyMedia = env.enhanceLazyMedia;
    var questionCardHost = env.questionCardHost;
    var composerHost = env.composerHost;
    var isImeComposing = env.isImeComposing;
    var closeModelPicker = env.closeModelPicker;
    var closeUsagePopover = env.closeUsagePopover;
    var closeWorkspacePicker = env.closeWorkspacePicker;
    var syncSendState = env.syncSendState;
    var resizeInput = env.resizeInput;
    var renderComposerStats = env.renderComposerStats;
    var appendProcessDisclosure = env.appendProcessDisclosure;
    var appendMessageTime = env.appendMessageTime;
    var appendCopyAction = env.appendCopyAction;
    var activeQuestionState = null;

    function parseRecommendedLabel(label) {
      var suffix = /\s*(?:\((?:recommended|推荐)\)|（(?:recommended|推荐)）)\s*$/i;
      return suffix.test(label)
        ? { label: label.replace(suffix, ''), recommended: true }
        : { label: label, recommended: false };
    }

    function submittedQuestionOptionLabel(question, label) {
      var stripped = parseRecommendedLabel(label).label;
      return (question.options || []).some(function (option) { return option.label === stripped; }) ? label : stripped;
    }

    function validateAskUserQuestionArguments(rawArguments) {
      var value;
      try {
        value = typeof rawArguments === 'string' ? JSON.parse(rawArguments) : rawArguments;
      } catch (error) {
        return { ok: false, error: { name: 'ToolArgsError', code: 'INVALID_ARGS', message: 'Invalid arguments: expected a JSON object' } };
      }
      if (!isHistoryObject(value) || !Array.isArray(value.questions)) {
        return { ok: false, error: { name: 'ToolArgsError', code: 'INVALID_ARGS', message: 'Invalid arguments: questions must be an array' } };
      }
      if (!value.questions.length) {
        return { ok: false, error: { name: 'UserQuestionError', code: 'EMPTY_QUESTIONS', message: 'ask_user_question requires at least one question' } };
      }
      var questions = [];
      var ids = new Set();
      for (var i = 0; i < value.questions.length; i++) {
        var q = value.questions[i];
        if (!isHistoryObject(q) || typeof q.id !== 'string' || typeof q.question !== 'string') {
          return { ok: false, error: { name: 'ToolArgsError', code: 'INVALID_ARGS', message: 'Invalid arguments: each question requires string id and question' } };
        }
        if (ids.has(q.id)) {
          return { ok: false, error: { name: 'ToolArgsError', code: 'INVALID_ARGS', message: 'Invalid arguments: question id ' + JSON.stringify(q.id) + ' must be unique within this call' } };
        }
        ids.add(q.id);
        var question = { id: q.id, question: q.question, multiSelect: q.multi_select === true };
        if (typeof q.header === 'string') question.header = q.header;
        if (typeof q.detail === 'string') question.detail = q.detail;
        if (q.options !== undefined) {
          if (!Array.isArray(q.options)) {
            return { ok: false, error: { name: 'ToolArgsError', code: 'INVALID_ARGS', message: 'Invalid arguments: question ' + JSON.stringify(q.id) + ' options must be an array' } };
          }
          var options = [];
          for (var j = 0; j < q.options.length; j++) {
            var option = q.options[j];
            if (!isHistoryObject(option) || typeof option.label !== 'string'
              || (option.description !== undefined && typeof option.description !== 'string')) {
              return { ok: false, error: { name: 'ToolArgsError', code: 'INVALID_ARGS', message: 'Invalid arguments: each option requires a string label and optional string description' } };
            }
            var cleanOption = { label: option.label };
            if (typeof option.description === 'string') cleanOption.description = option.description;
            options.push(cleanOption);
          }
          question.options = options;
        }
        questions.push(question);
      }
      return { ok: true, questions: questions };
    }

    function askQuestionsFromArguments(rawArguments) {
      var parsed = validateAskUserQuestionArguments(rawArguments);
      return parsed.ok ? parsed.questions : null;
    }

    function askAnswersFromResultText(text) {
      var parsed;
      try { parsed = JSON.parse(text); } catch (error) { return null; }
      if (!isHistoryObject(parsed) || !Array.isArray(parsed.answers)) return null;
      var answers = [];
      for (var i = 0; i < parsed.answers.length; i++) {
        var answer = parsed.answers[i];
        if (!isHistoryObject(answer) || typeof answer.id !== 'string' || !Array.isArray(answer.selected)
          || !answer.selected.every(function (label) { return typeof label === 'string'; })
          || (answer.custom !== undefined && typeof answer.custom !== 'string')) return null;
        var clean = { id: answer.id, selected: answer.selected.slice() };
        if (typeof answer.custom === 'string' && answer.custom !== '') clean.custom = answer.custom;
        answers.push(clean);
      }
      return { answers: answers };
    }

    function questionAnswerValues(answers, id) {
      var answer = answers.find(function (item) { return item.id === id; });
      if (!answer) return [];
      var custom = answer.custom && answer.custom.trim() ? [answer.custom.trim()] : [];
      return answer.selected.concat(custom);
    }

    function questionAnswerHeading(question) {
      return question.header && question.header !== question.question
        ? question.header + ' — ' + question.question
        : question.question;
    }

    function questionAnswerBlockText(question, answers) {
      var values = questionAnswerValues(answers, question.id);
      return questionAnswerHeading(question) + '\n' + (values.length ? '回答：' + values.join(', ') : '已跳过');
    }

    function questionAnswerCopyText(questions, answers) {
      return questions.map(function (question) { return questionAnswerBlockText(question, answers); }).join('\n\n');
    }

    function recommendedQuestionOptions(question) {
      var labels = (question.options || []).map(function (option) { return option.label; });
      var candidates = question.multiSelect === true ? labels : labels.slice(0, 1);
      return candidates.filter(function (label) { return parseRecommendedLabel(label).recommended; });
    }

    function newQuestionDraft(question) {
      return { selected: recommendedQuestionOptions(question), custom: '', skipped: false };
    }

    function questionDraftAnswered(draft) {
      return !!draft && (draft.selected.length > 0 || draft.custom.trim() !== '');
    }

    function questionDraftComplete(draft) {
      return questionDraftAnswered(draft) || !!(draft && draft.skipped);
    }

    function submittedQuestionAnswer(question, draft) {
      if (draft.skipped) return { id: question.id, selected: [] };
      var custom = draft.custom.trim();
      var answer = {
        id: question.id,
        selected: custom === '' || question.multiSelect === true
          ? draft.selected.map(function (label) { return submittedQuestionOptionLabel(question, label); })
          : []
      };
      if (custom !== '') answer.custom = custom;
      return answer;
    }

    function questionAbortError(code, message) {
      return { name: 'UserQuestionError', code: code, message: message };
    }

    function finishQuestionCard(state, outcome) {
      if (!state || state.settled) return;
      state.settled = true;
      state.busy = true;
      if (state.signal && state.onAbort) state.signal.removeEventListener('abort', state.onAbort);
      if (activeQuestionState === state) activeQuestionState = null;
      questionCardHost.textContent = '';
      questionCardHost.hidden = true;
      composerHost.classList.remove('is-question-open');
      syncSendState();
      resizeInput();
      renderComposerStats();
      if (state.resolve) state.resolve(outcome);
    }

    function cancelQuestionCard(state) {
      if (!state || state.settled) return;
      finishQuestionCard(state, {
        ok: false,
        error: questionAbortError('ASK_CANCELLED', 'the user cancelled ask_user_question')
      });
    }

    function focusQuestionCard(state, focusTarget) {
      if (!state.root) return;
      var target = null;
      if (typeof focusTarget === 'string') {
        target = state.root.querySelector(focusTarget);
      } else if (typeof focusTarget === 'number') {
        target = state.root.querySelector('.question-option[data-question-option-index="' + focusTarget + '"]');
      }
      if (!target) target = state.root.querySelector('.question-option') || state.root.querySelector('.question-answer-input');
      if (target) target.focus({ preventScroll: true });
    }

    function setQuestionCopyExpanded(wrapper, toggle, expanded) {
      if (expanded) wrapper.setAttribute('data-expanded', '');
      else wrapper.removeAttribute('data-expanded');
      toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      var label = expanded ? '收起' : '展开';
      toggle.setAttribute('aria-label', label);
      toggle.title = label;
    }

    function syncQuestionCardState(state, keepInput) {
      if (!state || !state.root) return;
      var question = state.questions[state.index];
      var draft = state.drafts[state.index];
      var optionRows = state.root.querySelectorAll('.question-option-row');
      for (var i = 0; i < optionRows.length; i++) {
        var row = optionRows[i];
        var option = (question.options || [])[i];
        var selected = !!option && draft.selected.indexOf(option.label) >= 0;
        var button = row.querySelector('.question-option');
        if (!button) continue;
        button.setAttribute('aria-checked', selected ? 'true' : 'false');
        // DSH 只给单选选项整行高亮；多选只改复选框和 aria-checked。
        row.classList.toggle('is-selected', selected && question.multiSelect !== true);
        button.classList.remove('is-selected');
        var mark = button.querySelector('.question-option-mark');
        if (mark && question.multiSelect === true) {
          mark.classList.toggle('is-checked', selected);
          mark.innerHTML = selected ? '<svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>' : '';
        }
      }
      var customInput = state.root.querySelector('.question-answer-input');
      var customMirror = state.root.querySelector('.question-answer-mirror');
      if (customInput && !keepInput && customInput.value !== draft.custom) {
        customInput.value = draft.custom;
        if (customMirror) customMirror.textContent = draft.custom + '\n';
      }
      var customRow = state.root.querySelector('.question-custom-row');
      if (customRow) {
        var hasCustom = draft.custom !== '';
        customRow.classList.toggle('is-active', hasCustom);
        customRow.classList.toggle('is-yielded', question.multiSelect !== true && draft.selected.length > 0);
        var customMark = customRow.querySelector('.question-option-mark');
        if (customMark && question.multiSelect === true) {
          customMark.classList.toggle('is-checked', hasCustom);
          customMark.innerHTML = hasCustom ? '<svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>' : '';
        }
      }
      var feedback = state.root.querySelector('.question-feedback');
      if (feedback) feedback.textContent = state.error || '';
      var previous = state.root.querySelector('.question-pager-prev');
      var next = state.root.querySelector('.question-pager-next');
      var skip = state.root.querySelector('.question-skip');
      var proceed = state.root.querySelector('.question-continue');
      var close = state.root.querySelector('.question-card-close');
      var minimize = state.root.querySelector('.question-card-minimize');
      var busy = state.busy === true;
      if (previous) previous.disabled = busy || state.index === 0;
      if (next) next.disabled = busy || state.index === state.questions.length - 1;
      if (skip) skip.disabled = busy;
      if (close) close.disabled = busy;
      if (minimize) minimize.disabled = busy;
      if (proceed) {
        proceed.disabled = busy || !questionDraftAnswered(draft);
        proceed.textContent = state.index === state.questions.length - 1 ? '提交' : '下一题';
      }
    }

    function createQuestionAnswerField(state, question, draft, variant) {
      var field = document.createElement('div');
      field.className = 'question-answer-field ' + (variant === 'block' ? 'is-block' : 'is-inline');
      var mirror = document.createElement('div');
      mirror.className = 'question-answer-mirror';
      mirror.setAttribute('aria-hidden', 'true');
      mirror.textContent = draft.custom + '\n';
      var input = document.createElement('textarea');
      input.className = 'question-answer-input';
      input.rows = 1;
      input.placeholder = '输入你的答案';
      input.setAttribute('aria-label', '输入你的答案');
      input.value = draft.custom;
      input.addEventListener('input', function () {
        var current = state.drafts[state.index];
        current.custom = input.value;
        if (question.multiSelect !== true) current.selected = [];
        current.skipped = false;
        state.error = '';
        mirror.textContent = input.value + '\n';
        syncQuestionCardState(state, true);
      });
      input.addEventListener('keydown', function (event) {
        if (event.key !== 'Enter' || event.shiftKey || isImeComposing(event)) return;
        event.preventDefault();
        continueQuestionFlow(state);
      });
      field.appendChild(mirror);
      field.appendChild(input);
      return field;
    }

    function renderQuestionCard(state, focusTarget) {
      var question = state.questions[state.index];
      var draft = state.drafts[state.index];
      if (state.expandedIndex !== state.index || !state.expandedOptions) {
        state.expandedIndex = state.index;
        state.expandedQuestion = false;
        state.expandedOptions = Object.create(null);
      }
      var minimized = state.minimized === true;
      questionCardHost.textContent = '';
      var card = document.createElement('section');
      card.className = 'question-card' + (minimized ? ' is-minimized' : '');
      card.setAttribute('role', 'region');
      card.setAttribute('aria-labelledby', 'activeQuestionTitle');
      card.setAttribute('data-question-index', String(state.index));

      var header = document.createElement('header');
      header.className = 'question-card-header';
      if (typeof question.header === 'string' || minimized) {
        var headingBlock = document.createElement('div');
        headingBlock.className = 'question-card-heading-block';
        if (typeof question.header === 'string') {
          var eyebrow = document.createElement('div');
          eyebrow.className = 'question-card-eyebrow';
          eyebrow.textContent = question.header;
          headingBlock.appendChild(eyebrow);
        }
        if (minimized) {
          // DSH 收起后只留标题条，把当前题干提升为标题，仍可看到正在追问什么。
          var minimizedTitle = document.createElement('h2');
          minimizedTitle.id = 'activeQuestionTitle';
          minimizedTitle.className = 'question-card-title';
          minimizedTitle.textContent = question.question;
          headingBlock.appendChild(minimizedTitle);
        }
        header.appendChild(headingBlock);
      }
      var headerActions = document.createElement('div');
      headerActions.className = 'question-card-header-actions';
      var minimize = document.createElement('button');
      minimize.type = 'button';
      minimize.className = 'question-card-icon-btn question-card-minimize';
      var minimizeLabel = minimized ? '展开问题卡片' : '收起问题卡片';
      minimize.setAttribute('aria-label', minimizeLabel);
      minimize.title = minimizeLabel;
      minimize.setAttribute('aria-expanded', minimized ? 'false' : 'true');
      minimize.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg>';
      minimize.addEventListener('click', function () {
        if (state.settled) return;
        state.minimized = !state.minimized;
        renderQuestionCard(state, '.question-card-minimize');
      });
      headerActions.appendChild(minimize);
      var close = document.createElement('button');
      close.type = 'button';
      close.className = 'question-card-icon-btn question-card-close';
      close.setAttribute('aria-label', '放弃整组问题');
      close.title = '放弃整组问题';
      close.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-close"/></svg>';
      close.addEventListener('click', function () { cancelQuestionCard(state); });
      headerActions.appendChild(close);
      header.appendChild(headerActions);
      card.appendChild(header);

      if (minimized) {
        questionCardHost.appendChild(card);
        state.root = card;
        syncQuestionCardState(state, false);
        focusQuestionCard(state, focusTarget);
        return;
      }

      var body = document.createElement('div');
      body.className = 'question-card-body';

      // 长题干/长选项说明与 DSH 一样，用 scroll-driven animation 判断是否溢出：
      // 默认只显示题干三行、说明两行，尾行淡出并在右下提供独立展开按钮。
      var titleWrap = document.createElement('div');
      titleWrap.className = 'question-title';
      if (state.expandedQuestion) titleWrap.setAttribute('data-expanded', '');
      var title = document.createElement('h2');
      title.id = 'activeQuestionTitle';
      title.className = 'question-card-title question-title-preview';
      title.textContent = question.question;
      titleWrap.appendChild(title);
      var questionToggle = document.createElement('button');
      questionToggle.type = 'button';
      questionToggle.className = 'question-card-icon-btn question-copy-toggle question-title-toggle';
      questionToggle.setAttribute('aria-label', state.expandedQuestion ? '收起' : '展开');
      questionToggle.title = state.expandedQuestion ? '收起' : '展开';
      questionToggle.setAttribute('aria-expanded', state.expandedQuestion ? 'true' : 'false');
      questionToggle.setAttribute('aria-controls', 'activeQuestionTitle');
      questionToggle.setAttribute('aria-describedby', 'activeQuestionTitle');
      questionToggle.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg>';
      questionToggle.addEventListener('click', function () {
        state.expandedQuestion = !state.expandedQuestion;
        setQuestionCopyExpanded(titleWrap, questionToggle, state.expandedQuestion);
      });
      titleWrap.appendChild(questionToggle);
      body.appendChild(titleWrap);

      if (typeof question.detail === 'string' && question.detail.trim() !== '') {
        var detail = document.createElement('div');
        detail.className = 'question-detail assistant-body';
        detail.innerHTML = assistantMarkdown.renderMarkdown(question.detail);
        enhanceLazyMedia(detail);
        body.appendChild(detail);
      }

      var options = document.createElement('div');
      options.className = 'question-options';
      options.setAttribute('role', question.multiSelect === true ? 'group' : 'radiogroup');
      var hasOptions = Array.isArray(question.options) && question.options.length > 0;
      if (hasOptions) {
        question.options.forEach(function (option, optionIndex) {
          var display = parseRecommendedLabel(option.label);
          var selected = draft.selected.indexOf(option.label) >= 0;
          var hasDescription = typeof option.description === 'string' && option.description.trim() !== '';
          var descriptionId = 'activeQuestionOptionDescription-' + optionIndex;
          var row = document.createElement('div');
          row.className = 'question-option-row' + (selected && question.multiSelect !== true ? ' is-selected' : '');
          row.setAttribute('data-question-option-index', String(optionIndex));
          if (state.expandedOptions[optionIndex] === true) row.setAttribute('data-expanded', '');
          var button = document.createElement('button');
          button.type = 'button';
          button.className = 'question-option';
          button.setAttribute('role', question.multiSelect === true ? 'checkbox' : 'radio');
          button.setAttribute('aria-checked', selected ? 'true' : 'false');
          button.setAttribute('data-question-option-index', String(optionIndex));
          button.setAttribute('aria-label', display.label);
          if (hasDescription) button.setAttribute('aria-describedby', descriptionId);
          var mark = document.createElement('span');
          mark.className = 'question-option-mark' + (question.multiSelect === true ? ' is-checkbox' : ' is-number') + (selected && question.multiSelect === true ? ' is-checked' : '');
          mark.setAttribute('aria-hidden', 'true');
          mark.innerHTML = question.multiSelect === true
            ? (selected ? '<svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>' : '')
            : String(optionIndex + 1);
          button.appendChild(mark);
          var copy = document.createElement('span');
          copy.className = 'question-option-copy';
          var line = document.createElement('span');
          line.className = 'question-option-line';
          var label = document.createElement('span');
          label.className = 'question-option-label';
          label.textContent = display.label;
          line.appendChild(label);
          if (display.recommended) {
            var badge = document.createElement('span');
            badge.className = 'question-recommended';
            badge.textContent = '推荐';
            line.appendChild(badge);
          }
          copy.appendChild(line);
          if (hasDescription) {
            var description = document.createElement('span');
            description.className = 'question-option-description';
            description.id = descriptionId;
            description.textContent = option.description;
            copy.appendChild(description);
          }
          button.appendChild(copy);
          button.addEventListener('click', function () {
            if (state.settled) return;
            var current = state.drafts[state.index];
            if (question.multiSelect === true) {
              var at = current.selected.indexOf(option.label);
              current.selected = at >= 0
                ? current.selected.filter(function (item) { return item !== option.label; })
                : current.selected.concat([option.label]);
            } else {
              current.selected = [option.label];
              current.custom = '';
            }
            current.skipped = false;
            state.error = '';
            // 与 DSH 一致：单选非末题自动前进；多选和单选末题原地更新状态，
            // 不重建 DOM，保留焦点、滚动位置与已展开的长文本。
            if (question.multiSelect !== true && state.index < state.questions.length - 1) {
              state.index += 1;
              renderQuestionCard(state);
            } else {
              syncQuestionCardState(state);
            }
          });
          button.addEventListener('keydown', function (event) {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            submitQuestionBatch(state);
          });
          row.appendChild(button);
          if (hasDescription) {
            var descriptionToggle = document.createElement('button');
            descriptionToggle.type = 'button';
            descriptionToggle.className = 'question-card-icon-btn question-copy-toggle question-description-toggle';
            var descriptionExpanded = state.expandedOptions[optionIndex] === true;
            descriptionToggle.setAttribute('aria-label', descriptionExpanded ? '收起' : '展开');
            descriptionToggle.title = descriptionExpanded ? '收起' : '展开';
            descriptionToggle.setAttribute('aria-expanded', descriptionExpanded ? 'true' : 'false');
            descriptionToggle.setAttribute('aria-controls', descriptionId);
            descriptionToggle.setAttribute('aria-describedby', descriptionId);
            descriptionToggle.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg>';
            descriptionToggle.addEventListener('click', function () {
              var open = !row.hasAttribute('data-expanded');
              state.expandedOptions[optionIndex] = open;
              setQuestionCopyExpanded(row, descriptionToggle, open);
            });
            row.appendChild(descriptionToggle);
          }
          options.appendChild(row);
        });

        // DSH 把带选项题目的自定义回答做成同一选项列表里的内联行：
        // 多选沿用复选框，单选使用铅笔图标；聚焦或输入时高亮，输入法/Enter 规则不变。
        var customRow = document.createElement('div');
        customRow.className = 'question-custom-row';
        if (draft.custom !== '') customRow.classList.add('is-active');
        if (question.multiSelect !== true && draft.selected.length > 0) customRow.classList.add('is-yielded');
        var customMark = document.createElement('span');
        customMark.className = 'question-option-mark ' + (question.multiSelect === true ? 'is-checkbox' : 'is-number');
        customMark.setAttribute('aria-hidden', 'true');
        if (question.multiSelect === true) {
          if (draft.custom !== '') customMark.classList.add('is-checked');
          customMark.innerHTML = draft.custom !== '' ? '<svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>' : '';
        } else {
          customMark.innerHTML = '<svg class="icon question-edit-icon" aria-hidden="true"><use href="#i-pencil"/></svg>';
        }
        customRow.appendChild(customMark);
        customRow.appendChild(createQuestionAnswerField(state, question, draft, 'inline'));
        options.appendChild(customRow);
      } else {
        options.appendChild(createQuestionAnswerField(state, question, draft, 'block'));
      }
      body.appendChild(options);
      card.appendChild(body);

      var footer = document.createElement('footer');
      footer.className = 'question-card-footer';
      var pager = document.createElement('div');
      pager.className = 'question-pager';
      var previous = document.createElement('button');
      previous.type = 'button';
      previous.className = 'question-card-icon-btn question-pager-prev';
      previous.setAttribute('aria-label', '上一题');
      previous.title = '上一题';
      previous.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-chevron-right"/></svg>';
      previous.addEventListener('click', function () {
        if (state.index <= 0) return;
        state.index -= 1;
        state.error = '';
        renderQuestionCard(state);
      });
      pager.appendChild(previous);
      var progress = document.createElement('span');
      progress.className = 'question-progress';
      progress.textContent = (state.index + 1) + ' / ' + state.questions.length;
      pager.appendChild(progress);
      var next = document.createElement('button');
      next.type = 'button';
      next.className = 'question-card-icon-btn question-pager-next';
      next.setAttribute('aria-label', '下一题');
      next.title = '下一题';
      next.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-chevron-right"/></svg>';
      next.addEventListener('click', function () {
        if (state.index >= state.questions.length - 1) return;
        state.index += 1;
        state.error = '';
        renderQuestionCard(state);
      });
      pager.appendChild(next);
      footer.appendChild(pager);
      var feedback = document.createElement('div');
      feedback.className = 'question-feedback';
      feedback.setAttribute('role', 'status');
      feedback.setAttribute('aria-live', 'polite');
      feedback.textContent = state.error || '';
      footer.appendChild(feedback);
      var actions = document.createElement('div');
      actions.className = 'question-footer-actions';
      var skip = document.createElement('button');
      skip.type = 'button';
      skip.className = 'question-btn question-skip';
      skip.textContent = '跳过';
      skip.addEventListener('click', function () { skipQuestion(state); });
      actions.appendChild(skip);
      var proceed = document.createElement('button');
      proceed.type = 'button';
      proceed.className = 'question-btn question-btn-primary question-continue';
      proceed.addEventListener('click', function () { continueQuestionFlow(state); });
      actions.appendChild(proceed);
      footer.appendChild(actions);
      card.appendChild(footer);
      questionCardHost.appendChild(card);
      state.root = card;
      syncQuestionCardState(state, false);
      focusQuestionCard(state, focusTarget);
    }

    function continueQuestionFlow(state) {
      if (!state || state.settled) return;
      var draft = state.drafts[state.index];
      if (!questionDraftAnswered(draft)) {
        state.error = '请选择一个选项或填写自定义答案。';
        syncQuestionCardState(state, true);
        return;
      }
      if (state.index < state.questions.length - 1) {
        state.index += 1;
        state.error = '';
        renderQuestionCard(state);
        return;
      }
      submitQuestionBatch(state);
    }

    function submitQuestionBatch(state) {
      if (!state || state.settled) return;
      var missing = -1;
      for (var i = 0; i < state.questions.length; i++) {
        if (!questionDraftComplete(state.drafts[i])) { missing = i; break; }
      }
      if (missing >= 0) {
        state.index = missing;
        state.error = '请先完成这道问题。';
        renderQuestionCard(state);
        return;
      }
      var answers = state.questions.map(function (question, index) {
        return submittedQuestionAnswer(question, state.drafts[index]);
      });
      finishQuestionCard(state, { ok: true, answers: answers });
    }

    function skipQuestion(state) {
      if (!state || state.settled) return;
      var draft = state.drafts[state.index];
      draft.selected = [];
      draft.custom = '';
      draft.skipped = true;
      state.error = '';
      if (state.index < state.questions.length - 1) {
        state.index += 1;
        renderQuestionCard(state);
        return;
      }
      submitQuestionBatch(state);
    }

    function openQuestionCard(questions, signal) {
      return new Promise(function (resolve) {
        if (activeQuestionState) {
          finishQuestionCard(activeQuestionState, {
            ok: false,
            error: questionAbortError('ASK_CANCELLED', 'the user cancelled ask_user_question')
          });
        }
        closeModelPicker(false);
        closeUsagePopover(false);
        closeWorkspacePicker(false);
        var state = {
          questions: questions,
          index: 0,
          drafts: questions.map(newQuestionDraft),
          busy: false,
          error: '',
          minimized: false,
          expandedIndex: 0,
          expandedQuestion: false,
          expandedOptions: Object.create(null),
          settled: false,
          resolve: resolve,
          root: null,
          signal: signal || null,
          onAbort: null
        };
        activeQuestionState = state;
        if (state.signal) {
          state.onAbort = function () {
            finishQuestionCard(state, {
              ok: false,
              error: questionAbortError('ASK_ABORTED', 'ask_user_question was aborted before the user answered')
            });
          };
          if (state.signal.aborted) {
            activeQuestionState = null;
            resolve({ ok: false, error: questionAbortError('ASK_ABORTED', 'ask_user_question was aborted before the user answered') });
            return;
          }
          state.signal.addEventListener('abort', state.onAbort, { once: true });
        }
        composerHost.classList.add('is-question-open');
        questionCardHost.hidden = false;
        renderQuestionCard(state);
      });
    }

    function questionToolPresentation(call) {
      if (call.name !== 'ask_user_question') {
        return {
          title: call.name || '工具',
          summary: call.result ? (call.result.isError ? '失败' : '已完成') : '运行中',
          stateClass: call.result ? (call.result.isError ? 'is-error' : 'is-done') : 'is-running',
          body: call.result ? (call.result.text || '') : (call.arguments || '')
        };
      }
      var validation = validateAskUserQuestionArguments(call.arguments);
      var result = call.result || null;
      var summary = '等待回答';
      var stateClass = 'is-running';
      var body = validation.ok ? validation.questions.map(questionAnswerHeading).join('\n\n') : call.arguments;
      if (result) {
        if (result.isError) {
          var code = result.error && result.error.code;
          summary = code === 'ASK_CANCELLED' ? '已取消' : (code === 'ASK_ABORTED' ? '已中断' : '失败');
          stateClass = code === 'ASK_ABORTED' ? 'is-stopped' : (code === 'ASK_CANCELLED' ? 'is-done' : 'is-error');
          body = result.text || '';
        } else {
          var parsedAnswers = askAnswersFromResultText(result.text);
          if (validation.ok && parsedAnswers) {
            var answered = parsedAnswers.answers.filter(function (answer) {
              return answer.selected.length > 0 || (answer.custom !== undefined && answer.custom !== '');
            }).length;
            summary = answered + '/' + parsedAnswers.answers.length + ' 已回答';
            body = questionAnswerCopyText(validation.questions, parsedAnswers.answers);
          } else {
            summary = '已结束';
            body = result.text || '';
          }
          stateClass = 'is-done';
        }
      }
      return { title: '提问', summary: summary, stateClass: stateClass, body: body };
    }

    function appendQuestionToolRow(container, call) {
      var presentation = questionToolPresentation(call);
      var wrapper = appendProcessDisclosure(container, {
        icon: 'question',
        title: presentation.title || '提问',
        summary: presentation.summary,
        body: presentation.body
      });
      wrapper.classList.add('question-tool-row', presentation.stateClass);
      wrapper.setAttribute('data-tool', 'ask_user_question');
      wrapper.setAttribute('data-call-id', call.id || '');
      return wrapper;
    }

    function updateQuestionToolRow(wrapper, call) {
      if (!wrapper) return;
      var presentation = questionToolPresentation(call);
      wrapper.classList.remove('is-running', 'is-done', 'is-error', 'is-stopped');
      wrapper.classList.add(presentation.stateClass);
      var summary = wrapper.querySelector('.process-summary');
      if (summary) summary.textContent = presentation.summary;
      var options = wrapper._processOptions;
      if (options) {
        options.summary = presentation.summary;
        options.body = presentation.body;
      }
      var pre = wrapper.querySelector('.process-body pre');
      if (pre && !wrapper.querySelector('.process-body').hidden) pre.textContent = presentation.body;
    }

    function renderStoredToolCalls(element, message) {
      var detail = element.querySelector('.assistant-process-detail');
      if (!detail || !Array.isArray(message.toolCalls)) return;
      message.toolCalls.forEach(function (call) {
        appendQuestionToolRow(detail, call);
      });
    }

    function createQuestionAnswerBubble(message) {
      var outer = document.createElement('div');
      outer.className = 'question-answer-turn';
      outer.setAttribute('role', 'group');
      outer.setAttribute('aria-label', '问题与回答');
      if (typeof message.callId === 'string' && message.callId) outer.setAttribute('data-question-reply', message.callId);
      var bubbleWidth = document.createElement('div');
      bubbleWidth.className = 'question-answer-bubble-width';
      var bubble = document.createElement('div');
      bubble.className = 'question-answer-bubble';
      var questions = Array.isArray(message.questions) ? message.questions : [];
      if (!questions.length) {
        var fallbackText = document.createElement('p');
        fallbackText.className = 'question-answer-text';
        fallbackText.textContent = message.content || '';
        bubble.appendChild(fallbackText);
      } else {
        var details = document.createElement('dl');
        details.className = 'question-answer-details';
        questions.forEach(function (question) {
          var item = document.createElement('div');
          item.className = 'question-answer-item';
          var term = document.createElement('dt');
          term.className = 'question-answer-question';
          if (question.header && question.header !== question.question) {
            var header = document.createElement('span');
            header.className = 'question-answer-header';
            header.textContent = question.header;
            term.appendChild(header);
          }
          var questionText = document.createElement('span');
          questionText.textContent = question.question;
          term.appendChild(questionText);
          item.appendChild(term);
          var values = questionAnswerValues(message.answers || [], question.id);
          var answer = document.createElement('dd');
          answer.className = 'question-answer-answer' + (values.length ? '' : ' is-skipped');
          answer.textContent = values.length ? values.join(', ') : '已跳过';
          item.appendChild(answer);
          details.appendChild(item);
        });
        bubble.appendChild(details);
      }
      bubbleWidth.appendChild(bubble);
      outer.appendChild(bubbleWidth);
      var actions = document.createElement('div');
      actions.className = 'message-actions question-answer-actions';
      actions.setAttribute('role', 'group');
      actions.setAttribute('aria-label', '回答操作');
      appendMessageTime(actions, message.time);
      appendCopyAction(actions, questionAnswerCopyText(questions, message.answers || []));
      outer.appendChild(actions);
      return outer;
    }

    return {
      validateAskUserQuestionArguments: validateAskUserQuestionArguments,
      askQuestionsFromArguments: askQuestionsFromArguments,
      askAnswersFromResultText: askAnswersFromResultText,
      questionAnswerCopyText: questionAnswerCopyText,
      openQuestionCard: openQuestionCard,
      appendQuestionToolRow: appendQuestionToolRow,
      updateQuestionToolRow: updateQuestionToolRow,
      renderStoredToolCalls: renderStoredToolCalls,
      createQuestionAnswerBubble: createQuestionAnswerBubble
    };
  }

  window.ZBAIQuestionUI = { create: create };
})();
