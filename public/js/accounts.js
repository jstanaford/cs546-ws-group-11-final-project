// checks for the two account forms, and a confirm on the delete button. the server validates
// all of it again, this is just to save a round trip

const showError = (form, message) => {
  let errorBox = document.getElementById('client-error');

  if (errorBox === null) {
    errorBox = document.createElement('p');
    errorBox.id = 'client-error';
    errorBox.className = 'error';
    form.parentNode.insertBefore(errorBox, form);
  }

  errorBox.textContent = message;
};

const checkNameAndEmail = () => {
  let firstName = document.getElementById('firstName').value.trim();
  let lastName = document.getElementById('lastName').value.trim();
  let email = document.getElementById('email').value.trim();

  if (firstName.length === 0) {
    return 'Please enter a first name.';
  }
  if (lastName.length === 0) {
    return 'Please enter a last name.';
  }
  if (email.length === 0) {
    return 'Please enter an email.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return 'That does not look like an email address.';
  }
  return null;
};

const createForm = document.getElementById('create-account-form');

if (createForm !== null) {
  createForm.addEventListener('submit', (event) => {
    let problem = checkNameAndEmail();

    // these have to match data/users.js. change them there and change them here too
    if (problem === null) {
      let password = document.getElementById('password').value;

      if (password.length < 8) {
        problem = 'The password has to be at least 8 characters.';
      } else if (/\s/.test(password)) {
        problem = 'The password cannot have spaces in it.';
      } else if (!/[A-Z]/.test(password)) {
        problem = 'The password needs at least one uppercase letter.';
      } else if (!/[0-9]/.test(password)) {
        problem = 'The password needs at least one number.';
      }
    }

    if (problem !== null) {
      event.preventDefault();
      showError(createForm, problem);
    }
  });
}

const editForm = document.getElementById('edit-account-form');

if (editForm !== null) {
  editForm.addEventListener('submit', (event) => {
    let problem = checkNameAndEmail();

    if (problem !== null) {
      event.preventDefault();
      showError(editForm, problem);
    }
  });
}

// delete is the one button here you cannot undo, so ask first
let deleteForms = document.querySelectorAll('.delete-form');

deleteForms.forEach((form) => {
  form.addEventListener('submit', (event) => {
    if (
      !window.confirm(
        'Delete this account? If it has any loan history it will be deactivated instead.'
      )
    ) {
      event.preventDefault();
    }
  });
});
