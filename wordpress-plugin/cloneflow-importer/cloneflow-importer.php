<?php
/**
 * Plugin Name: CloneFlow Importer
 * Plugin URI: https://cloneflow.io
 * Description: Import cloned websites from CloneFlow into WordPress with Elementor support
 * Version: 1.0.0
 * Author: CloneFlow
 * Requires at least: 6.0
 * Requires PHP: 7.4
 */

if (!defined('ABSPATH')) {
    exit;
}

class CloneFlow_Importer {
    
    private static $instance = null;
    
    public static function get_instance() {
        if (null === self::$instance) {
            self::$instance = new self();
        }
        return self::$instance;
    }
    
    private function __construct() {
        add_action('admin_menu', array($this, 'add_admin_menu'));
        add_action('rest_api_init', array($this, 'register_rest_routes'));
        add_action('admin_enqueue_scripts', array($this, 'enqueue_admin_scripts'));
        add_action('wp_ajax_cloneflow_import', array($this, 'handle_import'));
    }
    
    public function add_admin_menu() {
        add_menu_page(
            'CloneFlow Import',
            'CloneFlow',
            'manage_options',
            'cloneflow-import',
            array($this, 'render_import_page'),
            'dashicons-download',
            30
        );
    }
    
    public function register_rest_routes() {
        register_rest_route('cloneflow/v1', '/import', array(
            'methods' => 'POST',
            'callback' => array($this, 'api_import'),
            'permission_callback' => function() {
                return current_user_can('manage_options');
            }
        ));
        
        register_rest_route('cloneflow/v1', '/status', array(
            'methods' => 'GET',
            'callback' => array($this, 'api_status'),
            'permission_callback' => '__return_true'
        ));
    }
    
    public function enqueue_admin_scripts($hook) {
        if ($hook !== 'toplevel_page_cloneflow-import') {
            return;
        }
        
        wp_enqueue_style(
            'cloneflow-admin',
            plugin_dir_url(__FILE__) . 'assets/admin.css',
            array(),
            '1.0.0'
        );
        
        wp_enqueue_script(
            'cloneflow-admin',
            plugin_dir_url(__FILE__) . 'assets/admin.js',
            array('jquery'),
            '1.0.0',
            true
        );
        
        wp_localize_script('cloneflow-admin', 'cloneflowData', array(
            'ajaxUrl' => admin_url('admin-ajax.php'),
            'nonce' => wp_create_nonce('cloneflow_import'),
            'restUrl' => rest_url('cloneflow/v1/')
        ));
    }
    
    public function render_import_page() {
        ?>
        <div class="wrap cloneflow-wrap">
            <h1>CloneFlow Importer</h1>
            <p>Import cloned websites from CloneFlow into WordPress with Elementor.</p>
            
            <div class="cloneflow-card">
                <h2>Import Elementor JSON</h2>
                <p>Paste your Elementor JSON data from CloneFlow or upload a JSON file.</p>
                
                <div class="cloneflow-form">
                    <div class="form-group">
                        <label for="page_title">Page Title</label>
                        <input type="text" id="page_title" name="page_title" class="regular-text" placeholder="My Cloned Page">
                    </div>
                    
                    <div class="form-group">
                        <label for="elementor_json">Elementor JSON</label>
                        <textarea id="elementor_json" name="elementor_json" rows="15" class="large-text code"></textarea>
                    </div>
                    
                    <div class="form-group">
                        <label>Or Upload JSON File</label>
                        <input type="file" id="json_file" accept=".json" />
                    </div>
                    
                    <div class="form-actions">
                        <button type="button" id="import_btn" class="button button-primary button-large">
                            Import to WordPress
                        </button>
                    </div>
                    
                    <div id="import_status" class="cloneflow-status" style="display: none;"></div>
                </div>
            </div>
            
            <div class="cloneflow-card">
                <h2>Connection Info</h2>
                <p>Use this URL in CloneFlow to send imports directly:</p>
                <code><?php echo esc_url(rest_url('cloneflow/v1/import')); ?></code>
            </div>
        </div>
        <?php
    }
    
    public function handle_import() {
        check_ajax_referer('cloneflow_import', 'nonce');
        
        if (!current_user_can('manage_options')) {
            wp_send_json_error(array('message' => 'Permission denied'));
        }
        
        $title = sanitize_text_field($_POST['title'] ?? 'Imported Page');
        $json_data = wp_unslash($_POST['json_data'] ?? '');
        
        if (empty($json_data)) {
            wp_send_json_error(array('message' => 'No JSON data provided'));
        }
        
        $result = $this->import_elementor_page($title, $json_data);
        
        if (is_wp_error($result)) {
            wp_send_json_error(array('message' => $result->get_error_message()));
        }
        
        wp_send_json_success($result);
    }
    
    public function api_import($request) {
        $params = $request->get_json_params();
        
        $title = sanitize_text_field($params['title'] ?? 'Imported Page');
        $json_data = $params['elementor_data'] ?? '';
        $wp_meta = $params['wp_meta'] ?? null;
        
        if (empty($json_data)) {
            return new WP_Error('no_data', 'No Elementor data provided', array('status' => 400));
        }
        
        $result = $this->import_elementor_page($title, $json_data, $wp_meta);
        
        if (is_wp_error($result)) {
            return $result;
        }
        
        return new WP_REST_Response($result, 200);
    }
    
    public function api_status() {
        return new WP_REST_Response(array(
            'status' => 'ok',
            'plugin' => 'CloneFlow Importer',
            'version' => '1.0.0',
            'elementor' => defined('ELEMENTOR_VERSION') ? ELEMENTOR_VERSION : 'not installed'
        ), 200);
    }
    
    private function import_elementor_page($title, $json_data, $wp_meta = null) {
        // Check if Elementor is active
        if (!did_action('elementor/loaded')) {
            return new WP_Error('elementor_not_active', 'Elementor plugin is not active');
        }
        
        // Parse JSON data
        $data = json_decode($json_data, true);
        if (json_last_error() !== JSON_ERROR_NONE) {
            return new WP_Error('invalid_json', 'Invalid JSON data: ' . json_last_error_msg());
        }
        
        // Extract content array
        $elementor_content = $data;
        if (isset($data['content'])) {
            $elementor_content = $data['content'];
        }
        
        // Create the page
        $page_id = wp_insert_post(array(
            'post_title' => $title,
            'post_status' => 'draft',
            'post_type' => 'page',
            'post_content' => ''
        ));
        
        if (is_wp_error($page_id)) {
            return $page_id;
        }
        
        // Set Elementor meta
        update_post_meta($page_id, '_elementor_edit_mode', 'builder');
        update_post_meta($page_id, '_elementor_template_type', 'wp-page');
        update_post_meta($page_id, '_elementor_version', ELEMENTOR_VERSION);
        update_post_meta($page_id, '_elementor_data', wp_json_encode($elementor_content));
        
        // Set page settings for full width
        update_post_meta($page_id, '_elementor_page_settings', array(
            'layout' => 'elementor_header_footer',
            'hide_title' => 'yes'
        ));
        
        // Apply additional WP meta if provided
        if ($wp_meta && is_array($wp_meta)) {
            foreach ($wp_meta as $key => $value) {
                if (strpos($key, '_elementor') === 0) {
                    update_post_meta($page_id, $key, $value);
                }
            }
        }
        
        // Clear Elementor cache
        if (class_exists('\Elementor\Plugin')) {
            \Elementor\Plugin::$instance->files_manager->clear_cache();
        }
        
        return array(
            'success' => true,
            'page_id' => $page_id,
            'edit_url' => admin_url("post.php?post={$page_id}&action=elementor"),
            'view_url' => get_permalink($page_id),
            'message' => "Page '{$title}' imported successfully!"
        );
    }
}

// Initialize plugin
CloneFlow_Importer::get_instance();
