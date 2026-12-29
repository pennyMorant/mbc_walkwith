//! Liquid Glass: the system's own, behind what the window draws.
//!
//! The window is drawn on one see-through view. For each pane an
//! `NSGlassEffectView` lies under that view, where the pane was laid out. The
//! system makes it look right on any desktop, light or dark, and as clear as
//! the person set it. Without it (before macOS 26, on Linux, with Reduce
//! Transparency, in tests) panes are plain fills.
//!
//! What is read, the transcript and the log, has a veil over it (`look.rs`).

#[cfg(target_os = "macos")]
pub use mac::{follow_system, hide_unused, is_on, pane, turn_on};
#[cfg(not(target_os = "macos"))]
pub use plain::{follow_system, hide_unused, is_on, pane, turn_on};

/// What a pane is for, and so its tint.
#[derive(Clone, Copy, PartialEq)]
pub enum Tint {
    None,
    /// The one button that matters.
    Accent,
}

#[cfg(target_os = "macos")]
mod mac {
    use std::cell::{Cell, RefCell};
    use std::collections::HashMap;

    use gpui_kit::{
        Bounds, IntoElement, Pixels, Styled as _, Window, WindowBackgroundAppearance, canvas,
    };
    use objc2::rc::Retained;
    use objc2::runtime::AnyClass;
    use objc2::{ClassType as _, MainThreadMarker, MainThreadOnly as _};
    use objc2_app_kit::{NSColor, NSGlassEffectView, NSView, NSWindowOrderingMode, NSWorkspace};
    use objc2_foundation::{NSPoint, NSRect, NSSize};
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};

    use super::Tint;

    struct Pane {
        view: Retained<NSGlassEffectView>,
        tint: Tint,
        used: bool,
    }

    thread_local! {
        static ON: Cell<bool> = const { Cell::new(false) };
        /// Whether `turn_on` was called: a test never does.
        static WANTED: Cell<bool> = const { Cell::new(false) };
        static PANES: RefCell<HashMap<&'static str, Pane>> = RefCell::default();
    }

    /// For a real window; a test has none to lay glass under.
    pub fn turn_on(window: &mut Window) {
        WANTED.set(true);
        lay(window);
    }

    /// Reduce Transparency can have been switched since.
    pub fn follow_system(window: &mut Window) {
        if WANTED.get() && allowed() != is_on() {
            lay(window);
        }
    }

    fn allowed() -> bool {
        let exists = AnyClass::get(c"NSGlassEffectView").is_some();
        exists && !NSWorkspace::sharedWorkspace().accessibilityDisplayShouldReduceTransparency()
    }

    fn lay(window: &mut Window) {
        let on = allowed();
        ON.set(on);
        window.set_background_appearance(if on {
            WindowBackgroundAppearance::Blurred
        } else {
            WindowBackgroundAppearance::Opaque
        });
    }

    pub fn is_on() -> bool {
        ON.get()
    }

    /// Fills its parent, which holds what lies on the glass.
    pub fn pane(id: &'static str, radius: Pixels, tint: Tint) -> impl IntoElement {
        canvas(
            |_, _, _| (),
            move |bounds, (), window, _| {
                if is_on() {
                    place(id, bounds, radius, tint, window);
                }
            },
        )
        .absolute()
        .inset_0()
    }

    /// Drawn last: panes that were not laid out this time go.
    pub fn hide_unused() -> impl IntoElement {
        canvas(
            |_, _, _| (),
            |_, (), _, _| {
                PANES.with_borrow_mut(|panes| {
                    for pane in panes.values_mut() {
                        let used = std::mem::take(&mut pane.used) && is_on();
                        if pane.view.isHidden() == used {
                            pane.view.setHidden(!used);
                        }
                    }
                });
            },
        )
    }

    fn place(
        id: &'static str,
        bounds: Bounds<Pixels>,
        radius: Pixels,
        tint: Tint,
        window: &Window,
    ) {
        let (Some(main), Some(drawn)) = (MainThreadMarker::new(), drawn_view(window)) else {
            return;
        };
        // SAFETY: the view is in the window that is being drawn.
        let Some(content) = (unsafe { drawn.superview() }) else {
            return;
        };
        let (width, height) = (f64::from(bounds.size.width), f64::from(bounds.size.height));
        let (x, y) = (f64::from(bounds.origin.x), f64::from(bounds.origin.y));
        let y = if content.isFlipped() {
            y
        } else {
            content.bounds().size.height - y - height
        };
        let frame = NSRect::new(NSPoint::new(x, y), NSSize::new(width, height));
        PANES.with_borrow_mut(|panes| {
            let pane = panes.entry(id).or_insert_with(|| {
                let view = NSGlassEffectView::initWithFrame(NSGlassEffectView::alloc(main), frame);
                content.addSubview_positioned_relativeTo(
                    view.as_super(),
                    NSWindowOrderingMode::Below,
                    Some(&drawn),
                );
                Pane {
                    view,
                    tint: Tint::None,
                    used: false,
                }
            });
            pane.used = true;
            if pane.view.frame() != frame {
                pane.view.setFrame(frame);
            }
            let radius = f64::from(radius).min(height / 2.);
            if pane.view.cornerRadius() != radius {
                pane.view.setCornerRadius(radius);
            }
            if pane.tint != tint {
                pane.tint = tint;
                let color = (tint == Tint::Accent).then(NSColor::controlAccentColor);
                pane.view.setTintColor(color.as_deref());
            }
        });
    }

    fn drawn_view(window: &Window) -> Option<Retained<NSView>> {
        match HasWindowHandle::window_handle(window).ok()?.as_raw() {
            // SAFETY: the handle holds the live view the window draws on.
            RawWindowHandle::AppKit(handle) => unsafe {
                Retained::retain(handle.ns_view.cast::<NSView>().as_ptr())
            },
            _ => None,
        }
    }
}

#[cfg(not(target_os = "macos"))]
mod plain {
    use gpui_kit::{Empty, IntoElement, Pixels, Window};

    use super::Tint;

    pub fn turn_on(_: &mut Window) {}

    pub fn follow_system(_: &mut Window) {}

    pub fn is_on() -> bool {
        false
    }

    pub fn pane(_: &'static str, _: Pixels, _: Tint) -> impl IntoElement {
        Empty
    }

    pub fn hide_unused() -> impl IntoElement {
        Empty
    }
}
