//! The window: the recording and its settings on the left, the transcript on
//! the right.

mod actions;
mod layout;
mod sending;

use std::path::PathBuf;

use gpui_kit::component::IndexPath;
use gpui_kit::component::input::{InputState, TextareaState};
use gpui_kit::component::searchable_list::SearchableListItem;
use gpui_kit::component::select::{SelectEvent, SelectState};
use gpui_kit::{
    AppContext as _, Context, Entity, ScrollHandle, SharedString, Subscription, Task, Window,
};

use self::sending::Sending;
use crate::engine::{Engine, Processing};
use crate::look;
use crate::media_preview::MediaPreview;
use crate::run_progress::RunProgress;
use crate::settings::{Settings, settings_path};

const MODELS: [&str; 4] = ["small", "medium", "large-v3-turbo", "large-v3"];
const LANGUAGES: [(&str, Option<&str>); 4] = [
    ("Auto detect / bilingual", None),
    ("Chinese", Some("zh")),
    ("English", Some("en")),
    ("Spanish", Some("es")),
];

/// One entry of a menu.
#[derive(Clone)]
struct Choice<T> {
    title: SharedString,
    value: T,
}

impl<T: Clone + PartialEq> SearchableListItem for Choice<T> {
    type Value = T;

    fn title(&self) -> SharedString {
        self.title.clone()
    }

    fn value(&self) -> &T {
        &self.value
    }
}

type Menu<T> = Entity<SelectState<Vec<Choice<T>>>>;

/// What the last finished run wrote.
struct Finished {
    source: PathBuf,
    output_dir: PathBuf,
}

pub struct Workspace {
    engine: Engine,
    settings: Settings,
    link: Entity<InputState>,
    source: Entity<InputState>,
    output: Entity<InputState>,
    obs: Entity<InputState>,
    start: Entity<InputState>,
    end: Entity<InputState>,
    recent: Menu<String>,
    model: Menu<String>,
    language: Menu<Option<String>>,
    preview: Entity<MediaPreview>,
    transcript: Entity<TextareaState>,
    duration: f64,
    media_summary: SharedString,
    progress: Entity<RunProgress>,
    log: Vec<SharedString>,
    log_scroll: ScrollHandle,
    processing: Option<Processing>,
    /// Asked to stop, but still stopping.
    cancelling: bool,
    finished: Option<Finished>,
    sending: Sending,
    probe: Task<()>,
    hearing: Task<()>,
    run: Task<()>,
    _recent_events: Subscription,
    _system: [Subscription; 2],
}

impl Workspace {
    pub fn new(engine: Engine, window: &mut Window, cx: &mut Context<Self>) -> Self {
        let settings = Settings::load(&settings_path());
        let input = |text: &str, window: &mut Window, cx: &mut Context<Self>| {
            let text = text.to_owned();
            cx.new(|cx| InputState::new(window, cx).default_value(text))
        };
        let link = cx.new(|cx| {
            InputState::new(window, cx).placeholder("Paste the link of the church's video")
        });
        let source = input("", window, cx);
        let output = input(&settings.output_dir, window, cx);
        let obs = input(&settings.obs_dir, window, cx);
        let start = input("00:00:00", window, cx);
        let end = input("00:00:00", window, cx);
        let recent = menu(recent_choices(&settings), None, window, cx);
        let models = MODELS.map(|name| Choice {
            title: name.into(),
            value: name.to_owned(),
        });
        let model = menu(models.into(), Some(settings.model.clone()), window, cx);
        let languages = LANGUAGES.map(|(title, code)| Choice {
            title: title.into(),
            value: code.map(str::to_owned),
        });
        let language = menu(
            languages.into(),
            Some(settings.language.clone()),
            window,
            cx,
        );
        let transcript = cx.new(|cx| {
            TextareaState::new(window, cx)
                .placeholder("The transcript appears here after processing.")
        });
        let recent_events = cx.subscribe_in(&recent, window, |this, _, event, window, cx| {
            let SelectEvent::Confirm(Some(source)) = event else {
                return;
            };
            this.load_source(PathBuf::from(source), window, cx);
        });
        look::follow_system(window, cx);
        let system = [
            cx.observe_window_appearance(window, |_, window, cx| look::follow_system(window, cx)),
            cx.observe_window_activation(window, |_, window, cx| {
                cx.notify();
                if window.is_window_active() {
                    look::follow_system(window, cx);
                }
            }),
        ];
        let mut workspace = Self {
            engine,
            settings,
            link,
            source,
            output,
            obs,
            start,
            end,
            recent,
            model,
            language,
            preview: cx.new(|cx| MediaPreview::new(window, cx)),
            transcript,
            duration: 0.,
            media_summary: "Choose a sermon recording to begin.".into(),
            progress: cx.new(|_| RunProgress::new("Ready")),
            log: Vec::new(),
            log_scroll: ScrollHandle::new(),
            processing: None,
            cancelling: false,
            finished: None,
            sending: Sending::new(window, cx),
            probe: Task::ready(()),
            hearing: Task::ready(()),
            run: Task::ready(()),
            _recent_events: recent_events,
            _system: system,
        };
        workspace.read_configuration(window, cx);
        workspace
    }

    fn is_busy(&self) -> bool {
        self.processing.is_some() || self.cancelling
    }

    fn add_log(&mut self, text: impl Into<SharedString>) {
        self.log.push(text.into());
        self.log_scroll.scroll_to_bottom();
    }
}

fn recent_choices(settings: &Settings) -> Vec<Choice<String>> {
    let sources = settings.recent_sources.iter();
    sources
        .map(|source| {
            let name = PathBuf::from(source)
                .file_name()
                .map(|name| name.to_string_lossy().into_owned());
            Choice {
                title: name.unwrap_or_else(|| source.clone()).into(),
                value: source.clone(),
            }
        })
        .collect()
}

fn menu<T: Clone + PartialEq + 'static>(
    choices: Vec<Choice<T>>,
    chosen: Option<T>,
    window: &mut Window,
    cx: &mut Context<Workspace>,
) -> Menu<T> {
    let row = choices
        .iter()
        .position(|choice| Some(&choice.value) == chosen.as_ref());
    cx.new(|cx| SelectState::new(choices, row.map(IndexPath::new), window, cx))
}
