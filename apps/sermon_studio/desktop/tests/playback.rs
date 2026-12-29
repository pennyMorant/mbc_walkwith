//! Needs FFmpeg, and is silent: `cargo test -- --ignored`.

use std::path::Path;
use std::process::Command;
use std::time::{Duration, Instant};
use std::{env, fs, thread};

use sermon_studio_desktop::playback::{Playback, PlaybackEvent, still_frame};

fn recording(path: &Path, picture: bool) {
    let mut command = Command::new("ffmpeg");
    command.args([
        "-y",
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "anullsrc=r=44100:cl=stereo",
    ]);
    if picture {
        command.args(["-f", "lavfi", "-i", "testsrc=size=640x360:rate=30"]);
    }
    assert!(
        command
            .args(["-t", "3"])
            .arg(path)
            .status()
            .unwrap()
            .success()
    );
}

#[test]
#[ignore = "needs FFmpeg"]
fn plays_in_real_time_to_the_end() {
    let folder = env::temp_dir().join(format!("sermon-studio-playback-{}", std::process::id()));
    fs::create_dir_all(&folder).unwrap();
    for picture in [true, false] {
        let path = folder.join(if picture { "video.mp4" } else { "sound.m4a" });
        recording(&path, picture);
        assert_eq!(still_frame("ffmpeg", &path, 1.).is_some(), picture);

        let started = Instant::now();
        let (playback, events) = Playback::start("ffmpeg", &path, 1.).unwrap();
        let mut frames = 0;
        while let Ok(event) = events.recv_blocking() {
            match event {
                PlaybackEvent::Frame(_) => frames += 1,
                PlaybackEvent::Ended => break,
            }
        }
        let (seconds, position) = (started.elapsed().as_secs_f64(), playback.position());
        println!("picture {picture}: {frames} frames, {seconds:.2} s, ends at {position:.2}");
        assert!((1.8..4.).contains(&seconds), "two seconds are left to play");
        assert!((2.8..3.3).contains(&position));
        assert!(if picture { frames > 35 } else { frames == 0 });

        // Closed in the middle, it does not wait for the rest.
        let (playback, _events) = Playback::start("ffmpeg", &path, 0.).unwrap();
        thread::sleep(Duration::from_millis(300));
        let stopped = Instant::now();
        drop(playback);
        assert!(stopped.elapsed() < Duration::from_millis(500));
    }
    fs::remove_dir_all(folder).unwrap();
}
