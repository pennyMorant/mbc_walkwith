use gpui_kit::component::button::{Button, ButtonVariants as _};
use gpui_kit::component::input::{Input, InputState, Textarea};
use gpui_kit::component::resizable::{h_resizable, resizable_panel};
use gpui_kit::component::select::Select;
use gpui_kit::component::{ActiveTheme as _, Disableable as _, TitleBar, h_flex, v_flex};
use gpui_kit::{
    Context, Div, Entity, FontWeight, InteractiveElement as _, IntoElement, ParentElement as _,
    Render, StatefulInteractiveElement as _, Styled as _, Window, div, prelude::FluentBuilder as _,
    px,
};

use super::Workspace;
use crate::glass;
use crate::look::{self, GROUP_RADIUS, INSET, MARGIN, ROW, TITLE_BAR};

impl Render for Workspace {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        v_flex()
            .size_full()
            .text_color(cx.theme().foreground)
            .child(title_bar())
            .child(
                div().flex_1().min_h_0().child(
                    h_resizable("sides")
                        .child(
                            resizable_panel()
                                .size(px(650.))
                                .child(self.recording_side(cx)),
                        )
                        .child(resizable_panel().child(self.transcript_side(cx))),
                ),
            )
            .child(glass::hide_unused())
    }
}

impl Workspace {
    fn recording_side(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let has_picture = self.preview.read(cx).has_picture();
        let config = format!("Config: {}", self.engine.config().display());
        v_flex()
            .size_full()
            .px(MARGIN)
            .pb(MARGIN)
            .pt_1()
            .gap_3()
            .child(note(config, cx))
            .child(self.form(cx))
            .child(note(self.media_summary.clone(), cx))
            .child(
                look::group("sound", cx)
                    .flex()
                    .flex_col()
                    .gap_3()
                    .p(INSET)
                    .when(has_picture, |this| this.flex_1().min_h_0())
                    .child(
                        div()
                            .when(has_picture, |this| this.flex_1().min_h_0())
                            .child(self.preview.clone()),
                    )
                    .child(self.progress.clone()),
            )
            .child(self.actions(cx))
            .child(self.log_lines(!has_picture, cx))
    }

    fn form(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let position_button = |id: &'static str,
                               field: &Entity<InputState>,
                               cx: &mut Context<Self>| {
            let field = field.clone();
            look::sized(Button::new(id))
                .secondary()
                .label("Set from Player")
                .on_click(
                    cx.listener(move |this, _, window, cx| this.use_position(&field, window, cx)),
                )
        };
        let download = look::sized(Button::new("download"))
            .secondary()
            .label("Download")
            .disabled(self.is_busy())
            .on_click(cx.listener(|this, _, window, cx| this.start_download(window, cx)));
        let browse = look::sized(Button::new("browse"))
            .secondary()
            .label("Browse")
            .on_click(cx.listener(|this, _, window, cx| this.browse_source(window, cx)));
        let choose = look::sized(Button::new("choose"))
            .secondary()
            .label("Choose")
            .on_click(cx.listener(|this, _, window, cx| this.browse_output(window, cx)));
        let media_end = look::sized(Button::new("media-end"))
            .secondary()
            .label("Use Media End")
            .on_click(cx.listener(|this, _, window, cx| this.use_media_end(window, cx)));
        let obs_folder = look::sized(Button::new("obs-folder"))
            .secondary()
            .label("Choose")
            .on_click(cx.listener(|this, _, window, cx| this.browse_obs(window, cx)));
        let with_obs = look::sized(Button::new("with-obs"))
            .secondary()
            .label("Transcribe Live")
            .disabled(self.is_busy())
            .on_click(cx.listener(|this, _, window, cx| this.start_with_obs(window, cx)));
        let rows = [
            row(
                "Recent",
                Select::new(&self.recent)
                    .h(look::CONTROL)
                    .accessibility_label("Recent")
                    .placeholder("Recent recordings"),
                [],
            ),
            row(
                "YouTube link",
                look::field(Input::new(&self.link))
                    .id("link-field")
                    .aria_label("YouTube link"),
                [download],
            ),
            row(
                "OBS recordings",
                look::field(Input::new(&self.obs))
                    .id("obs-field")
                    .aria_label("OBS recordings"),
                [obs_folder, with_obs],
            ),
            row(
                "Source media",
                look::field(Input::new(&self.source))
                    .id("source-field")
                    .aria_label("Source media"),
                [browse],
            ),
            row(
                "Output parent",
                look::field(Input::new(&self.output))
                    .id("output-field")
                    .aria_label("Output parent"),
                [choose],
            ),
            row(
                "Start",
                look::field(Input::new(&self.start))
                    .id("start-field")
                    .aria_label("Start"),
                [position_button("start", &self.start, cx)],
            ),
            row(
                "End",
                look::field(Input::new(&self.end))
                    .id("end-field")
                    .aria_label("End"),
                [position_button("end", &self.end, cx), media_end],
            ),
            row(
                "Whisper model",
                Select::new(&self.model)
                    .h(look::CONTROL)
                    .accessibility_label("Whisper model"),
                [],
            ),
            row(
                "Language",
                Select::new(&self.language)
                    .h(look::CONTROL)
                    .accessibility_label("Language"),
                [],
            ),
        ];
        look::group("form", cx)
            .px(INSET)
            .children(rows.into_iter().enumerate().map(|(index, row)| {
                row.h(ROW).when(index > 0, |row| {
                    row.border_t_1().border_color(cx.theme().border)
                })
            }))
    }

    fn actions(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let busy = self.is_busy();
        h_flex()
            .gap_2()
            .child(look::capsule("doctor", false, busy, cx, |button| {
                button
                    .label("Run Doctor")
                    .on_click(cx.listener(|this, _, window, cx| this.run_doctor(window, cx)))
            }))
            .child(div().flex_1())
            .child(look::capsule(
                "cancel",
                false,
                self.processing.is_none(),
                cx,
                |button| {
                    button.label("Cancel").on_click(
                        cx.listener(|this, _, window, cx| this.cancel_processing(window, cx)),
                    )
                },
            ))
            .child(look::capsule("process", true, busy, cx, |button| {
                button
                    .label("Extract and Transcribe")
                    .on_click(cx.listener(|this, _, window, cx| this.start_processing(window, cx)))
            }))
            .child(look::capsule(
                "open",
                false,
                self.finished.is_none(),
                cx,
                |button| {
                    button
                        .label("Open Output")
                        .on_click(cx.listener(|this, _, _, cx| this.open_output(cx)))
                },
            ))
    }

    /// The log takes the room a picture leaves.
    fn log_lines(&self, fills: bool, cx: &mut Context<Self>) -> impl IntoElement {
        v_flex()
            .map(|this| {
                if fills {
                    this.flex_1().min_h_0()
                } else {
                    this.h(px(140.))
                }
            })
            .gap_1()
            .child(heading("Processing log"))
            .child(
                look::group("log-glass", cx).flex_1().min_h_0().child(
                    div()
                        .id("log")
                        .size_full()
                        .p(INSET)
                        .overflow_y_scroll()
                        .track_scroll(&self.log_scroll)
                        .rounded(GROUP_RADIUS)
                        .bg(look::reading(cx))
                        .text_xs()
                        .text_color(cx.theme().muted_foreground)
                        .children(self.log.iter().map(|line| div().child(line.clone()))),
                ),
            )
    }

    fn transcript_side(&self, cx: &mut Context<Self>) -> impl IntoElement {
        v_flex()
            .size_full()
            .px(MARGIN)
            .pb(MARGIN)
            .pt_1()
            .gap_3()
            .child(
                h_flex()
                    .justify_between()
                    .child(heading("Transcript"))
                    .child(look::capsule(
                        "save",
                        false,
                        self.finished.is_none(),
                        cx,
                        |button| {
                            button.label("Save Reviewed Transcript").on_click(
                                cx.listener(|this, _, window, cx| this.save_transcript(window, cx)),
                            )
                        },
                    )),
            )
            .child(
                look::group("transcript", cx).flex_1().min_h_0().child(
                    Textarea::new(&self.transcript)
                        .aria_label("Transcript")
                        .bordered(false)
                        .text_sm()
                        .bg(look::reading(cx))
                        .rounded(GROUP_RADIUS)
                        .h_full(),
                ),
            )
            .when(!self.sending.church.is_empty(), |this| {
                this.child(self.sending_form(cx))
            })
    }
}

/// The title in the middle, on the colour of the window.
fn title_bar() -> impl IntoElement {
    div()
        .relative()
        .flex_none()
        .h(TITLE_BAR)
        .child(
            TitleBar::new()
                .h(TITLE_BAR)
                .border_b_0()
                .bg(gpui_kit::transparent_black()),
        )
        .child(
            h_flex()
                .absolute()
                .inset_0()
                .justify_center()
                .child(heading("Sermon Studio")),
        )
}

fn heading(text: &'static str) -> impl IntoElement {
    div()
        .text_sm()
        .font_weight(FontWeight::SEMIBOLD)
        .child(text)
}

fn note(text: impl Into<gpui_kit::SharedString>, cx: &Context<Workspace>) -> impl IntoElement {
    div()
        .text_xs()
        .text_color(cx.theme().muted_foreground)
        .child(text.into())
}

pub(super) fn row<const N: usize>(
    label: &'static str,
    field: impl IntoElement,
    buttons: [Button; N],
) -> Div {
    h_flex()
        .gap_2()
        .child(div().w(px(110.)).flex_none().text_sm().child(label))
        .child(div().flex_1().min_w_0().child(field))
        .children(buttons)
}
