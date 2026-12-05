
/* global $ */
// checks for the admin equipment forms, only here to save a round trip. the server checks
// all of it again, because anything out here can be turned off

// forms that go through the normal submit, just checked first
$(".check-form").on("submit", function(event){
  let form = $(this);
  let problem = null;

  // going through every field in the form
  let fields = form.find("input, select, textarea");
  for(let j=0; j<fields.length; j++){
    let field = $(fields[j]);
    let value = field.val().trim();

    // the label text is used to name the field in the message
    let name = $("label[for='"+field.attr("id")+"']").text();

    if(field.prop("required") && value.length===0){
      problem = "Please fill in "+name+".";
      break;
    }

    // these have to match the ranges in data/categories.js
    if(field.attr("type")==="number" && value.length>0){
      let num = Number(value);
      if(isNaN(num) || !Number.isInteger(num)){
        problem = name+" has to be a whole number.";
        break;
      }
      if(num<Number(field.attr("min")) || num>Number(field.attr("max"))){
        problem = name+" has to be between "+field.attr("min")+" and "+field.attr("max")+".";
        break;
      }
    }
  }

  if(problem!==null){
    event.preventDefault();

    // the server error box has the same id, so there is only ever one error on the page
    if($("#client-error").length===0){
      form.before("<p id='client-error' class='error'></p>");
    }
    $("#client-error").text(problem);
  }
});

// these forms are sent without reloading the page and show the error where it happened
$(".ajax-form").on("submit", function(event){
  event.preventDefault();
  let form = $(this);
  let problem = null;

  // going through every field in the form
  let fields = form.find("input, select, textarea");
  for(let j=0; j<fields.length; j++){
    let field = $(fields[j]);
    let value = field.val().trim();

    // the label text is used to name the field in the message
    let name = $("label[for='"+field.attr("id")+"']").text();

    if(field.prop("required") && value.length===0){
      problem = "Please fill in "+name+".";
      break;
    }
  }

  // something is wrong in the form, so show it and do not send anything
  if(problem!==null){
    if($("#client-error").length===0){
      form.before("<p id='client-error' class='error'></p>");
    }
    $("#client-error").text(problem);
    return;
  }

  // nothing wrong in the form, so send it to the server
  let body = {};
  for(let j=0; j<fields.length; j++){
    body[$(fields[j]).attr("name")] = $(fields[j]).val();
  }

  let requestConfig = {
    method: "POST",
    url: form.attr("action"),
    contentType: "application/json",
    data: JSON.stringify(body)
  };

  $.ajax(requestConfig).then(
    function(){
      // the status changed, so reload to show the new page
      window.location.reload();
    },
    function(jqXHR){
      // jQuery turns a json answer into jqXHR.responseJSON by itself
      let message = "Something went wrong, please try again.";
      if(jqXHR.status===0){
        message = "Could not reach the server, please try again.";
      }
      if(jqXHR.responseJSON && jqXHR.responseJSON.error){
        message = jqXHR.responseJSON.error;
      }

      if($("#client-error").length===0){
        form.before("<p id='client-error' class='error'></p>");
      }
      $("#client-error").text(message);
    }
  );
});
