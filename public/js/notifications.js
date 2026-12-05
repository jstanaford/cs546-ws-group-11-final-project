// extra 2.b, the read toggle. this is our ajax form. the markup already has a working form
// in each row, so this takes it over and posts the same thing with fetch, then rewrites just
// that row. without this the page reloads and you lose your place in a long list

const errorBox = document.getElementById('notification-error');
const unreadCountBox = document.getElementById('unread-count');

const showProblem = (message) => {
  if (errorBox === null) {
    return;
  }

  errorBox.textContent = message;
  errorBox.hidden = false;
};

const clearProblem = () => {
  if (errorBox === null) {
    return;
  }

  errorBox.textContent = '';
  errorBox.hidden = true;
};

// the row carries its own state in a class and in two bits of text, so flipping it means
// touching all three. doing it here keeps the server answer small
const applyState = (row, isRead) => {
  let stateCell = row.querySelector('.notification-state');
  let toggleButton = row.querySelector('.read-toggle-form button');
  let hiddenField = row.querySelector('.read-toggle-form input[name="isRead"]');

  if (isRead) {
    row.classList.remove('is-unread');
    row.classList.add('is-read');
  } else {
    row.classList.remove('is-read');
    row.classList.add('is-unread');
  }

  if (stateCell !== null) {
    stateCell.textContent = isRead ? 'read' : 'unread';
  }
  if (toggleButton !== null) {
    toggleButton.textContent = isRead ? 'Mark unread' : 'Mark read';
  }
  // the next click has to send the opposite of what the row is now
  if (hiddenField !== null) {
    hiddenField.value = isRead ? 'false' : 'true';
  }
};

const toggleForms = document.querySelectorAll('.read-toggle-form');

toggleForms.forEach((form) => {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearProblem();

    let row = form.closest('.notification-row');
    let hiddenField = form.querySelector('input[name="isRead"]');
    let toggleButton = form.querySelector('button');

    if (row === null || hiddenField === null) {
      showProblem('Something is wrong with this row. Reload the page and try again.');
      return;
    }

    // a second click while the first one is still going would send the same value twice
    if (toggleButton !== null) {
      toggleButton.disabled = true;
    }

    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({isRead: hiddenField.value === 'true'})
      });

      const answer = await response.json();

      if (!response.ok) {
        showProblem(answer.error || 'That did not save. Try again.');
        return;
      }

      applyState(row, answer.isRead);

      if (unreadCountBox !== null) {
        unreadCountBox.textContent = answer.unreadCount;
      }
    } catch {
      // the fetch itself failed, so there is no answer to read a message out of
      showProblem('Could not reach the server. Check your connection and try again.');
    } finally {
      if (toggleButton !== null) {
        toggleButton.disabled = false;
      }
    }
  });
});
