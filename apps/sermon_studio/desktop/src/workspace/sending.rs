//! The finished sermon goes to the church's backend with one press.

use gpui_kit::component::button::{Button, ButtonVariants as _};
use gpui_kit::component::input::{Input, InputState};
use gpui_kit::component::{ActiveTheme as _, WindowExt as _, h_flex, v_flex};
use gpui_kit::{
    AppContext as _, Context, Entity, IntoElement, ParentElement as _, Styled as _, Window, div,
    prelude::FluentBuilder as _, px,
};

use super::Workspace;
use super::actions::set_text;
use super::layout::row;
use crate::engine::{EngineEvent, SendRequest};
use crate::look::{self, INSET, ROW};
use crate::time_text::is_day;

pub(super) struct Sending {
    /// The backend's address; empty when the configuration names none.
    pub church: String,
    title: Entity<InputState>,
    speaker: Entity<InputState>,
    date: Entity<InputState>,
    email: Entity<InputState>,
    password: Entity<InputState>,
    /// Also kept in the system's keychain, for the next time.
    token: Option<String>,
    /// What to send after signing in, and whether to publish it.
    waiting: Option<bool>,
}

impl Sending {
    pub fn new(window: &mut Window, cx: &mut Context<Workspace>) -> Self {
        let mut field = |placeholder: &'static str| {
            cx.new(|cx| InputState::new(window, cx).placeholder(placeholder))
        };
        let (title, speaker, date) = (field(""), field(""), field("2027-01-03"));
        let email = field("you@example.com");
        Self {
            church: String::new(),
            title,
            speaker,
            date,
            email,
            password: cx.new(|cx| {
                InputState::new(window, cx)
                    .masked(true)
                    .placeholder("Password")
            }),
            token: None,
            waiting: None,
        }
    }

    pub fn clear(&self, window: &mut Window, cx: &mut Context<Workspace>) {
        for field in [&self.title, &self.speaker, &self.date] {
            set_text(field, "", window, cx);
        }
    }
}

impl Workspace {
    /// Fills in what stands on the cover; the person looks it over.
    pub(super) fn read_details(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let Some(finished) = self
            .finished
            .as_ref()
            .filter(|_| !self.sending.church.is_empty())
        else {
            return;
        };
        let (engine, source, folder) = (
            self.engine.clone(),
            finished.source.clone(),
            finished.output_dir.clone(),
        );
        let answer = cx.background_spawn({
            let folder = folder.clone();
            async move { engine.details(&source, &folder) }
        });
        cx.spawn_in(window, async move |this, cx| {
            let answer = answer.await;
            let _ = this.update_in(cx, |this, window, cx| {
                // Another sermon may be there by now.
                let same = this
                    .finished
                    .as_ref()
                    .is_some_and(|now| now.output_dir == folder);
                match answer {
                    Ok(EngineEvent::Details {
                        title,
                        speaker,
                        date,
                    }) if same => {
                        for (field, text) in [
                            (&this.sending.title, title),
                            (&this.sending.speaker, speaker),
                            (&this.sending.date, date),
                        ] {
                            // What was typed meanwhile stays.
                            if field.read(cx).value().is_empty() {
                                set_text(field, text, window, cx);
                            }
                        }
                    }
                    Err(error) => this.add_log(format!("The cover could not be read: {error:#}")),
                    _ => {}
                }
                cx.notify();
            });
        })
        .detach();
    }

    pub(super) fn send(&mut self, publish: bool, window: &mut Window, cx: &mut Context<Self>) {
        if self.is_busy() || self.finished.is_none() {
            return;
        }
        let text = |field: &Entity<InputState>| field.read(cx).value().trim().to_owned();
        let missing = if text(&self.sending.title).is_empty() {
            Some("Write the title of the sermon.")
        } else if text(&self.sending.speaker).is_empty() {
            Some("Write who gave the sermon.")
        } else if !is_day(&text(&self.sending.date)) {
            Some("Write the date as 2027-01-03.")
        } else if self.transcript.read(cx).value().trim().is_empty() {
            Some("The transcript is empty.")
        } else {
            None
        };
        if let Some(missing) = missing {
            return self.report("Not sent yet", missing, window, cx);
        }
        self.sending.waiting = Some(publish);
        if self.sending.token.is_some() {
            return self.send_now(window, cx);
        }
        let kept = cx.read_credentials(&self.sending.church);
        cx.spawn_in(window, async move |this, cx| {
            let kept = kept.await;
            let _ = this.update_in(cx, |this, window, cx| {
                match kept {
                    Ok(Some((_, token))) => {
                        this.sending.token = String::from_utf8(token).ok();
                    }
                    Ok(None) => {}
                    Err(error) => this.add_log(format!("The keychain said: {error:#}")),
                }
                if this.sending.token.is_some() {
                    this.send_now(window, cx);
                } else {
                    this.ask_to_sign_in(window, cx);
                }
            });
        })
        .detach();
    }

    fn send_now(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let (Some(finished), Some(publish)) = (&self.finished, self.sending.waiting) else {
            return;
        };
        if self.is_busy() {
            return;
        }
        // Used once: the process answers with the next.
        let Some(refresh_token) = self.sending.token.take() else {
            return;
        };
        let text = |field: &Entity<InputState>| field.read(cx).value().trim().to_owned();
        let request = SendRequest {
            refresh_token,
            title: text(&self.sending.title),
            speaker: text(&self.sending.speaker),
            date: text(&self.sending.date),
            text: self.transcript.read(cx).value().trim().to_owned(),
            publish,
        };
        let source = finished.source.clone();
        match self.engine.send(&finished.output_dir, &request) {
            Ok((processing, events)) => {
                self.follow(processing, events, source, "Not sent", window, cx);
            }
            Err(error) => self.report("Not sent", format!("{error:#}"), window, cx),
        }
    }

    pub(super) fn keep_token(&mut self, token: String, name: &str, cx: &mut Context<Self>) {
        let name = if name.is_empty() { "co-worker" } else { name };
        let kept = cx.write_credentials(&self.sending.church, name, token.as_bytes());
        self.sending.token = Some(token);
        cx.spawn(async move |this, cx| {
            if let Err(error) = kept.await {
                let _ = this.update(cx, |this, cx| {
                    this.add_log(format!(
                        "Signed in until this window closes; the keychain said: {error:#}"
                    ));
                    cx.notify();
                });
            }
        })
        .detach();
    }

    pub(super) fn ask_to_sign_in(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.sending.token = None;
        let (email, password) = (self.sending.email.clone(), self.sending.password.clone());
        let workspace = cx.entity().downgrade();
        email.update(cx, |email, cx| email.focus(window, cx));
        window.open_dialog(cx, move |dialog, _, cx| {
            let workspace = workspace.clone();
            dialog
                .title("Sign in to the church")
                .w(px(380.))
                .child(
                    v_flex()
                        .gap_3()
                        .child(
                            div()
                                .text_sm()
                                .text_color(cx.theme().muted_foreground)
                                .child(
                                    "With your account of the Admin Web. The password is not kept.",
                                ),
                        )
                        .child(
                            look::field(Input::new(&email))
                                .id("email-field")
                                .aria_label("Email"),
                        )
                        .child(
                            look::field(Input::new(&password))
                                .id("password-field")
                                .aria_label("Password"),
                        ),
                )
                // Return in a field does what the button does.
                .on_ok({
                    let workspace = workspace.clone();
                    move |_, window, cx| {
                        workspace
                            .update(cx, |this, cx| this.sign_in(window, cx))
                            .unwrap_or(true)
                    }
                })
                .footer(
                    h_flex()
                        .gap_2()
                        .justify_end()
                        .child(
                            look::sized(Button::new("not-now"))
                                .secondary()
                                .label("Cancel")
                                .on_click(|_, window, cx| window.close_dialog(cx)),
                        )
                        .child(
                            look::sized(Button::new("sign-in"))
                                .primary()
                                .label("Sign In and Send")
                                .on_click(move |_, window, cx| {
                                    let gone = workspace
                                        .update(cx, |this, cx| this.sign_in(window, cx))
                                        .unwrap_or(true);
                                    if gone {
                                        window.close_dialog(cx);
                                    }
                                }),
                        ),
                )
        });
    }

    /// Whether the dialog can go.
    fn sign_in(&mut self, window: &mut Window, cx: &mut Context<Self>) -> bool {
        let email = self.sending.email.read(cx).value().trim().to_owned();
        let password = self.sending.password.read(cx).value().to_string();
        if email.is_empty() || password.is_empty() {
            return false;
        }
        set_text(&self.sending.password, "", window, cx);
        let engine = self.engine.clone();
        let answer = cx.background_spawn(async move { engine.sign_in(&email, &password) });
        cx.spawn_in(window, async move |this, cx| {
            let answer = answer.await;
            let _ = this.update_in(cx, |this, window, cx| match answer {
                Ok(EngineEvent::SignedIn {
                    refresh_token,
                    name,
                }) => {
                    this.keep_token(refresh_token, &name, cx);
                    this.send_now(window, cx);
                }
                Ok(_) => {}
                Err(error) => {
                    this.report("Not signed in", format!("{error:#}"), window, cx);
                    this.ask_to_sign_in(window, cx);
                }
            });
        })
        .detach();
        true
    }

    /// What goes with the transcript, and the two ways to send it.
    pub(super) fn sending_form(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let blocked = self.is_busy() || self.finished.is_none();
        let rows = [
            row(
                "Title",
                look::field(Input::new(&self.sending.title))
                    .id("title-field")
                    .aria_label("Title"),
                [],
            ),
            row(
                "Speaker",
                look::field(Input::new(&self.sending.speaker))
                    .id("speaker-field")
                    .aria_label("Speaker"),
                [],
            ),
            row(
                "Date",
                look::field(Input::new(&self.sending.date))
                    .id("date-field")
                    .aria_label("Date"),
                [],
            ),
        ];
        v_flex()
            .flex_none()
            .gap_3()
            .child(
                look::group("sending", cx)
                    .px(INSET)
                    .children(rows.into_iter().enumerate().map(|(index, row)| {
                        row.h(ROW).when(index > 0, |row| {
                            row.border_t_1().border_color(cx.theme().border)
                        })
                    })),
            )
            .child(
                h_flex()
                    .gap_2()
                    .justify_end()
                    .child(look::capsule("send-draft", false, blocked, cx, |button| {
                        button.label("Send as Draft").on_click(
                            cx.listener(|this, _, window, cx| this.send(false, window, cx)),
                        )
                    }))
                    .child(look::capsule("publish", true, blocked, cx, |button| {
                        button.label("Publish").on_click(
                            cx.listener(|this, _, window, cx| this.send(true, window, cx)),
                        )
                    })),
            )
    }
}
