use std::sync::atomic::{AtomicU64, Ordering};

use tauri::webview::{NewWindowFeatures, NewWindowResponse};
use tauri::{AppHandle, Emitter, Url, WebviewUrl, WebviewWindowBuilder, Wry};

use crate::downloads::handle_download;
use crate::tabs::allow_navigation;

const OPEN_TAB_REQUEST_EVENT: &str = "tab:open-request";

static POPUP_COUNTER: AtomicU64 = AtomicU64::new(1);

/// `window.open` with a size or position (sign-in and account creation flows)
/// expects a real window that can talk back to the page that opened it.
fn is_popup_request(url: &Url, features: &NewWindowFeatures) -> bool {
    features.size().is_some() || features.position().is_some() || url.as_str() == "about:blank"
}

fn open_popup(
    app: &AppHandle,
    url: &Url,
    features: NewWindowFeatures,
) -> NewWindowResponse<Wry> {
    let label = format!("popup-{}", POPUP_COUNTER.fetch_add(1, Ordering::Relaxed));
    let blank: Url = "about:blank".parse().expect("about:blank is a valid URL");

    let built = WebviewWindowBuilder::new(app, label, WebviewUrl::External(blank))
        .window_features(features)
        .title(url.as_str())
        .on_navigation(allow_navigation)
        .on_download(handle_download)
        .on_document_title_changed(|window, title| {
            if let Err(err) = window.set_title(&title) {
                eprintln!("[Kanso] failed to set popup title: {err}");
            }
        })
        .build();

    match built {
        Ok(window) => NewWindowResponse::Create { window },
        Err(err) => {
            eprintln!("[Kanso] failed to open popup: {err}");
            NewWindowResponse::Deny
        }
    }
}

/// Decides what happens when a page asks for a new window:
/// - popups (with size/position) open as a small native window;
/// - plain `target="_blank"` links are turned into a new browser tab.
pub fn handle_new_window(
    app: &AppHandle,
    url: Url,
    features: NewWindowFeatures,
) -> NewWindowResponse<Wry> {
    if !allow_navigation(&url) {
        return NewWindowResponse::Deny;
    }

    if is_popup_request(&url, &features) {
        return open_popup(app, &url, features);
    }

    if let Err(err) = app.emit(OPEN_TAB_REQUEST_EVENT, url.to_string()) {
        eprintln!("[Kanso] failed to emit {OPEN_TAB_REQUEST_EVENT}: {err}");
    }
    NewWindowResponse::Deny
}