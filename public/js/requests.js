const checkoutForm = $('#checkoutForm');

if (checkoutForm.length) {
    checkoutForm.submit(function (event) {
        event.preventDefault();

        let error = $('#error');
        error.hide().text('');

        let confirmation = $('#confirmation');
        confirmation.hide();

        let loanType = $('#loanType').val();
        let agree = $('#agree').is(':checked');

        if (!loanType) {
            error.text('Please select a loan type.');
            error.show();
            return;
        }

        if (!agree) {
            error.text('Please agree to the loan terms.');
            error.show();
            return;
        }

        $.ajax({
            method: 'POST',
            url: checkoutForm.attr('action'),
            contentType: 'application/json',
            data: JSON.stringify({
                loanType: loanType,
                agree: agree
            }),
            success: function (response) {
                confirmation.text(response.message).show();
                checkoutForm[0].reset();
            },
            error: function (xhr) {
                if (xhr.responseJSON && xhr.responseJSON.error) {
                    error.text(xhr.responseJSON.error);
                } else {
                    error.text('An error occurred while submitting request, please resubmit.');
                }
                error.show();
            }
        })
    });
}