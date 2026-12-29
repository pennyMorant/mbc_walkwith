//! How far a run is, and that it is still alive.
//!
//! The sound of the recording is the bar: what was heard takes the accent
//! colour, and the bars being heard move. The engine tells a percentage in
//! jumps, so the colour glides to each number and never past it. While the
//! model loads there is nothing to tell, and a ripple runs along the sound.
//! A download has no sound yet and shows a plain bar.

use std::time::{Duration, Instant};

use gpui_kit::base::Progress;
use gpui_kit::component::{ActiveTheme as _, Icon, IconName, h_flex, v_flex};
use gpui_kit::{
    AnimationExt as _, Bounds, Context, FontFeatures, Hsla, IntoElement, ParentElement as _,
    Pixels, Render, SharedString, Styled as _, Task, Window, canvas, div, fill, linear_color_stop,
    linear_gradient, point, prelude::FluentBuilder as _, px, relative, size, white,
};

use crate::waveform::{Waveform, spread};

const TRACK: Pixels = px(6.);
/// The sound, its bars and what is between them.
const SOUND: Pixels = px(48.);
const BAR: f32 = 3.;
const GAP: f32 = 2.;
/// How many bars move on each side of where it listens.
const NEAR: f32 = 7.;
/// The time in which most of the way to a new value is covered.
const GLIDE: f32 = 0.5;
/// The time a change of colour takes, or of the bar that has no number yet.
const FADE: f32 = 0.18;
/// One pass of the light, with the rest before the next.
const LIGHT: f32 = 2.4;
const LIGHT_WIDTH: Pixels = px(120.);
/// One way of the bar that has no number yet.
const WANDER: f32 = 1.5;
const WANDER_WIDTH: f32 = 0.3;
/// While something glides, and while only the light moves: transcribing needs
/// the graphics chip more than this does.
const FRAME: Duration = Duration::from_millis(16);
const LIGHT_FRAME: Duration = Duration::from_millis(33);
/// A window behind others shows the number and nothing that moves.
const RESTING_FRAME: Duration = Duration::from_millis(500);
/// Before that, how long is left is a guess.
const LEARN: Duration = Duration::from_secs(8);

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Phase {
    Idle,
    Running,
    /// Asked to stop, and still stopping.
    Stopping,
    Done,
    Failed,
    Cancelled,
}

impl Phase {
    fn is_working(self) -> bool {
        matches!(self, Self::Running | Self::Stopping)
    }
}

/// What the bar shows at one moment; each part eases to where it belongs.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
struct Shown {
    /// 0 to 100
    value: f32,
    wander: f32,
    red: f32,
    /// How far the sound has risen from a flat line.
    risen: f32,
    pale: f32,
}

impl Shown {
    fn towards(self, goal: Self, seconds: f32) -> Self {
        let ease = |from: f32, to: f32, time: f32, close: f32| {
            let next = to + (from - to) * (-seconds / time).exp();
            if (next - to).abs() < close { to } else { next }
        };
        Self {
            value: ease(self.value, goal.value, GLIDE, 0.05),
            wander: ease(self.wander, goal.wander, FADE, 0.01),
            risen: ease(self.risen, goal.risen, GLIDE, 0.01),
            red: ease(self.red, goal.red, FADE, 0.01),
            pale: ease(self.pale, goal.pale, FADE, 0.01),
        }
    }
}

pub struct RunProgress {
    phase: Phase,
    label: SharedString,
    /// Counts the labels, so that each new one fades in.
    labels: usize,
    /// None until the engine tells the first number.
    value: Option<f32>,
    shown: Shown,
    /// Loading a model: how long is not known.
    waits: bool,
    sound: Option<Waveform>,
    /// Of a recording chosen while a run goes on.
    next_sound: Option<Option<Waveform>>,
    /// The part of the sound a run works on.
    range: Option<(f64, f64)>,
    /// When this stage told its first number, and that number.
    stage_start: Option<(Instant, f32)>,
    moved: Instant,
    started: Instant,
    motion: Option<Task<()>>,
}

impl RunProgress {
    pub fn new(label: impl Into<SharedString>) -> Self {
        Self {
            phase: Phase::Idle,
            label: label.into(),
            labels: 0,
            value: None,
            shown: Shown::default(),
            waits: false,
            sound: None,
            next_sound: None,
            range: None,
            stage_start: None,
            moved: Instant::now(),
            started: Instant::now(),
            motion: None,
        }
    }

    /// The sound of the chosen recording; none before it is read.
    pub fn set_sound(&mut self, sound: Option<Waveform>, window: &Window, cx: &mut Context<Self>) {
        if self.phase.is_working() {
            // The run goes on with the recording it started with.
            self.next_sound = Some(sound);
            return;
        }
        self.phase = Phase::Idle;
        self.value = None;
        self.shown = Shown::default();
        self.range = None;
        self.next_sound = None;
        self.sound = sound;
        self.move_on(window, cx);
        cx.notify();
    }

    /// The part a run works on, in seconds; the whole recording without one.
    pub fn set_range(&mut self, range: Option<(f64, f64)>) {
        self.range = range;
    }

    pub fn start(
        &mut self,
        label: impl Into<SharedString>,
        window: &Window,
        cx: &mut Context<Self>,
    ) {
        self.value = None;
        self.waits = false;
        if let Some(sound) = self.next_sound.take() {
            self.sound = sound;
        }
        self.shown = Shown {
            risen: self.shown.risen,
            ..Shown::default()
        };
        self.stage_start = None;
        self.started = Instant::now();
        self.enter(Phase::Running, label, window, cx);
    }

    /// `waits`: how long this one takes is not known.
    pub fn stage(&mut self, label: impl Into<SharedString>, waits: bool, cx: &mut Context<Self>) {
        self.stage_start = None;
        self.waits = waits;
        self.say(label, cx);
    }

    /// Changes the words only.
    pub fn say(&mut self, label: impl Into<SharedString>, cx: &mut Context<Self>) {
        let label = label.into();
        if label != self.label {
            self.label = label;
            self.labels += 1;
            cx.notify();
        }
    }

    pub fn set_value(&mut self, value: f32, cx: &mut Context<Self>) {
        let value = if value.is_finite() {
            value.clamp(0., 100.)
        } else {
            return;
        };
        self.value = Some(value);
        self.stage_start.get_or_insert((Instant::now(), value));
        cx.notify();
    }

    /// Stopping, or one of the ends.
    pub fn enter(
        &mut self,
        phase: Phase,
        label: impl Into<SharedString>,
        window: &Window,
        cx: &mut Context<Self>,
    ) {
        self.phase = phase;
        self.say(label, cx);
        self.move_on(window, cx);
        cx.notify();
    }

    fn is_waiting(&self) -> bool {
        self.phase == Phase::Running && (self.waits || self.value.is_none())
    }

    fn goal(&self) -> Shown {
        let risen = if self.sound.is_some() { 1. } else { 0. };
        Shown {
            risen,
            ..self.goal_of_phase()
        }
    }

    fn goal_of_phase(&self) -> Shown {
        let value = self.value.unwrap_or(0.);
        match self.phase {
            Phase::Idle => Shown::default(),
            Phase::Running => Shown {
                value,
                wander: if self.is_waiting() { 1. } else { 0. },
                ..Shown::default()
            },
            Phase::Stopping => Shown {
                value,
                pale: 1.,
                ..Shown::default()
            },
            Phase::Done => Shown {
                value: 100.,
                ..Shown::default()
            },
            // A run that failed at once still shows that it did.
            Phase::Failed => Shown {
                value: value.max(4.),
                red: 1.,
                ..Shown::default()
            },
            Phase::Cancelled => Shown {
                pale: 1.,
                ..Shown::default()
            },
        }
    }

    /// Draws frame after frame until everything stands where it belongs.
    fn move_on(&mut self, window: &Window, cx: &mut Context<Self>) {
        self.moved = Instant::now();
        self.motion = Some(cx.spawn_in(window, async move |this, cx| {
            loop {
                let next = this.update_in(cx, |this, window, cx| {
                    let now = Instant::now();
                    let seconds = now.duration_since(this.moved).as_secs_f32();
                    this.moved = now;
                    let goal = this.goal();
                    this.shown = if cx.reduce_motion() || !window.is_window_active() {
                        goal
                    } else {
                        this.shown.towards(goal, seconds)
                    };
                    cx.notify();
                    if this.shown != goal || this.shown.wander > 0. {
                        Some(FRAME)
                    } else if !this.phase.is_working() {
                        None
                    } else if cx.reduce_motion() || !window.is_window_active() {
                        Some(RESTING_FRAME)
                    } else {
                        Some(LIGHT_FRAME)
                    }
                });
                match next {
                    Ok(Some(wait)) => cx.background_executor().timer(wait).await,
                    _ => break,
                }
            }
        }));
    }

    /// From the speed of this stage, once that is known.
    fn time_left(&self) -> Option<SharedString> {
        let (since, from) = self.stage_start?;
        let value = self.value?;
        let spent = since.elapsed();
        if self.phase != Phase::Running || spent < LEARN || value - from < 2. {
            return None;
        }
        time_left_text(spent.as_secs_f32() * (100. - value) / (value - from))
    }
}

fn time_left_text(seconds: f32) -> Option<SharedString> {
    if !seconds.is_finite() {
        return None;
    }
    let minutes = (seconds / 60.).round() as u32;
    Some(match (seconds as u32, minutes) {
        (0..=44, _) => "Less than a minute left".into(),
        (_, 0 | 1) => "About a minute left".into(),
        (_, 2..=59) => format!("About {minutes} minutes left").into(),
        _ => format!("About {} hr {} min left", minutes / 60, minutes % 60).into(),
    })
}

/// One moment of the sound as it is drawn.
struct SoundView {
    sound: Waveform,
    range: (f64, f64),
    /// 0 to 1
    heard: f32,
    risen: f32,
    ripple: f32,
    listens: bool,
    still: bool,
    time: f32,
    color: Hsla,
    rest: Hsla,
}

impl SoundView {
    fn paint(&self, bounds: Bounds<Pixels>, window: &mut Window) {
        let (width, height) = (f32::from(bounds.size.width), f32::from(bounds.size.height));
        let count = ((width + GAP) / (BAR + GAP)) as usize;
        if count == 0 {
            return;
        }
        // Filled to both edges, whatever is left over.
        let pitch = (width - BAR) / (count - 1).max(1) as f32;
        let head = self.heard * count as f32;
        let mut bars = self.sound.bars(self.range.0, self.range.1, count);
        spread(&mut bars);
        for (index, loud) in bars.into_iter().enumerate() {
            let at = index as f32;
            let heard = (head - at).clamp(0., 1.);
            let ripple = self.ripple * self.ripple_at(at / count as f32);
            let tall = loud * self.risen * self.sway(at, head) * (1. + 0.35 * ripple);
            let tall = (tall * height).clamp(BAR, height);
            let color = self.rest.blend(self.color.opacity(heard.max(ripple * 0.8)));
            let origin = bounds.origin + point(px(at * pitch), px((height - tall) / 2.));
            window.paint_quad(
                fill(Bounds::new(origin, size(px(BAR), px(tall))), color)
                    .corner_radii(px(BAR / 2.)),
            );
        }
    }

    /// The bars near where it listens move as if they spoke.
    fn sway(&self, at: f32, head: f32) -> f32 {
        let near = 1. - ((at + 0.5 - head).abs() / NEAR).min(1.);
        if !self.listens || self.still || near == 0. {
            return 1.;
        }
        let beat = (self.time * 9. + at * 1.7).sin() + (self.time * 5.3 - at * 0.9).sin();
        1. + 0.3 * swing(near) * beat
    }

    /// A soft wave from one end to the other, and again.
    fn ripple_at(&self, place: f32) -> f32 {
        let wave = if self.still {
            0.5
        } else {
            (self.time / LIGHT).fract() * 1.4 - 0.2
        };
        (-((place - wave) / 0.09).powi(2)).exp()
    }
}

/// Slow at both ends.
fn swing(progress: f32) -> f32 {
    0.5 - (progress * std::f32::consts::PI).cos() / 2.
}

impl Render for RunProgress {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = cx.theme();
        let (accent, track) = (theme.progress_bar, theme.foreground.opacity(0.1));
        let (green, red) = (theme.success, theme.danger);
        let still = cx.reduce_motion() || !window.is_window_active();
        let shown = self.shown;
        let color: Hsla = accent
            .blend(theme.muted_foreground.opacity(shown.pale))
            .blend(red.opacity(shown.red));
        let time = self.started.elapsed().as_secs_f32();
        let is_waiting = self.is_waiting();

        let light = (self.phase.is_working() && !still && !is_waiting).then(|| {
            // Two thirds of the time passing, then a pause.
            let pass = swing(((time % LIGHT) / (LIGHT * 0.66)).min(1.));
            let half = |angle| {
                div().h_full().w(LIGHT_WIDTH / 2.).bg(linear_gradient(
                    angle,
                    linear_color_stop(white().opacity(0.), 0.),
                    linear_color_stop(white().opacity(0.45), 1.),
                ))
            };
            h_flex()
                .absolute()
                .top_0()
                .h_full()
                .left(relative(pass))
                .ml(-LIGHT_WIDTH * (1. - pass))
                .child(half(90.))
                .child(half(270.))
        });
        let wander = (shown.wander > 0.).then(|| {
            let turn = (time / WANDER) % 2.;
            let there = if turn < 1. { turn } else { 2. - turn };
            let left = if still { 0.5 } else { swing(there) };
            div()
                .absolute()
                .top_0()
                .h_full()
                .w(relative(WANDER_WIDTH))
                .left(relative(left * (1. - WANDER_WIDTH)))
                .rounded_full()
                .bg(accent.opacity(shown.wander))
        });
        let sound = self.sound.clone().map(|sound| {
            let view = SoundView {
                range: self.range.unwrap_or((0., sound.seconds())),
                sound,
                heard: shown.value / 100.,
                risen: shown.risen,
                ripple: shown.wander,
                listens: self.phase == Phase::Running && !is_waiting,
                still,
                time,
                color,
                rest: theme.foreground.opacity(0.18),
            };
            canvas(
                |_, _, _| (),
                move |bounds, (), window, _| view.paint(bounds, window),
            )
            .size_full()
        });
        let bar = Progress::new("progress")
            .value(self.value.unwrap_or(0.))
            .indeterminate(is_waiting)
            .accessibility_label(self.label.clone())
            .relative()
            .w_full()
            .map(|bar| match sound {
                Some(sound) => bar.h(SOUND).child(sound),
                None => bar
                    .h(TRACK)
                    .rounded_full()
                    .overflow_hidden()
                    .bg(track)
                    .when(shown.value > 0., |bar| {
                        bar.child(
                            div()
                                .absolute()
                                .top_0()
                                .left_0()
                                .h_full()
                                .w(relative(shown.value / 100.))
                                .min_w(TRACK)
                                .rounded_full()
                                .overflow_hidden()
                                .bg(color)
                                .children(light),
                        )
                    })
                    .children(wander),
            });

        let mark = match self.phase {
            Phase::Done => Some((IconName::CircleCheck, green)),
            Phase::Failed => Some((IconName::CircleX, red)),
            _ => None,
        }
        .map(|(icon, color)| {
            let icon = Icon::new(icon).text_color(color);
            div()
                .size(px(16.))
                .flex()
                .items_center()
                .justify_center()
                .child(icon.size(px(16.)).with_animation(
                    ("mark", self.labels),
                    gpui_kit::Animation::new(Duration::from_millis(420)),
                    // Grows a little past its size and settles.
                    |icon, time| {
                        let back = time - 1.;
                        let size = 1. + 2.7 * back.powi(3) + 1.7 * back.powi(2);
                        icon.size(px(16. * size.max(0.)))
                    },
                ))
        });
        let words = div().text_sm().child(self.label.clone()).with_animation(
            ("label", self.labels),
            gpui_kit::Animation::new(Duration::from_millis(220)),
            |words, time| words.opacity(1. - (1. - time).powi(2)),
        );
        let left = self.time_left();
        let percent = (self.phase == Phase::Running && !is_waiting)
            .then(|| format!("{}%", shown.value.round()));
        v_flex()
            .gap_2()
            .child(
                h_flex()
                    .h(px(16.))
                    .gap_1p5()
                    .children(mark)
                    .child(words)
                    .child(div().flex_1())
                    .child(
                        h_flex()
                            .gap_2()
                            .text_sm()
                            .text_color(cx.theme().muted_foreground)
                            // Digits of one width: the text stands still as it counts.
                            .font_features(FontFeatures(std::sync::Arc::new(vec![(
                                "tnum".into(),
                                1,
                            )])))
                            .children(left)
                            .children(percent),
                    ),
            )
            .child(bar)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn glides_to_a_value_and_never_past_it() {
        let goal = Shown {
            value: 60.,
            ..Shown::default()
        };
        let mut shown = Shown::default();
        let mut earlier = 0.;
        for _ in 0..600 {
            shown = shown.towards(goal, 1. / 60.);
            assert!(shown.value >= earlier && shown.value <= 60.);
            earlier = shown.value;
        }
        assert_eq!(shown, goal, "it comes to rest");
    }

    #[test]
    fn looks_the_same_at_any_frame_rate() {
        let goal = Shown {
            value: 100.,
            ..Shown::default()
        };
        let run = |frames: u32| {
            (0..frames).fold(Shown::default(), |shown, _| {
                shown.towards(goal, 0.5 / frames as f32)
            })
        };
        assert!((run(15).value - run(60).value).abs() < 0.1);
    }

    #[test]
    fn says_how_long_is_left_in_round_words() {
        let text = |seconds| time_left_text(seconds).unwrap();
        assert_eq!(text(20.), "Less than a minute left");
        assert_eq!(text(70.), "About a minute left");
        assert_eq!(text(400.), "About 7 minutes left");
        assert_eq!(text(4_500.), "About 1 hr 15 min left");
        assert_eq!(time_left_text(f32::INFINITY), None);
    }
}
