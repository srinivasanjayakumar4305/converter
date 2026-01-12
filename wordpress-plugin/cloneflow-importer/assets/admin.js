(function ($) {
    'use strict';

    $(document).ready(function () {
        var $importBtn = $('#import_btn');
        var $status = $('#import_status');
        var $jsonTextarea = $('#elementor_json');
        var $fileInput = $('#json_file');
        var $titleInput = $('#page_title');

        // Handle file upload
        $fileInput.on('change', function (e) {
            var file = e.target.files[0];
            if (!file) return;

            var reader = new FileReader();
            reader.onload = function (e) {
                $jsonTextarea.val(e.target.result);
            };
            reader.readAsText(file);
        });

        // Handle import
        $importBtn.on('click', function () {
            var jsonData = $jsonTextarea.val().trim();
            var title = $titleInput.val().trim() || 'Imported Page';

            if (!jsonData) {
                showStatus('Please provide Elementor JSON data', 'error');
                return;
            }

            // Validate JSON
            try {
                JSON.parse(jsonData);
            } catch (e) {
                showStatus('Invalid JSON format: ' + e.message, 'error');
                return;
            }

            showStatus('Importing page...', 'loading');
            $importBtn.prop('disabled', true).text('Importing...');

            $.ajax({
                url: cloneflowData.ajaxUrl,
                method: 'POST',
                data: {
                    action: 'cloneflow_import',
                    nonce: cloneflowData.nonce,
                    title: title,
                    json_data: jsonData
                },
                success: function (response) {
                    if (response.success) {
                        var data = response.data;
                        showStatus(
                            data.message + '<br><br>' +
                            '<a href="' + data.edit_url + '" class="button button-primary" target="_blank">Edit with Elementor</a> ' +
                            '<a href="' + data.view_url + '" class="button" target="_blank">View Page</a>',
                            'success'
                        );
                    } else {
                        showStatus('Import failed: ' + response.data.message, 'error');
                    }
                },
                error: function (xhr, status, error) {
                    showStatus('Request failed: ' + error, 'error');
                },
                complete: function () {
                    $importBtn.prop('disabled', false).text('Import to WordPress');
                }
            });
        });

        function showStatus(message, type) {
            $status
                .removeClass('success error loading')
                .addClass(type)
                .html(message)
                .show();
        }
    });
})(jQuery);
