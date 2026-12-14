use crate::{Database, Permission, Security, err};
use tauri::{Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

fn label(patient_id: i64, current_id: Option<i64>) -> String {
    format!("patient-history-{patient_id}-{}", current_id.unwrap_or(0))
}

#[tauri::command]
pub async fn open_patient_history(
    window: WebviewWindow,
    db: State<'_, Database>,
    security: State<'_, Security>,
    patient_id: i64,
    current_id: Option<i64>,
) -> Result<(), String> {
    if window.label() != "main" || patient_id <= 0 || current_id.is_some_and(|id| id <= 0) {
        return Err("Не удалось открыть историю пациента".into());
    }
    security.require(&db, Permission::Read)?;
    let app = window.app_handle();
    let label = label(patient_id, current_id);
    if let Some(history) = app.get_webview_window(&label) {
        history.unminimize().map_err(err)?;
        return history.set_focus().map_err(err);
    }

    let mut url = format!("index.html#/patient-history/{patient_id}");
    if let Some(id) = current_id {
        url.push_str(&format!("/{id}"));
    }

    // An owned Windows window can move between monitors and leaves its owner interactive.
    WebviewWindowBuilder::new(app, label, WebviewUrl::App(url.into()))
        .title("Предыдущие протоколы")
        .inner_size(780.0, 720.0)
        .min_inner_size(480.0, 380.0)
        .center()
        .parent(&window)
        .map_err(err)?
        .build()
        .map_err(err)?;
    Ok(())
}

#[tauri::command]
pub async fn close_patient_history(
    window: WebviewWindow,
    patient_id: i64,
    current_id: Option<i64>,
) -> Result<(), String> {
    if window.label() == "main" {
        if let Some(history) = window.app_handle().get_webview_window(&label(patient_id, current_id)) {
            history.destroy().map_err(err)?;
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn close_current_history(window: WebviewWindow) -> Result<(), String> {
    if window.label().starts_with("patient-history-") {
        window.destroy().map_err(err)?;
    }
    Ok(())
}
