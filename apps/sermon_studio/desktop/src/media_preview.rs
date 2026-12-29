//! The play button and the timeline of the chosen recording, and the picture
//! when it is a video.

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use gpui_kit::component::button::{Button, ButtonVariants as _};
use gpui_kit::component::slider::{Slider, SliderEvent, SliderState};
use gpui_kit::component::{ActiveTheme as _, Disableable as _, h_flex, v_flex};
use gpui_kit::{
    AppContext as _, Context, Entity, IntoElement, ObjectFit, ParentElement as _, Render,
    RenderImage, Styled as _, StyledImage as _, Subscription, Task, Window, black, div, img,
    prelude::FluentBuilder as _,
};
use image::{Frame, RgbaImage};

use crate::look::{self, GROUP_RADIUS};
use crate::playback::{FRAME_HEIGHT, FRAME_WIDTH, Playback, PlaybackEvent, still_frame};
use crate::time_text::format_time;

const POSITION_REFRESH: Duration = Duration::from_millis(200);

pub struct MediaPreview {
    ffmpeg: String,
    source: Option<PathBuf>,
    duration: f64,
    position: f64,
    dragging: bool,
    picture: Option<Arc<RenderImage>>,
    playback: Option<Playback>,
    timeline: Entity<SliderState>,
    still: Task<()>,
    playing: Vec<Task<()>>,
    _timeline_events: Subscription,
}

impl MediaPreview {
    pub fn new(window: &mut Window, cx: &mut Context<Self>) -> Self {
        let timeline = cx.new(|_| SliderState::new().min(0.).max(1.).step(1.));
        let events = cx.subscribe_in(
            &timeline,
            window,
            |this, _, event, window, cx| match event {
                SliderEvent::Change(value) => {
                    this.dragging = true;
                    this.position = f64::from(value.end());
                    cx.notify();
                }
                SliderEvent::Release(value) => {
                    this.dragging = false;
                    this.seek(f64::from(value.end()), window, cx);
                }
            },
        );
        Self {
            ffmpeg: "ffmpeg".into(),
            source: None,
            duration: 0.,
            position: 0.,
            dragging: false,
            picture: None,
            playback: None,
            timeline,
            still: Task::ready(()),
            playing: Vec::new(),
            _timeline_events: events,
        }
    }

    pub fn set_ffmpeg(&mut self, program: String) {
        self.ffmpeg = program;
    }

    /// Only a video has one; what is downloaded is sound.
    pub fn has_picture(&self) -> bool {
        self.picture.is_some()
    }

    pub fn ffmpeg(&self) -> &str {
        &self.ffmpeg
    }

    pub fn position(&self) -> f64 {
        self.position
    }

    pub fn load(&mut self, source: &Path, window: &mut Window, cx: &mut Context<Self>) {
        self.pause();
        self.source = Some(source.to_owned());
        self.duration = 0.;
        self.show(None, window, cx);
        self.seek(0., window, cx);
    }

    pub fn set_duration(&mut self, seconds: f64, window: &mut Window, cx: &mut Context<Self>) {
        self.duration = seconds;
        self.timeline.update(cx, |timeline, cx| {
            timeline.set_max(seconds.max(1.) as f32, window, cx);
        });
        cx.notify();
    }

    fn pause(&mut self) {
        self.playing.clear();
        self.playback = None;
    }

    fn seek(&mut self, seconds: f64, window: &mut Window, cx: &mut Context<Self>) {
        self.move_to(seconds, window, cx);
        if self.playback.is_some() {
            self.play(window, cx);
        } else {
            self.show_still(window, cx);
        }
    }

    fn move_to(&mut self, seconds: f64, window: &mut Window, cx: &mut Context<Self>) {
        self.position = seconds;
        self.timeline.update(cx, |timeline, cx| {
            timeline.set_value(seconds as f32, window, cx);
        });
        cx.notify();
    }

    fn show_still(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let Some(source) = self.source.clone() else {
            return;
        };
        let (ffmpeg, at) = (self.ffmpeg.clone(), self.position);
        let frame = cx.background_spawn(async move { still_frame(&ffmpeg, &source, at) });
        self.still = cx.spawn_in(window, async move |this, cx| {
            if let Some(frame) = frame.await {
                let _ = this.update_in(cx, |this, window, cx| this.show(Some(frame), window, cx));
            }
        });
    }

    fn toggle(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.playback.is_some() {
            self.pause();
        } else {
            if self.duration > 0. && self.position >= self.duration - 1. {
                self.position = 0.;
            }
            self.play(window, cx);
        }
        cx.notify();
    }

    fn play(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.pause();
        self.still = Task::ready(());
        let Some(source) = self.source.clone() else {
            return;
        };
        let Ok((playback, events)) = Playback::start(&self.ffmpeg, &source, self.position) else {
            return;
        };
        self.playback = Some(playback);
        self.playing
            .push(cx.spawn_in(window, async move |this, cx| {
                while let Ok(event) = events.recv().await {
                    let shown = this.update_in(cx, |this, window, cx| match event {
                        PlaybackEvent::Frame(frame) => this.show(Some(frame), window, cx),
                        PlaybackEvent::Ended => {
                            this.playback = None;
                            cx.notify();
                        }
                    });
                    if shown.is_err() {
                        break;
                    }
                }
            }));
        self.playing
            .push(cx.spawn_in(window, async move |this, cx| {
                loop {
                    cx.background_executor().timer(POSITION_REFRESH).await;
                    let moved = this.update_in(cx, |this, window, cx| {
                        let Some(playback) = &this.playback else {
                            return false;
                        };
                        if !this.dragging {
                            this.move_to(playback.position(), window, cx);
                        }
                        true
                    });
                    if !matches!(moved, Ok(true)) {
                        break;
                    }
                }
            }));
    }

    fn show(&mut self, frame: Option<Vec<u8>>, window: &mut Window, cx: &mut Context<Self>) {
        let picture = frame
            .and_then(|bytes| RgbaImage::from_raw(FRAME_WIDTH, FRAME_HEIGHT, bytes))
            .map(|image| Arc::new(RenderImage::new(vec![Frame::new(image)])));
        // The window keeps every picture it drew until it is told not to.
        if let Some(earlier) = std::mem::replace(&mut self.picture, picture) {
            cx.drop_image(earlier, Some(window));
        }
        cx.notify();
    }
}

impl Render for MediaPreview {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let screen = self.picture.as_ref().map(|picture| {
            div()
                .flex_1()
                .min_h_0()
                .w_full()
                .rounded(GROUP_RADIUS)
                .overflow_hidden()
                .bg(black())
                .child(
                    img(picture.clone())
                        .size_full()
                        .object_fit(ObjectFit::Contain),
                )
        });
        let without_source = self.source.is_none();
        v_flex()
            .w_full()
            .when(screen.is_some(), |this| this.h_full())
            .gap_2()
            .children(screen)
            .child(
                h_flex()
                    .gap_3()
                    .child(
                        look::sized(Button::new("play"))
                            .secondary()
                            .w_16()
                            .label(if self.playback.is_some() {
                                "Pause"
                            } else {
                                "Play"
                            })
                            .disabled(without_source)
                            .on_click(cx.listener(|this, _, window, cx| this.toggle(window, cx))),
                    )
                    .child(
                        div().flex_1().child(
                            Slider::new(&self.timeline)
                                .disabled(without_source)
                                .accessibility_label("Position"),
                        ),
                    )
                    .child(
                        div()
                            .text_sm()
                            .text_color(cx.theme().muted_foreground)
                            .child(format!(
                                "{} / {}",
                                format_time(self.position),
                                format_time(self.duration)
                            )),
                    ),
            )
    }
}
