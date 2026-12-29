//! Clicks through the real window, without a screen: choose a recording,
//! process it, correct the transcript, save, and cancel another run.
//!
//! `WINDOW_PICTURES=folder` keeps a picture of each step. `SERMON_STUDIO_ENGINE`,
//! `SERMON_STUDIO_CONFIG` and `SERMON_STUDIO_RECORDING` run it on the real
//! Python package instead of fake_engine.sh.

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};
use std::{env, fs, thread};

use gpui_kit::assets::Assets;
use gpui_kit::component::TitleBar;
use gpui_kit::test::TestWindowExt as _;
use gpui_kit::{
    AnyWindowHandle, App, AppContext as _, Bounds, Entity, HeadlessAppContext, Window,
    WindowBounds, WindowOptions, px, size,
};
use sermon_studio_desktop::engine::Engine;
use sermon_studio_desktop::workspace::Workspace;

struct Studio {
    cx: HeadlessAppContext,
    window: AnyWindowHandle,
    workspace: Entity<Workspace>,
}

fn main() {
    let folder = env::temp_dir().join(format!("sermon-studio-window-{}", std::process::id()));
    fs::create_dir_all(&folder).unwrap();
    let saved = folder.join("saved.txt");
    // Before any thread: the settings of the person who runs this stay alone.
    unsafe {
        env::set_var("XDG_CONFIG_HOME", &folder);
        env::set_var("SAVED_TRANSCRIPT", &saved);
        env::set_var("SENT_SERMONS", folder.join("sent.txt"));
        env::set_var("DOWNLOADED", folder.join("downloaded.mp4"));
    }
    let real = env::var_os("SERMON_STUDIO_ENGINE");
    let engine = real.clone().map_or_else(
        || Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fake_engine.sh"),
        PathBuf::from,
    );
    let config = env::var_os("SERMON_STUDIO_CONFIG").map_or("config.yaml".into(), PathBuf::from);
    let recording = env::var_os("SERMON_STUDIO_RECORDING").map_or_else(
        || {
            let path = folder.join("sunday.mp4");
            fs::write(&path, "not a real recording").unwrap();
            path
        },
        PathBuf::from,
    );

    let mut studio = Studio::open(Engine::new(engine, config));
    studio.settle(Duration::from_secs(1));
    if real.is_none() {
        assert!(!studio.enabled("process"), "the model comes first");
        studio.picture("0_model");
    }
    studio.wait_for("the speech model", |studio| studio.enabled("process"));
    studio.picture("1_empty");
    assert!(studio.enabled("process"));
    assert!(!studio.enabled("cancel"));
    assert!(!studio.enabled("save"));

    studio.load(&recording);
    studio.wait_for("the length", |studio| {
        studio.value("end-field") != "00:00:00"
    });
    studio.settle(Duration::from_secs(1));
    studio.picture("2_chosen");

    studio.click("process");
    studio.wait_for("the transcript", |studio| studio.enabled("save"));
    studio.settle(Duration::from_millis(500));
    studio.picture("3_done");
    assert!(studio.enabled("process"));
    let settings = fs::read_to_string(folder.join("mbc-sermon-studio/settings.json")).unwrap();
    assert!(settings.contains(recording.file_name().unwrap().to_str().unwrap()));
    studio.click("save");
    if real.is_none() {
        studio.wait_for("the saved text", |_| {
            fs::read_to_string(&saved).is_ok_and(|text| text == "神爱世人")
        });
    }

    if real.is_none() {
        studio.send_to_church(&folder.join("sent.txt"));
    }

    studio.write("start-field", "00:00:01");
    studio.click("process");
    studio.wait_for("a running process", |studio| studio.enabled("cancel"));
    assert!(!studio.enabled("process"));
    studio.settle(Duration::from_millis(500));
    studio.picture("4_running");
    studio.click("cancel");
    studio.wait_for("the process to stop", |studio| studio.enabled("process"));

    studio.write("start-field", "half past");
    studio.click("process");
    assert!(!studio.enabled("cancel"), "a wrong time starts nothing");
    studio.settle(Duration::from_millis(500));
    studio.picture("5_wrong_time");
    // SERMON_STUDIO_LINK: a video the real engine downloads.
    let link = env::var("SERMON_STUDIO_LINK").ok();
    if link.is_some() || real.is_none() {
        studio.write("link-field", "https://example.com/");
        studio.click("download");
        studio.wait_for("the refusal", |studio| studio.enabled("download"));
        assert_ne!(
            studio.value("link-field"),
            "",
            "a refused link stays to be corrected"
        );
        studio.write("link-field", link.as_deref().unwrap_or("right-link"));
        studio.click("download");
        studio.wait_for("the video", |studio| studio.value("link-field").is_empty());
        studio.settle(Duration::from_secs(2));
        studio.picture("6_downloaded");
        assert!(studio.value("source-field").ends_with(".mp4"));
        assert!(studio.enabled("process"));
    }
    if real.is_none() {
        assert_eq!(
            studio.value("obs-field"),
            "/tmp",
            "where OBS usually records"
        );
        studio.click("with-obs");
        studio.settle(Duration::from_millis(600));
        assert!(studio.enabled("cancel") && !studio.enabled("process"));
        studio.picture("a_with_obs");
        studio.wait_for("the end of the stream", |studio| studio.enabled("process"));
        studio.settle(Duration::from_secs(1));
        studio.picture("b_stream_ended");
        assert!(!studio.enabled("save"), "the sermon is not cut out yet");
    }
    fs::remove_dir_all(folder).unwrap();
    println!("window: ok");
}

impl Studio {
    fn open(engine: Engine) -> Self {
        let mut cx = HeadlessAppContext::with_platform(
            gpui_kit::platform::current_platform(true).text_system(),
            Arc::new(Assets),
            gpui_kit::platform::current_headless_renderer,
        );
        cx.update(gpui_kit::init);
        let options = WindowOptions {
            window_bounds: Some(WindowBounds::Windowed(Bounds {
                origin: Default::default(),
                size: size(px(1180.), px(860.)),
            })),
            focus: false,
            show: false,
            ..TitleBar::window_options()
        };
        let opened = std::rc::Rc::new(std::cell::RefCell::new(None));
        let result = opened.clone();
        cx.update(|cx| {
            let opening = gpui_kit::open_window(options, cx, |window, cx| {
                cx.new(|cx| Workspace::new(engine, window, cx))
            });
            cx.spawn(async move |_| {
                *result.borrow_mut() = Some(opening.await.unwrap());
            })
            .detach();
        });
        cx.run_until_parked();
        let (window, workspace) = opened.borrow_mut().take().expect("the window opens");
        Self {
            cx,
            window,
            workspace,
        }
    }

    /// The cover filled in the form; the first press asks to sign in.
    fn send_to_church(&mut self, sent: &Path) {
        let lines = || fs::read_to_string(sent).unwrap_or_default();
        self.wait_for("the title", |studio| {
            studio.value("title-field") == "主耶稣必快来"
        });
        assert_eq!(self.value("speaker-field"), "示例讲员");
        assert_eq!(self.value("date-field"), "2026-12-27");
        self.write("title-field", "主耶稣必快来！");
        self.picture("7_ready_to_send");
        self.click("send-draft");
        self.settle(Duration::from_millis(600));
        self.picture("8_sign_in");
        for word in ["wrong-word", "right-word"] {
            assert_eq!(lines(), "", "nothing goes out before signing in");
            self.write("email-field", "co-worker@example.com");
            self.write("password-field", word);
            self.click("sign-in");
            self.settle(Duration::from_millis(900));
        }
        self.wait_for("the draft", |_| lines().lines().count() == 1);
        assert!(lines().contains(r#""refreshToken":"first""#));
        assert!(lines().contains(r#""title":"主耶稣必快来！""#));
        assert!(lines().contains(r#""text":"神爱世人","publish":false"#));
        self.wait_for("the end", |studio| studio.enabled("publish"));
        // Signed in already, with the token of the last answer.
        self.click("publish");
        self.wait_for("the sermon", |_| lines().lines().count() == 2);
        assert!(lines().contains(r#""refreshToken":"next""#));
        assert!(lines().contains(r#""publish":true"#));
        self.wait_for("the end", |studio| studio.enabled("publish"));
        self.settle(Duration::from_millis(500));
        self.picture("9_published");
    }

    fn update<R>(&mut self, act: impl FnOnce(&mut Window, &mut App) -> R) -> R {
        let result = self
            .cx
            .update_window(self.window, |_, window, cx| {
                window.render_frame(cx);
                act(window, cx)
            })
            .unwrap();
        self.cx.run_until_parked();
        result
    }

    fn load(&mut self, recording: &Path) {
        let (workspace, path) = (self.workspace.clone(), recording.to_owned());
        self.update(|window, cx| {
            workspace.update(cx, |workspace, cx| workspace.load_source(path, window, cx));
        });
    }

    fn click(&mut self, id: &'static str) {
        self.update(|window, cx| window.click(id, cx));
    }

    fn write(&mut self, id: &'static str, text: &str) {
        self.update(|window, cx| {
            window.click(id, cx);
            window.press("secondary-a", cx);
            window.input(text, cx);
        });
    }

    fn enabled(&mut self, id: &'static str) -> bool {
        // Only a disabled button says whether it is.
        self.update(|window, _| window.find(id).disabled() != Some(true))
    }

    fn value(&mut self, id: &'static str) -> String {
        self.update(|window, _| window.find(id).value().unwrap_or_default().to_string())
    }

    /// The engine and FFmpeg run in real time, the window on the test's clock.
    fn settle(&mut self, time: Duration) {
        let end = Instant::now() + time;
        while Instant::now() < end {
            thread::sleep(Duration::from_millis(20));
            self.cx.advance_clock(Duration::from_millis(20));
            self.cx.run_until_parked();
        }
    }

    fn wait_for(&mut self, what: &str, mut ready: impl FnMut(&mut Self) -> bool) {
        let end = Instant::now() + Duration::from_secs(60);
        while !ready(self) {
            assert!(Instant::now() < end, "waited too long for {what}");
            self.settle(Duration::from_millis(50));
        }
    }

    fn picture(&mut self, name: &str) {
        let Some(folder) = env::var_os("WINDOW_PICTURES") else {
            return;
        };
        self.update(|_, _| {});
        let picture = self.cx.capture_screenshot(self.window).unwrap();
        picture
            .save(Path::new(&folder).join(format!("{name}.png")))
            .unwrap();
    }
}
