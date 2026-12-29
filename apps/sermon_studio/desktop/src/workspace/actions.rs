//! What the buttons do and how the answers of the engine show.

use std::path::{Path, PathBuf};

use async_channel::Receiver;

use gpui_kit::component::WindowExt as _;
use gpui_kit::component::input::{InputState, TextareaState};
use gpui_kit::component::notification::Notification;
use gpui_kit::{AppContext as _, Context, Entity, PathPromptOptions, SharedString, Window};

use super::{Finished, Workspace, recent_choices};
use crate::engine::{EngineEvent, ProcessRequest, Processing};
use crate::run_progress::Phase;
use crate::settings::settings_path;
use crate::time_text::{format_time, parse_time};
use crate::waveform::Waveform;

impl Workspace {
    /// The model and language of the configuration, unless chosen here before.
    pub(super) fn read_configuration(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let engine = self.engine.clone();
        let answer = cx.background_spawn(async move { engine.describe() });
        cx.spawn_in(window, async move |this, cx| {
            let answer = answer.await;
            let _ = this.update_in(cx, |this, window, cx| match answer {
                Ok(EngineEvent::Described {
                    model,
                    language,
                    ffmpeg,
                    church,
                    obs_dir,
                }) => {
                    if this.obs.read(cx).value().is_empty() {
                        set_text(&this.obs, obs_dir, window, cx);
                    }
                    this.sending.church = church;
                    cx.notify();
                    this.preview
                        .update(cx, |preview, _| preview.set_ffmpeg(ffmpeg));
                    if this.settings.model.is_empty() {
                        this.model
                            .update(cx, |menu, cx| menu.set_selected_value(&model, window, cx));
                    }
                    if !this.settings.language_is_set {
                        this.language.update(cx, |menu, cx| {
                            menu.set_selected_value(&language, window, cx)
                        });
                    }
                    this.fetch_model(window, cx);
                }
                Ok(_) => {}
                Err(error) => this.report(
                    "Sermon Studio is not set up",
                    format!("{error:#}"),
                    window,
                    cx,
                ),
            });
        })
        .detach();
    }

    /// The first start downloads the speech model, not the first service.
    fn fetch_model(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let Ok((processing, events)) = self.engine.fetch_model(&self.chosen_model(cx)) else {
            return;
        };
        cx.spawn_in(window, async move |this, cx| {
            let first = events.recv().await;
            let _ = this.update_in(cx, |this, window, cx| {
                // It is here already; or a run began, which downloads it itself.
                if this.is_busy() || !matches!(first, Ok(EngineEvent::Stage { .. })) {
                    return;
                }
                let failure = "The speech model is missing";
                this.follow(processing, events, PathBuf::new(), failure, window, cx);
                if let Ok(first) = first {
                    this.show_event(Path::new(""), failure, first, window, cx);
                }
            });
        })
        .detach();
    }

    /// Its shape is what the progress shows.
    fn read_sound(&mut self, path: &Path, window: &mut Window, cx: &mut Context<Self>) {
        self.progress
            .update(cx, |progress, cx| progress.set_sound(None, window, cx));
        let (ffmpeg, path) = (self.preview.read(cx).ffmpeg().to_owned(), path.to_owned());
        let sound = cx.background_spawn(async move { Waveform::read(&ffmpeg, &path) });
        self.hearing = cx.spawn_in(window, async move |this, cx| {
            let sound = sound.await;
            let _ = this.update_in(cx, |this, window, cx| {
                this.progress
                    .update(cx, |progress, cx| progress.set_sound(sound, window, cx));
            });
        });
    }

    pub(super) fn browse_source(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.ask_for_path(false, window, cx, |this, path, window, cx| {
            this.load_source(path, window, cx);
        });
    }

    pub(super) fn browse_output(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.ask_for_path(true, window, cx, |this, path, window, cx| {
            set_text(
                &this.output,
                path.to_string_lossy().into_owned(),
                window,
                cx,
            );
        });
    }

    pub(super) fn browse_obs(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.ask_for_path(true, window, cx, |this, path, window, cx| {
            set_text(&this.obs, path.to_string_lossy().into_owned(), window, cx);
        });
    }

    fn ask_for_path(
        &mut self,
        folder: bool,
        window: &mut Window,
        cx: &mut Context<Self>,
        chosen: impl FnOnce(&mut Self, PathBuf, &mut Window, &mut Context<Self>) + 'static,
    ) {
        let paths = cx.prompt_for_paths(PathPromptOptions {
            files: !folder,
            directories: folder,
            multiple: false,
            prompt: None,
        });
        cx.spawn_in(window, async move |this, cx| {
            if let Ok(Ok(Some(mut paths))) = paths.await
                && let Some(path) = paths.pop()
            {
                let _ = this.update_in(cx, |this, window, cx| chosen(this, path, window, cx));
            }
        })
        .detach();
    }

    pub fn load_source(&mut self, path: PathBuf, window: &mut Window, cx: &mut Context<Self>) {
        set_text(
            &self.source,
            path.to_string_lossy().into_owned(),
            window,
            cx,
        );
        self.preview
            .update(cx, |preview, cx| preview.load(&path, window, cx));
        self.duration = 0.;
        self.media_summary = "Inspecting media...".into();
        self.read_sound(&path, window, cx);
        let engine = self.engine.clone();
        let answer = cx.background_spawn(async move { engine.probe(&path) });
        // A recording chosen after this one replaces the task, and its answer.
        self.probe = cx.spawn_in(window, async move |this, cx| {
            let answer = answer.await;
            let _ = this.update_in(cx, |this, window, cx| {
                match answer {
                    Ok(EngineEvent::Probed {
                        duration_seconds,
                        audio_codec,
                        channels,
                    }) => {
                        this.duration = duration_seconds;
                        this.preview.update(cx, |preview, cx| {
                            preview.set_duration(duration_seconds, window, cx)
                        });
                        set_text(&this.start, "00:00:00", window, cx);
                        this.use_media_end(window, cx);
                        let channels = channels.map_or("?".into(), |count| count.to_string());
                        let length = format_time(duration_seconds);
                        this.media_summary =
                            format!("{length} | {audio_codec} | {channels} channels").into();
                    }
                    Ok(_) => {}
                    Err(error) => {
                        this.media_summary = format!("Inspection failed: {error:#}").into()
                    }
                }
                cx.notify();
            });
        });
        cx.notify();
    }

    pub(super) fn use_position(
        &self,
        field: &Entity<InputState>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let position = self.preview.read(cx).position().round();
        set_text(field, format_time(position), window, cx);
    }

    pub(super) fn use_media_end(&self, window: &mut Window, cx: &mut Context<Self>) {
        set_text(&self.end, format_time(self.duration), window, cx);
    }

    pub(super) fn start_processing(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let request = match self.request(cx) {
            Ok(request) => request,
            Err((title, detail)) => return self.report(title, detail, window, cx),
        };
        let (processing, events) = match self.engine.process(&request) {
            Ok(started) => started,
            Err(error) => {
                return self.report("Processing failed", format!("{error:#}"), window, cx);
            }
        };
        self.finished = None;
        self.sending.clear(window, cx);
        let range = (
            f64::from(request.start_seconds),
            request.end_seconds.map_or(self.duration, f64::from),
        );
        self.progress
            .update(cx, |progress, _| progress.set_range(Some(range)));
        self.follow(
            processing,
            events,
            request.source,
            "Processing failed",
            window,
            cx,
        );
    }

    /// Downloads the video of the link and opens it as the recording.
    pub(super) fn start_download(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let link = self.link.read(cx).value().trim().to_owned();
        if link.is_empty() {
            return self.report(
                "Missing link",
                "Paste the link of a YouTube video.",
                window,
                cx,
            );
        }
        let (processing, events) = match self.engine.download(&link) {
            Ok(started) => started,
            Err(error) => return self.report("Download failed", format!("{error:#}"), window, cx),
        };
        self.follow(
            processing,
            events,
            PathBuf::new(),
            "Download failed",
            window,
            cx,
        );
    }

    /// Waits for OBS to record, and transcribes along until the stream ends.
    pub(super) fn start_with_obs(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let folder = self.obs.read(cx).value().trim().to_owned();
        if !Path::new(&folder).is_dir() {
            return self.report(
                "Missing folder",
                "Choose the folder OBS records into.",
                window,
                cx,
            );
        }
        let language = self.language.read(cx).selected_value().cloned().flatten();
        let started = self
            .engine
            .follow_obs(&folder, &self.chosen_model(cx), language.as_deref());
        let (processing, events) = match started {
            Ok(started) => started,
            Err(error) => {
                return self.report("Transcribing failed", format!("{error:#}"), window, cx);
            }
        };
        self.settings.obs_dir = folder;
        self.save_settings();
        self.finished = None;
        self.sending.clear(window, cx);
        set_transcript(&self.transcript, "", window, cx);
        self.progress
            .update(cx, |progress, cx| progress.set_sound(None, window, cx));
        self.follow(
            processing,
            events,
            PathBuf::new(),
            "Transcribing failed",
            window,
            cx,
        );
    }

    fn chosen_model(&self, cx: &Context<Self>) -> String {
        let chosen = self.model.read(cx).selected_value().cloned();
        chosen.unwrap_or_else(|| "large-v3-turbo".into())
    }

    /// Shows what a running process says until it ends.
    pub(super) fn follow(
        &mut self,
        processing: Processing,
        events: Receiver<EngineEvent>,
        source: PathBuf,
        failure: &'static str,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        // What went wrong before is over.
        window.clear_notifications(cx);
        self.processing = Some(processing);
        self.progress
            .update(cx, |progress, cx| progress.start("Starting", window, cx));
        self.log.clear();
        self.run = cx.spawn_in(window, async move |this, cx| {
            while let Ok(event) = events.recv().await {
                let shown = this.update_in(cx, |this, window, cx| {
                    this.show_event(&source, failure, event, window, cx);
                });
                if shown.is_err() {
                    break;
                }
            }
        });
        cx.notify();
    }

    fn request(&self, cx: &Context<Self>) -> Result<ProcessRequest, (&'static str, String)> {
        let source = PathBuf::from(self.source.read(cx).value().trim());
        if !source.is_file() {
            return Err(("Missing media", "Choose a valid media file.".into()));
        }
        let wrong_time = || ("Invalid range", "Write times as HH:MM:SS.".to_owned());
        let start_seconds = parse_time(&self.start.read(cx).value()).ok_or_else(wrong_time)?;
        let end_text = self.end.read(cx).value();
        let end = parse_time(&end_text).ok_or_else(wrong_time)?;
        // The field has whole seconds; the end of the media can be a little later.
        let end_seconds = (end_text.trim() != format_time(self.duration)).then_some(end);
        if end_seconds.is_some_and(|end| end <= start_seconds) {
            return Err(("Invalid range", "End must be after start.".into()));
        }
        let output = self.output.read(cx).value().trim().to_owned();
        Ok(ProcessRequest {
            source,
            output_parent: (!output.is_empty()).then_some(output),
            start_seconds,
            end_seconds,
            model: self.chosen_model(cx),
            language: self.language.read(cx).selected_value().cloned().flatten(),
        })
    }

    fn show_event(
        &mut self,
        source: &Path,
        failure: &'static str,
        event: EngineEvent,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        match event {
            EngineEvent::Log { text } => self.add_log(text),
            EngineEvent::Progress { value } => self
                .progress
                .update(cx, |progress, cx| progress.set_value(value, cx)),
            // While it is being cancelled, that is what it does.
            EngineEvent::Stage { name } if self.processing.is_some() => {
                self.progress.update(cx, |progress, cx| {
                    progress.stage(stage_label(&name), is_wait(&name), cx)
                })
            }
            EngineEvent::Done {
                output_dir,
                transcript,
            } => {
                self.end_run(Phase::Done, "Complete", window, cx);
                self.transcript
                    .update(cx, |field, cx| field.set_value(transcript, window, cx));
                self.finished = Some(Finished {
                    source: source.to_owned(),
                    output_dir,
                });
                self.remember(source, window, cx);
                self.read_details(window, cx);
            }
            EngineEvent::Followed { path } => {
                self.add_log(format!("OBS records {}", path.display()));
            }
            EngineEvent::Heard { seconds, text } => {
                let last = text.lines().last().unwrap_or("(no speech)");
                self.add_log(format!("{}  {last}", format_time(seconds)));
                let before = self.transcript.read(cx).value();
                let all = [before.as_ref(), &text].map(str::trim).join("\n");
                set_transcript(&self.transcript, all.trim(), window, cx);
            }
            EngineEvent::ModelReady => {
                self.end_run(Phase::Done, "Ready", window, cx);
            }
            EngineEvent::StreamEnded { path } => {
                self.end_run(Phase::Done, "The stream is transcribed", window, cx);
                self.add_log(
                    "Set where the sermon starts and ends, then press Extract and Transcribe: \
                     the text is ready.",
                );
                self.load_source(path, window, cx);
            }
            EngineEvent::Downloaded { path } => {
                self.end_run(Phase::Done, "Downloaded", window, cx);
                self.add_log(format!("Saved to: {}", path.display()));
                set_text(&self.link, "", window, cx);
                self.load_source(path, window, cx);
            }
            EngineEvent::SignedIn {
                refresh_token,
                name,
            } => {
                self.keep_token(refresh_token, &name, cx);
            }
            EngineEvent::SignInNeeded { .. } => {
                self.end_run(Phase::Idle, "Sign in to send", window, cx);
                self.ask_to_sign_in(window, cx);
            }
            EngineEvent::Sent { published } => {
                let label = if published {
                    "Published"
                } else {
                    "In the Admin Web as a draft"
                };
                self.end_run(Phase::Done, label, window, cx);
            }
            EngineEvent::Cancelled => {
                self.end_run(Phase::Cancelled, "Cancelled", window, cx);
            }
            EngineEvent::Failed { detail } => {
                self.end_run(Phase::Failed, "Failed", window, cx);
                self.add_log(format!("ERROR: {detail}"));
                self.report(failure, detail, window, cx);
            }
            _ => {}
        }
        cx.notify();
    }

    fn end_run(
        &mut self,
        phase: Phase,
        label: &'static str,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        self.processing = None;
        self.cancelling = false;
        self.progress
            .update(cx, |progress, cx| progress.enter(phase, label, window, cx));
    }

    /// Closes the input of the process; it answers `Cancelled` when it stopped.
    pub(super) fn cancel_processing(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.processing = None;
        self.cancelling = true;
        self.progress.update(cx, |progress, cx| {
            progress.enter(Phase::Stopping, "Cancelling...", window, cx)
        });
        cx.notify();
    }

    pub(super) fn save_transcript(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let Some(finished) = &self.finished else {
            return;
        };
        let (engine, source, folder) = (
            self.engine.clone(),
            finished.source.clone(),
            finished.output_dir.clone(),
        );
        let text = self.transcript.read(cx).value();
        let saved =
            cx.background_spawn(async move { engine.save_transcript(&source, &folder, &text) });
        cx.spawn_in(window, async move |this, cx| {
            let saved = saved.await;
            let _ = this.update_in(cx, |this, window, cx| {
                match saved {
                    Ok(()) => this.progress.update(cx, |progress, cx| {
                        progress.say("Reviewed transcript saved", cx)
                    }),
                    Err(error) => this.report("Not saved", format!("{error:#}"), window, cx),
                }
                cx.notify();
            });
        })
        .detach();
    }

    pub(super) fn run_doctor(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let engine = self.engine.clone();
        let answer = cx.background_spawn(async move { engine.doctor() });
        cx.spawn_in(window, async move |this, cx| {
            let answer = answer.await;
            let _ = this.update_in(cx, |this, window, cx| {
                match answer {
                    Ok(lines) => {
                        this.log.clear();
                        lines.lines().for_each(|line| this.add_log(line.to_owned()));
                    }
                    Err(error) => this.report("The check failed", format!("{error:#}"), window, cx),
                }
                cx.notify();
            });
        })
        .detach();
    }

    pub(super) fn open_output(&self, cx: &mut Context<Self>) {
        if let Some(finished) = &self.finished {
            cx.open_with_system(&finished.output_dir);
        }
    }

    fn remember(&mut self, source: &Path, window: &mut Window, cx: &mut Context<Self>) {
        self.settings.output_dir = self.output.read(cx).value().trim().to_owned();
        self.settings.model = self
            .model
            .read(cx)
            .selected_value()
            .cloned()
            .unwrap_or_default();
        self.settings.language = self.language.read(cx).selected_value().cloned().flatten();
        self.settings.language_is_set = true;
        self.settings.add_recent(&source.to_string_lossy());
        let choices = recent_choices(&self.settings);
        self.recent
            .update(cx, |menu, cx| menu.set_items(choices, window, cx));
        self.save_settings();
    }

    fn save_settings(&mut self) {
        if let Err(error) = self.settings.save(&settings_path()) {
            self.add_log(format!("The settings were not saved: {error}"));
        }
    }

    pub(super) fn report(
        &mut self,
        title: &'static str,
        detail: impl Into<SharedString>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        window.push_notification(Notification::error(detail).title(title).autohide(false), cx);
    }
}

pub(super) fn set_text(
    field: &Entity<InputState>,
    text: impl Into<SharedString>,
    window: &mut Window,
    cx: &mut Context<Workspace>,
) {
    let text = text.into();
    field.update(cx, |field, cx| field.set_value(text, window, cx));
}

fn set_transcript(
    field: &Entity<TextareaState>,
    text: &str,
    window: &mut Window,
    cx: &mut Context<Workspace>,
) {
    let text = text.to_owned();
    field.update(cx, |field, cx| field.set_value(text, window, cx));
}

/// Nothing tells how long these take.
fn is_wait(stage: &str) -> bool {
    matches!(stage, "loading_model" | "waiting_for_obs" | "following_obs")
}

fn stage_label(stage: &str) -> SharedString {
    match stage {
        "downloading" => "Downloading from YouTube",
        "inspecting" => "Inspecting media",
        "extracting" => "Extracting audio",
        "preparing_audio" => "Preparing transcription audio",
        "downloading_model" => "Downloading the speech model, once",
        "loading_model" => "Loading the speech model",
        "waiting_for_obs" => "Waiting for OBS to record",
        "following_obs" => "Transcribing along with OBS",
        "transcribing" => "Transcribing locally",
        "writing_outputs" => "Writing outputs",
        "sending" => "Sending to the church",
        "completed" => "Complete",
        other => return other.to_owned().into(),
    }
    .into()
}
