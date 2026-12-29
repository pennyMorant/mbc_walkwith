//! Plays a recording from one position: FFmpeg decodes it, the sound card
//! sets the time, and each picture waits for its moment.

use std::collections::VecDeque;
use std::io::Read;
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use crate::engine::command;

use anyhow::{Context as _, Result};
use async_channel::{Receiver, Sender};
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};

pub const FRAME_WIDTH: u32 = 960;
pub const FRAME_HEIGHT: u32 = 540;
const FRAME_BYTES: usize = (FRAME_WIDTH * FRAME_HEIGHT * 4) as usize;
const FRAMES_PER_SECOND: f64 = 24.;
/// The decoded sound that waits for the sound card.
const BUFFERED_SECONDS: usize = 1;
const SHORT_WAIT: Duration = Duration::from_millis(5);

pub enum PlaybackEvent {
    /// One picture, as blue, green, red and alpha bytes.
    Frame(Vec<u8>),
    Ended,
}

pub struct Playback {
    from: f64,
    clock: Clock,
    stopped: Arc<AtomicBool>,
    decoders: Vec<Child>,
    _speaker: Option<cpal::Stream>,
}

#[derive(Clone)]
enum Clock {
    Sound {
        played: Arc<AtomicU64>,
        rate: u32,
    },
    /// Without a sound card.
    Time(Instant),
}

impl Clock {
    fn seconds(&self) -> f64 {
        match self {
            Self::Sound { played, rate } => {
                played.load(Ordering::Relaxed) as f64 / f64::from(*rate)
            }
            Self::Time(started) => started.elapsed().as_secs_f64(),
        }
    }
}

impl Playback {
    pub fn start(
        ffmpeg: &str,
        source: &Path,
        from: f64,
    ) -> Result<(Self, Receiver<PlaybackEvent>)> {
        let (events, received) = async_channel::bounded(2);
        let stopped = Arc::new(AtomicBool::new(false));
        let mut playback = Self {
            from,
            clock: Clock::Time(Instant::now()),
            stopped: stopped.clone(),
            decoders: Vec::new(),
            _speaker: None,
        };

        let sound = Speaker::open();
        if let Some(speaker) = sound {
            let rate = speaker.rate.to_string();
            let mut decoder = decode(ffmpeg, source, from)
                .args(["-vn", "-f", "f32le", "-ac", "2", "-ar", &rate, "pipe:1"])
                .spawn()
                .context("FFmpeg could not be started")?;
            let output = decoder.stdout.take().context("FFmpeg has no output")?;
            playback.decoders.push(decoder);
            playback.clock = Clock::Sound {
                played: speaker.played,
                rate: speaker.rate,
            };
            playback._speaker = Some(speaker.stream);
            let (queue, stopped, events) = (speaker.queue, stopped.clone(), events.clone());
            let limit = speaker.rate as usize * 2 * BUFFERED_SECONDS;
            thread::spawn(move || play_sound(output, &queue, limit, &stopped, &events));
        }

        let mut decoder = decode(ffmpeg, source, from)
            .args(["-map", "0:v:0?", "-r", &FRAMES_PER_SECOND.to_string()])
            .args(picture_options())
            .spawn()
            .context("FFmpeg could not be started")?;
        let output = decoder.stdout.take().context("FFmpeg has no output")?;
        playback.decoders.push(decoder);
        let clock = playback.clock.clone();
        thread::spawn(move || show_pictures(output, &clock, &stopped, &events));
        Ok((playback, received))
    }

    /// Where the recording is now.
    pub fn position(&self) -> f64 {
        self.from + self.clock.seconds()
    }
}

impl Drop for Playback {
    fn drop(&mut self) {
        self.stopped.store(true, Ordering::Relaxed);
        for decoder in &mut self.decoders {
            let _ = decoder.kill();
            let _ = decoder.wait();
        }
    }
}

/// The picture at a position; none for a recording that is sound only.
pub fn still_frame(ffmpeg: &str, source: &Path, at: f64) -> Option<Vec<u8>> {
    let output = decode(ffmpeg, source, at)
        .args(["-map", "0:v:0?", "-frames:v", "1"])
        .args(picture_options())
        .output()
        .ok()?;
    (output.stdout.len() == FRAME_BYTES).then_some(output.stdout)
}

/// The sound as numbers from -1 to 1, `rate` of them for each second.
pub fn samples(ffmpeg: &str, source: &Path, rate: u32) -> Option<Vec<f32>> {
    let output = decode(ffmpeg, source, 0.)
        .args(["-map", "0:a:0", "-ac", "1", "-ar", &rate.to_string()])
        .args(["-f", "s16le", "pipe:1"])
        .output()
        .ok()?;
    let samples: Vec<f32> = output
        .stdout
        .as_chunks::<2>()
        .0
        .iter()
        .map(|bytes| f32::from(i16::from_le_bytes(*bytes)) / 32768.)
        .collect();
    (!samples.is_empty()).then_some(samples)
}

fn decode(ffmpeg: &str, source: &Path, from: f64) -> Command {
    let mut command = command(ffmpeg);
    command
        .args(["-v", "error", "-ss", &format!("{from:.3}"), "-i"])
        .arg(source);
    command
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    command
}

fn picture_options() -> [String; 7] {
    let (width, height) = (FRAME_WIDTH, FRAME_HEIGHT);
    [
        "-vf".into(),
        format!(
            "scale={width}:{height}:force_original_aspect_ratio=decrease,\
             pad={width}:{height}:(ow-iw)/2:(oh-ih)/2"
        ),
        "-f".into(),
        "rawvideo".into(),
        "-pix_fmt".into(),
        "bgra".into(),
        "pipe:1".into(),
    ]
}

fn play_sound(
    mut output: impl Read,
    queue: &Mutex<VecDeque<f32>>,
    limit: usize,
    stopped: &AtomicBool,
    events: &Sender<PlaybackEvent>,
) {
    let mut bytes = [0; 8192];
    // A whole number of samples each time.
    while output.read_exact(&mut bytes).is_ok() {
        let (samples, _) = bytes.as_chunks::<4>();
        let samples = samples.iter().map(|sample| f32::from_le_bytes(*sample));
        queue.lock().unwrap().extend(samples);
        while queue.lock().unwrap().len() > limit {
            if stopped.load(Ordering::Relaxed) {
                return;
            }
            thread::sleep(SHORT_WAIT);
        }
    }
    while !queue.lock().unwrap().is_empty() {
        if stopped.load(Ordering::Relaxed) {
            return;
        }
        thread::sleep(SHORT_WAIT);
    }
    let _ = events.send_blocking(PlaybackEvent::Ended);
}

fn show_pictures(
    mut output: impl Read,
    clock: &Clock,
    stopped: &AtomicBool,
    events: &Sender<PlaybackEvent>,
) {
    let mut number = 0_u32;
    loop {
        let mut frame = vec![0; FRAME_BYTES];
        if output.read_exact(&mut frame).is_err() {
            break;
        }
        let due = f64::from(number) / FRAMES_PER_SECOND;
        number += 1;
        while clock.seconds() < due {
            if stopped.load(Ordering::Relaxed) {
                return;
            }
            thread::sleep(SHORT_WAIT);
        }
        // Too late already: leave it out and catch up.
        if clock.seconds() - due < 0.1 && events.send_blocking(PlaybackEvent::Frame(frame)).is_err()
        {
            return;
        }
    }
    // With sound, the sound says when it is over.
    if matches!(clock, Clock::Time(_)) {
        let _ = events.send_blocking(PlaybackEvent::Ended);
    }
}

struct Speaker {
    stream: cpal::Stream,
    queue: Arc<Mutex<VecDeque<f32>>>,
    played: Arc<AtomicU64>,
    rate: u32,
}

impl Speaker {
    fn open() -> Option<Self> {
        let device = cpal::default_host().default_output_device()?;
        let supported = device.default_output_config().ok()?;
        let channels = usize::from(supported.channels());
        let rate = supported.sample_rate();
        let queue = Arc::new(Mutex::new(VecDeque::<f32>::new()));
        let played = Arc::new(AtomicU64::new(0));
        let (samples, count) = (queue.clone(), played.clone());
        let stream = device
            .build_output_stream(
                supported.config(),
                move |output: &mut [f32], _| {
                    let mut samples = samples.lock().unwrap();
                    for frame in output.chunks_mut(channels) {
                        frame.fill(0.);
                        // Silence before the first sound and after the last
                        // does not move the time.
                        let (Some(left), Some(right)) = (samples.pop_front(), samples.pop_front())
                        else {
                            continue;
                        };
                        match frame {
                            [only] => *only = (left + right) / 2.,
                            [first, second, ..] => (*first, *second) = (left, right),
                            [] => {}
                        }
                        count.fetch_add(1, Ordering::Relaxed);
                    }
                },
                |_| {},
                None,
            )
            .ok()?;
        stream.play().ok()?;
        Some(Self {
            stream,
            queue,
            played,
            rate,
        })
    }
}
