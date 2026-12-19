/* Shared modal choices. Callers supply text and stable choice values. */
(function () {
  "use strict";

  function create(dialog) {
    const title = dialog.querySelector("[data-choice-title]");
    const message = dialog.querySelector("[data-choice-message]");
    const list = dialog.querySelector("[data-choice-list]");
    const actions = dialog.querySelector("[data-choice-actions]");
    const close = dialog.querySelector("[data-choice-close]");
    let pending = null;

    function finish(value) {
      if (!pending) return;
      const resolve = pending;
      pending = null;
      dialog.close();
      list?.replaceChildren();
      actions.replaceChildren();
      resolve(value);
    }

    close.addEventListener("click", () => finish(null));
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      finish(null);
    });
    dialog.addEventListener("close", () => {
      if (pending && !dialog.open) finish(null);
    });
    // Keep application shortcuts from reaching the canvas beneath the modal.
    dialog.addEventListener("keydown", (event) => event.stopPropagation());
    dialog.addEventListener("keyup", (event) => event.stopPropagation());

    return Object.freeze({
      show({ title: heading, message: description, items = [], choices, defaultValue, cancelLabel, closeLabel = cancelLabel }) {
        if (pending) return Promise.reject(new Error("A choice dialog is already open"));
        title.textContent = heading;
        message.textContent = description;
        close.setAttribute("aria-label", closeLabel);
        actions.replaceChildren();
        function choiceButton(choice) {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = choice.label;
          button.dataset.choiceValue = choice.value === null ? "cancel" : String(choice.value);
          button.addEventListener("click", () => finish(choice.value));
          return button;
        }
        let firstAvailable, defaultButton;
        for (const item of items) {
          const button = choiceButton(item);
          button.disabled = Boolean(item.disabled);
          button.style.setProperty("--choice-depth", item.depth || 0);
          if (item.detail) {
            const detail = document.createElement("small");
            detail.textContent = item.detail;
            button.append(detail);
          }
          list.append(button);
          if (!button.disabled && !firstAvailable) firstAvailable = button;
        }
        for (const choice of [...choices, { value: null, label: cancelLabel }]) {
          const button = choiceButton(choice);
          if (choice.value === defaultValue) {
            button.classList.add("primary");
            defaultButton = button;
          }
          actions.append(button);
        }
        return new Promise((resolve) => {
          pending = resolve;
          dialog.showModal();
          message.scrollTop = 0;
          (defaultButton || firstAvailable || actions.firstElementChild).focus();
        });
      },
    });
  }

  window.ChoiceDialog = Object.freeze({ create });
})();
