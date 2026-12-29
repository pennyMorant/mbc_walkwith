use std::path::PathBuf;

use anyhow::{Result, bail};
use clap::Parser;
use gpui_kit::component::TitleBar;
use gpui_kit::{AppContext as _, Bounds, Size, TaskExt as _, WindowBounds, WindowOptions, px};

use sermon_studio_desktop::bundle::Bundle;
use sermon_studio_desktop::engine::Engine;
use sermon_studio_desktop::glass;
use sermon_studio_desktop::workspace::Workspace;

const APP_ID: &str = "org.walkwith.sermon_studio";

#[derive(Parser)]
#[command(
    version,
    about = "Sermon Studio. Started by: sermon-studio gui --config FILE"
)]
struct Arguments {
    /// The settings of the Python package; the Mac application has its own
    #[arg(long)]
    config: Option<PathBuf>,
    /// The sermon-studio command that does the work
    #[arg(long)]
    engine: Option<PathBuf>,
}

fn main() -> Result<()> {
    let arguments = Arguments::parse();
    let bundle = Bundle::around_this_program();
    if let Some(bundle) = &bundle {
        bundle.use_its_programs();
    }
    let config = match (arguments.config, &bundle) {
        (Some(config), _) => config,
        (None, Some(bundle)) => bundle.config()?,
        (None, None) => bail!("Name the settings: --config FILE"),
    };
    let engine = arguments
        .engine
        .or(bundle.map(|bundle| bundle.engine()))
        .unwrap_or_else(|| "sermon-studio".into());
    let engine = Engine::new(engine, config);
    gpui_kit::application()
        .with_assets(gpui_kit::assets::Assets)
        .run(move |cx| {
            gpui_kit::init(cx);
            cx.set_app_identity(APP_ID, "Sermon Studio");
            // A process that still runs stops when its input closes.
            cx.on_window_closed(|cx, _| cx.quit()).detach();
            let bounds = Bounds::centered(None, Size::new(px(1180.), px(860.)), cx);
            let options = WindowOptions {
                window_bounds: Some(WindowBounds::Windowed(bounds)),
                window_min_size: Some(Size::new(px(960.), px(720.))),
                app_id: Some(APP_ID.into()),
                ..TitleBar::window_options()
            };
            gpui_kit::open_window(options, cx, move |window, cx| {
                window.set_window_title("Sermon Studio");
                glass::turn_on(window);
                cx.new(|cx| Workspace::new(engine, window, cx))
            })
            .detach_and_log_err(cx);
        });
    Ok(())
}
