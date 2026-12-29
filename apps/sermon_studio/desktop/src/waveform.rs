//! The shape of a recording's sound: how loud it is, all along.

use std::path::Path;

use crate::playback::samples;

/// Enough to hear how loud speech is, and quick to read.
const RATE: u32 = 1000;
/// Of these, each a tenth of a second, a bar shows the average.
const STEP: usize = RATE as usize / 10;
/// This part of the steps is not louder than a full bar; a cough is.
const FULL: f32 = 0.98;

#[derive(Clone, Debug, PartialEq)]
pub struct Waveform {
    /// How loud each step is, 0 to 1.
    steps: Vec<f32>,
}

impl Waveform {
    pub fn read(ffmpeg: &str, source: &Path) -> Option<Self> {
        Self::of(&samples(ffmpeg, source, RATE)?)
    }

    fn of(samples: &[f32]) -> Option<Self> {
        let mut steps: Vec<f32> = samples
            .chunks(STEP)
            .map(|step| (step.iter().map(|x| x * x).sum::<f32>() / step.len() as f32).sqrt())
            .collect();
        let mut sorted = steps.clone();
        sorted.sort_by(f32::total_cmp);
        let full = sorted[((sorted.len() - 1) as f32 * FULL) as usize];
        if full <= f32::EPSILON {
            return None;
        }
        // The root lifts quiet speech, as the ear does.
        steps
            .iter_mut()
            .for_each(|step| *step = (*step / full).min(1.).sqrt());
        Some(Self { steps })
    }

    /// `count` bars, 0 to 1, for the part between two times.
    pub fn bars(&self, from: f64, to: f64, count: usize) -> Vec<f32> {
        let step = |seconds: f64| (seconds * 10.).clamp(0., self.steps.len() as f64);
        let (from, to) = (step(from), step(to));
        let width = (to - from).max(1.) / count.max(1) as f64;
        (0..count)
            .map(|bar| {
                let first = (from + bar as f64 * width) as usize;
                let first = first.min(self.steps.len() - 1);
                let last = (from + (bar + 1) as f64 * width).ceil() as usize;
                let steps = &self.steps[first..last.clamp(first + 1, self.steps.len())];
                steps.iter().sum::<f32>() / steps.len() as f32
            })
            .collect()
    }

    pub fn seconds(&self) -> f64 {
        self.steps.len() as f64 / 10.
    }
}

/// Averages of a long recording are all alike; this spreads them out, from a
/// quarter of the height for the quiet ones to all of it. Silence stays flat.
pub fn spread(bars: &mut [f32]) {
    let mut sorted: Vec<f32> = bars.iter().copied().filter(|bar| *bar > 0.05).collect();
    if sorted.is_empty() {
        return;
    }
    sorted.sort_by(f32::total_cmp);
    let at = |part: f32| sorted[((sorted.len() - 1) as f32 * part) as usize];
    let (quiet, loud) = (at(0.05), at(0.97));
    for bar in bars.iter_mut().filter(|bar| **bar > 0.05) {
        let place = if loud - quiet < 0.01 {
            0.5
        } else {
            ((*bar - quiet) / (loud - quiet)).clamp(0., 1.)
        };
        *bar = 0.25 + 0.75 * place;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Two seconds of silence, then two of sound.
    fn half_silent() -> Waveform {
        let sound = |at: usize| {
            if at < 2000 {
                0.
            } else {
                0.5 * (at as f32).sin()
            }
        };
        Waveform::of(&(0..4000).map(sound).collect::<Vec<_>>()).unwrap()
    }

    #[test]
    fn is_flat_in_silence_and_high_in_speech() {
        let bars = half_silent().bars(0., 4., 4);
        assert_eq!(bars[..2], [0., 0.]);
        assert!(bars[2..].iter().all(|bar| *bar > 0.9), "{bars:?}");
    }

    #[test]
    fn shows_the_chosen_part_with_as_many_bars_as_fit() {
        let wave = half_silent();
        assert_eq!(wave.seconds(), 4.);
        for count in [0, 1, 7, 500] {
            assert_eq!(wave.bars(0., 4., count).len(), count);
        }
        assert!(wave.bars(2., 4., 10).iter().all(|bar| *bar > 0.9));
        // A time past the end, as a field can hold.
        assert_eq!(wave.bars(90., 99., 3).len(), 3);
    }

    #[test]
    fn spreads_what_is_alike_and_keeps_its_order() {
        let mut bars = [0., 0.6, 0.62, 0.64, 0.7];
        spread(&mut bars);
        assert_eq!((bars[0], bars[1]), (0., 0.25));
        assert!(bars.is_sorted() && bars[4] > 0.9, "{bars:?}");
        let mut same = [0.5; 3];
        spread(&mut same);
        assert_eq!(same, [0.625; 3]);
    }

    #[test]
    fn silence_has_no_shape() {
        assert_eq!(Waveform::of(&[0.; 4000]), None);
    }
}
