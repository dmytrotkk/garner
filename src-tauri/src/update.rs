use crate::mcp::Relay;
use std::{
    env,
    io::ErrorKind,
    path::Path,
    process::Command,
    sync::{Arc, Mutex},
    time::Duration,
};
use tauri::{AppHandle, State, Url, ipc::Channel};
use tauri_plugin_updater::{Error, Update, UpdaterExt};

#[derive(Default)]
pub struct Found(Mutex<Option<Update>>);

fn reason(error: Error) -> String {
    match error {
        Error::Io(error) if error.kind() == ErrorKind::ReadOnlyFilesystem => {
            "Move Garner to Applications to update.".into()
        }
        Error::Reqwest(_) => "Check your connection and try again.".into(),
        Error::ReleaseNotFound | Error::Network(_) => {
            "The server did not answer. Try again later.".into()
        }
        error => error.to_string(),
    }
}

fn reopen(binary: &Path) -> bool {
    binary.ancestors().nth(3).is_some_and(|bundle| {
        Command::new("/usr/bin/open")
            .arg("-n")
            .arg(bundle)
            .status()
            .is_ok_and(|status| status.success())
    })
}

async fn ask(app: &AppHandle, endpoint: Url) -> Result<Option<Update>, Error> {
    app.updater_builder()
        .endpoints(vec![endpoint])?
        .configure_client(|client| {
            client
                .connect_timeout(Duration::from_secs(10))
                .read_timeout(Duration::from_secs(20))
        })
        .build()?
        .check()
        .await
}

#[tauri::command]
pub async fn update_check(
    app: AppHandle,
    found: State<'_, Found>,
) -> Result<Option<String>, String> {
    let endpoints: Vec<Url> = app
        .config()
        .plugins
        .0
        .get("updater")
        .and_then(|updater| serde_json::from_value(updater["endpoints"].clone()).ok())
        .unwrap_or_default();
    let mut answer = Err(Error::EmptyEndpoints);
    for endpoint in endpoints {
        answer = ask(&app, endpoint).await;
        if answer.is_ok() {
            break;
        }
    }
    let update = answer.map_err(reason)?;
    let version = update.as_ref().map(|update| update.version.clone());
    *found.0.lock().unwrap() = update;
    Ok(version)
}

#[tauri::command]
pub async fn update_install(found: State<'_, Found>, progress: Channel<f64>) -> Result<(), String> {
    let update = found.0.lock().unwrap().clone();
    let mut done = 0;
    let mut shown = 0;
    update
        .ok_or("Check for updates again.")?
        .download_and_install(
            |chunk, total| {
                done += chunk as u64;
                let percent = total.map_or(0, |total| done * 100 / total.max(1));
                if percent > shown {
                    shown = percent;
                    let _ = progress.send(percent as f64 / 100.0);
                }
            },
            || {},
        )
        .await
        .map_err(reason)
}

#[tauri::command(async)]
pub fn update_restart(app: AppHandle, relay: State<Arc<Relay>>) -> Result<(), String> {
    relay.leave();
    if !env::current_exe().is_ok_and(|binary| reopen(&binary)) {
        relay.stay();
        return Err("The new version did not open. Try again or download it.".into());
    }
    app.exit(0);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_bundle_that_does_not_open_is_reported() {
        assert!(!reopen(Path::new(
            "/nowhere/Garner.app/Contents/MacOS/garner"
        )));
    }
}
