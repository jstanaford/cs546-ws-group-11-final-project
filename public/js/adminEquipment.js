/* global $ */
// checks for the admin equipment forms, only here to save a round trip. the server checks
// all of it again, because anything out here can be turned off

// forms that go through the normal submit, just checked first
$('.check-form').on('submit', function (event) {
  let form = $(this);
  let problem = null;

  // going through every field in the form
  let fields = form.find('input, select, textarea');
  for (let j = 0; j < fields.length; j++) {
    let field = $(fields[j]);
    let value = field.val().trim();

    // the label text is used to name the field in the message
    let name = $("label[for='" + field.attr('id') + "']").text();

    if (field.prop('required') && value.length === 0) {
      problem = 'Please fill in ' + name + '.';
      break;
    }

    // these have to match the ranges in data/categories.js
    if (field.attr('type') === 'number' && value.length > 0) {
      let num = Number(value);
      if (isNaN(num) || !Number.isInteger(num)) {
        problem = name + ' has to be a whole number.';
        break;
      }
      if (num < Number(field.attr('min')) || num > Number(field.attr('max'))) {
        problem =
          name + ' has to be between ' + field.attr('min') + ' and ' + field.attr('max') + '.';
        break;
      }
    }
  }

  if (problem !== null) {
    event.preventDefault();

    // the server error box has the same id, so there is only ever one error on the page
    if ($('#client-error').length === 0) {
      form.before("<p id='client-error' class='error'></p>");
    }
    $('#client-error').text(problem);
  }
});

// taking an item out of service. this one is sent without leaving the page. the server answers
// with the new status and the new service history line and the page updates itself
$('#out-of-service-form').on('submit', function (event) {
  event.preventDefault();
  let form = $(this);
  // removing previous errors
  $('.error').remove();

  let successp = $('#client-success');
  successp.hide();
  let condition = $('#oosCondition').val().trim();
  let note = $('#oosNote').val().trim();
  if (condition.length === 0) {
    form.before("<p class='error'>Please fill in Condition.</p>");
    return;
  }
  if (note.length === 0) {
    form.before("<p class='error'>Please fill in Note.</p>");
    return;
  }

  // nothing wrong in the form, so send it to the server
  let requestConfig = {
    method: 'POST',
    url: form.attr('action'),
    contentType: 'application/json',
    data: JSON.stringify({condition: condition, note: note})
  };

  $.ajax(requestConfig).then(
    function (result) {
      // the new status and condition, and the actions that fit the new status
      $('#item-status').text(result.status);
      $('#item-condition').text(result.condition);
      $('#out-of-service-box').hide();
      $('#return-to-service-box').hide();
      $('#retire-box').hide();
      if (result.status === 'available') {
        $('#out-of-service-box').show();
        $('#retire-box').show();
      }
      if (result.status === 'outOfService') {
        $('#return-to-service-box').show();
        $('#retire-box').show();
      }
      // the new line at the top of the service history
      let entry = result.entry;
      let row = $('<tr></tr>');
      row.append($('<td></td>').text(entry.recordedAt));
      row.append($('<td></td>').text(entry.eventType));
      row.append($('<td></td>').text(entry.condition));
      row.append($('<td></td>').text(entry.note));
      row.append($('<td></td>').text(entry.recordedBy));

      let historybody = $('#history-body');
      historybody.prepend(row);
      $('#no-history').hide();

      $('#history-table').show();

      // empty the form for the next time and say it worked
      $('#oosCondition').val('');
      $('#oosNote').val('');
      successp.text('Saved. This item is now ' + result.status + '.');
      successp.show();
    },
    function (jqXHR) {
      // jQuery turns a json answer into jqXHR.responseJSON by itself
      let message = 'Could not reach the server, please try again.';
      if (jqXHR.responseJSON && jqXHR.responseJSON.error) {
        message = jqXHR.responseJSON.error;
      }

      form.before("<p class='error'></p>");

      form.prev('.error').text(message);
    }
  );
});

// returning an item to service, the same way
$('#return-to-service-form').on('submit', function (event) {
  event.preventDefault();
  let form = $(this);
  // removing previous errors
  $('.error').remove();

  let successp = $('#client-success');
  successp.hide();
  let condition = $('#rtsCondition').val().trim();
  let note = $('#rtsNote').val().trim();
  if (condition.length === 0) {
    form.before("<p class='error'>Please fill in Condition After Repair.</p>");
    return;
  }

  // nothing wrong in the form, so send it to the server
  let requestConfig = {
    method: 'POST',
    url: form.attr('action'),
    contentType: 'application/json',
    data: JSON.stringify({condition: condition, note: note})
  };

  $.ajax(requestConfig).then(
    function (result) {
      // the new status and condition, and the actions that fit the new status.
      // if people were waiting the item is now on offer, so none of the actions fit
      $('#item-status').text(result.status);
      $('#item-condition').text(result.condition);
      $('#out-of-service-box').hide();
      $('#return-to-service-box').hide();
      $('#retire-box').hide();
      if (result.status === 'available') {
        $('#out-of-service-box').show();
        $('#retire-box').show();
      }
      if (result.status === 'outOfService') {
        $('#return-to-service-box').show();
        $('#retire-box').show();
      }
      // the new line at the top of the service history
      let entry = result.entry;
      let row = $('<tr></tr>');
      row.append($('<td></td>').text(entry.recordedAt));
      row.append($('<td></td>').text(entry.eventType));
      row.append($('<td></td>').text(entry.condition));
      row.append($('<td></td>').text(entry.note));
      row.append($('<td></td>').text(entry.recordedBy));

      let historybody = $('#history-body');
      historybody.prepend(row);
      $('#no-history').hide();

      $('#history-table').show();

      // empty the form for the next time and say it worked
      $('#rtsCondition').val('');
      $('#rtsNote').val('');

      successp.text('Saved. This item is now ' + result.status + '.');
      successp.show();
    },
    function (jqXHR) {
      // jQuery turns a json answer into jqXHR.responseJSON by itself
      let message = 'Could not reach the server, please try again.';
      if (jqXHR.responseJSON && jqXHR.responseJSON.error) {
        message = jqXHR.responseJSON.error;
      }

      form.before("<p class='error'></p>");

      form.prev('.error').text(message);
    }
  );
});
