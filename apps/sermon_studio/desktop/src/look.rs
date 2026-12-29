//! How the window looks: the colours, sizes and shapes of macOS 27.
//!
//! Apple publishes the text sizes (Human Interface Guidelines, Typography).
//! The heights and colours were read from AppKit on macOS 27.2.

use gpui_kit::component::button::{Button, ButtonVariants as _};
use gpui_kit::component::input::Input;
use gpui_kit::component::{ActiveTheme as _, Disableable as _, Theme, ThemeMode};
use gpui_kit::{
    App, Div, Hsla, IntoElement, ParentElement as _, Pixels, Rgba, Styled, Window, black, div,
    prelude::FluentBuilder as _, px, rgb, white,
};

use crate::glass::{self, Tint};

/// A push button, pop-up button or text field of the regular size.
pub const CONTROL: Pixels = px(24.);
/// A row of a grouped form.
pub const ROW: Pixels = px(36.);
/// From the edge of the window to what it holds.
pub const MARGIN: Pixels = px(20.);
/// From the edge of a group to what it holds.
pub const INSET: Pixels = px(10.);
/// A button on glass: the large size, which is a capsule.
const CAPSULE: Pixels = px(28.);
/// The corners of a group.
pub const GROUP_RADIUS: Pixels = px(16.);
/// A window that has a title and no toolbar.
pub const TITLE_BAR: Pixels = px(32.);
const CONTROL_RADIUS: Pixels = px(6.);
/// Makes the kit's `text_sm` the 13 points of body text and headlines, and its
/// `text_xs` the 11 of subheadlines.
const TEXT_UNIT: f32 = 13. / 0.875;

/// What the person chose in System Settings.
struct Choices {
    accent: Hsla,
    more_contrast: bool,
}

/// Follows the light or dark appearance, the accent colour and the contrast of
/// the system, and Reduce Transparency. Again whenever the window comes to the front: the accent has no
/// notice of its own.
pub fn follow_system(window: &mut Window, cx: &mut App) {
    glass::follow_system(window);
    apply(window.appearance().into(), cx);
}

pub fn apply(mode: ThemeMode, cx: &mut App) {
    let Choices {
        accent,
        more_contrast,
    } = choices();
    let dark = mode.is_dark();
    let ink = if dark { white() } else { black() };
    let page = page_of(dark);
    let group: Hsla = if dark { rgb(0x2a2a2a) } else { rgb(0xf7f7f7) }.into();
    let menu: Hsla = if dark { rgb(0x2d2d2d) } else { rgb(0xffffff) }.into();
    let label = ink.opacity(if more_contrast { 1. } else { 0.85 });
    let second_label = ink.opacity(match (more_contrast, dark) {
        (true, _) => 0.75,
        (false, true) => 0.55,
        (false, false) => 0.5,
    });
    let line = ink.opacity(match (more_contrast, dark) {
        (true, _) => 0.45,
        (false, true) => 0.12,
        (false, false) => 0.1,
    });
    let pressed = accent.blend(black().opacity(0.15));

    Theme::change(mode, None, cx);
    Theme::update(cx, |theme| {
        theme.font_size = px(TEXT_UNIT);
        theme.radius = CONTROL_RADIUS;
        theme.radius_lg = GROUP_RADIUS;

        // The kit covers the window with it: with glass thin enough to let the
        // desktop through.
        theme.background = match (glass::is_on(), dark) {
            (false, _) => page,
            (true, true) => page.opacity(0.45),
            (true, false) => page.opacity(0.4),
        };
        theme.foreground = label;
        theme.muted_foreground = second_label;
        theme.border = line;
        theme.input = ink.opacity(if more_contrast { 0.5 } else { 0.15 });
        theme.caret = accent;
        theme.selection = accent.opacity(0.3);
        theme.ring = accent;
        theme.group_box = group;
        theme.title_bar = page;
        theme.title_bar_border = page;

        theme.primary = accent;
        theme.primary_hover = accent;
        theme.primary_active = pressed;
        theme.primary_foreground = white();
        theme.button_primary = accent;
        theme.button_primary_hover = accent;
        theme.button_primary_active = pressed;
        theme.button_primary_foreground = white();
        // macOS does not light a button under the pointer, only a pressed one.
        theme.button_secondary = ink.opacity(if dark { 0.12 } else { 0.08 });
        theme.button_secondary_hover = theme.button_secondary;
        theme.button_secondary_active = ink.opacity(if dark { 0.2 } else { 0.16 });
        theme.button_secondary_foreground = label;

        theme.popover = menu;
        theme.popover_foreground = label;
        theme.accent = accent;
        theme.accent_foreground = white();
        theme.colors.list = menu;
        theme.list_hover = accent.opacity(0.15);
        theme.list_active = accent.opacity(0.15);
        theme.list_active_border = gpui_kit::transparent_black();

        theme.success = if dark { rgb(0x30d158) } else { rgb(0x34c759) }.into();
        theme.danger = if dark { rgb(0xff4245) } else { rgb(0xff383c) }.into();
        theme.progress_bar = accent;
        theme.slider_bar = accent;
        theme.slider_thumb = white();
    });
}

/// A push button of the regular size; the one that matters is `primary` too.
pub fn sized(button: Button) -> Button {
    button.h(CONTROL).px_3()
}

/// A button of its own on the window: a capsule of glass, tinted when it is the
/// one that matters. Without glass it is a plain capsule.
pub fn capsule(
    id: &'static str,
    primary: bool,
    disabled: bool,
    cx: &App,
    build: impl FnOnce(Button) -> Button,
) -> impl IntoElement {
    let button = build(Button::new(id)).disabled(disabled);
    let glass = glass::is_on();
    // Behind other windows the system takes the tint away, and white words
    // could not be read.
    let tinted = primary && !(glass && cx.active_window().is_none());
    let button = if tinted {
        button.primary()
    } else {
        button.secondary()
    };
    let button = button.h(CAPSULE).px_4().rounded(CAPSULE / 2.);
    let pressed = cx.theme().foreground.opacity(0.12);
    div()
        .relative()
        .flex_none()
        .when(glass, |this| {
            let tint = if primary && !disabled {
                Tint::Accent
            } else {
                Tint::None
            };
            this.child(glass::pane(id, CAPSULE / 2., tint))
        })
        .child(if glass {
            button
                .bg(gpui_kit::transparent_black())
                .active(move |style| style.bg(pressed))
        } else {
            button
        })
}

/// A group of controls, on glass where there is any.
pub fn group(id: &'static str, cx: &App) -> Div {
    let group = div().relative().rounded(GROUP_RADIUS);
    if glass::is_on() {
        group.child(glass::pane(id, GROUP_RADIUS, Tint::None))
    } else {
        group.bg(cx.theme().group_box)
    }
}

/// Under what is read, the transcript and the log: a veil that lets the glass
/// through and still keeps the text clear on any desktop.
pub fn reading(cx: &App) -> Hsla {
    if glass::is_on() {
        page_of(cx.theme().is_dark()).opacity(0.4)
    } else {
        cx.theme().group_box
    }
}

fn page_of(dark: bool) -> Hsla {
    if dark { rgb(0x1e1e1e) } else { rgb(0xffffff) }.into()
}

/// A text field as high as the buttons beside it. `Input::h` is for text areas
/// only.
pub fn field(input: Input) -> Input {
    Styled::h(input, CONTROL)
}

#[cfg(target_os = "macos")]
fn choices() -> Choices {
    use objc2_app_kit::{NSColor, NSColorSpace, NSWorkspace};

    let accent = NSColor::controlAccentColor()
        .colorUsingColorSpace(&NSColorSpace::sRGBColorSpace())
        .map_or(SYSTEM_BLUE, |color| Rgba {
            r: color.redComponent() as f32,
            g: color.greenComponent() as f32,
            b: color.blueComponent() as f32,
            a: 1.,
        });
    Choices {
        accent: accent.into(),
        more_contrast: NSWorkspace::sharedWorkspace().accessibilityDisplayShouldIncreaseContrast(),
    }
}

#[cfg(not(target_os = "macos"))]
fn choices() -> Choices {
    Choices {
        accent: SYSTEM_BLUE.into(),
        more_contrast: false,
    }
}

const SYSTEM_BLUE: Rgba = Rgba {
    r: 0.,
    g: 0.478,
    b: 1.,
    a: 1.,
};
