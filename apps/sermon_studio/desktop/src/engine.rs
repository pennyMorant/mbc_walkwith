//! The Python package that does the work, one process for each request. It
//! answers in lines of JSON (`sermon_studio/desktop_bridge.py`).

use std::io::{BufRead, BufReader, Read, Write};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::thread;

use anyhow::{Context as _, Result, anyhow, bail};
use async_channel::{Receiver, Sender};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Deserialize, PartialEq)]
#[serde(tag = "event", rename_all = "snake_case")]
pub enum EngineEvent {
    Described {
        model: String,
        language: Option<String>,
        ffmpeg: String,
        /// The address of the church's backend; empty when none is set.
        #[serde(default)]
        church: String,
        /// Where OBS usually records.
        #[serde(default)]
        obs_dir: String,
    },
    /// The recording OBS writes to.
    Followed {
        path: PathBuf,
    },
    /// The next words of a recording, and how far it was heard.
    Heard {
        seconds: f64,
        text: String,
    },
    StreamEnded {
        path: PathBuf,
    },
    /// The speech model is on this computer.
    ModelReady,
    /// What the cover tells about the sermon; empty where it does not.
    Details {
        title: String,
        speaker: String,
        date: String,
    },
    /// The token to keep in place of the one before.
    SignedIn {
        refresh_token: String,
        name: String,
    },
    SignInNeeded {
        detail: String,
    },
    Sent {
        published: bool,
    },
    Probed {
        duration_seconds: f64,
        audio_codec: String,
        channels: Option<u32>,
    },
    Log {
        text: String,
    },
    Progress {
        value: f32,
    },
    Stage {
        name: String,
    },
    Done {
        output_dir: PathBuf,
        transcript: String,
    },
    Downloaded {
        path: PathBuf,
    },
    Saved,
    Cancelled,
    Failed {
        detail: String,
    },
}

/// What goes to the church's backend. It passes through the input of the
/// process: arguments can be read by every program.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SendRequest {
    pub refresh_token: String,
    pub title: String,
    pub speaker: String,
    pub date: String,
    pub text: String,
    pub publish: bool,
}

pub struct ProcessRequest {
    pub source: PathBuf,
    pub output_parent: Option<String>,
    pub start_seconds: u32,
    pub end_seconds: Option<u32>,
    pub model: String,
    pub language: Option<String>,
}

/// A running process. It stops by itself when this is dropped, also when the
/// window is gone: its input closes.
pub struct Processing {
    _input: ChildStdin,
}

#[derive(Clone)]
pub struct Engine {
    program: PathBuf,
    config: PathBuf,
}

impl Engine {
    pub fn new(program: PathBuf, config: PathBuf) -> Self {
        Self { program, config }
    }

    pub fn config(&self) -> &PathBuf {
        &self.config
    }

    pub fn describe(&self) -> Result<EngineEvent> {
        self.ask(self.request("describe"), "")
    }

    pub fn probe(&self, source: &PathBuf) -> Result<EngineEvent> {
        let mut command = self.request("probe");
        command.arg("--source-file").arg(source);
        self.ask(command, "")
    }

    pub fn save_transcript(
        &self,
        source: &PathBuf,
        output_dir: &PathBuf,
        text: &str,
    ) -> Result<()> {
        let mut command = self.request("save-transcript");
        command.arg("--source-file").arg(source);
        command.arg("--output-dir").arg(output_dir);
        self.ask(command, text).map(|_| ())
    }

    /// The lines of the doctor command, which exits with 1 when one failed.
    pub fn doctor(&self) -> Result<String> {
        let output = command(&self.program)
            .arg("doctor")
            .arg("--config")
            .arg(&self.config)
            .stdin(Stdio::null())
            .output()
            .with_context(|| self.not_started())?;
        Ok(String::from_utf8_lossy(&output.stdout).trim().to_owned())
    }

    /// The last event is always `Done`, `Cancelled` or `Failed`.
    pub fn process(&self, request: &ProcessRequest) -> Result<(Processing, Receiver<EngineEvent>)> {
        let mut command = self.request("process");
        command.arg("--source-file").arg(&request.source);
        command.arg("--model").arg(&request.model);
        command
            .arg("--start")
            .arg(request.start_seconds.to_string());
        for (option, value) in [
            ("--output-parent", request.output_parent.clone()),
            ("--end", request.end_seconds.map(|end| end.to_string())),
            ("--language", request.language.clone()),
        ] {
            if let Some(value) = value {
                command.arg(option).arg(value);
            }
        }
        self.run(command)
    }

    /// The last event is always `Downloaded`, `Cancelled` or `Failed`.
    pub fn download(&self, link: &str) -> Result<(Processing, Receiver<EngineEvent>)> {
        let mut command = self.request("download");
        command.arg("--link").arg(link);
        self.run(command)
    }

    /// Downloads the speech model unless it is here. The last event is always
    /// `ModelReady`, `Cancelled` or `Failed`; without a download the only one.
    pub fn fetch_model(&self, model: &str) -> Result<(Processing, Receiver<EngineEvent>)> {
        let mut command = self.request("fetch-model");
        command.args(["--model", model]);
        self.run(command)
    }

    /// Transcribes along with OBS. The last event is always `StreamEnded`,
    /// `Cancelled` or `Failed`.
    pub fn follow_obs(
        &self,
        folder: &str,
        model: &str,
        language: Option<&str>,
    ) -> Result<(Processing, Receiver<EngineEvent>)> {
        let mut command = self.request("follow-obs");
        command.args(["--folder", folder, "--model", model]);
        if let Some(language) = language {
            command.args(["--language", language]);
        }
        self.run(command)
    }

    pub fn details(&self, source: &PathBuf, output_dir: &PathBuf) -> Result<EngineEvent> {
        let mut command = self.request("details");
        command.arg("--source-file").arg(source);
        command.arg("--output-dir").arg(output_dir);
        self.ask(command, "")
    }

    pub fn sign_in(&self, email: &str, password: &str) -> Result<EngineEvent> {
        let asked = serde_json::json!({ "email": email, "password": password });
        self.ask(self.request("sign-in"), &format!("{asked}\n"))
    }

    /// The last event is `Sent`, `SignInNeeded`, `Cancelled` or `Failed`.
    pub fn send(
        &self,
        output_dir: &PathBuf,
        request: &SendRequest,
    ) -> Result<(Processing, Receiver<EngineEvent>)> {
        let mut command = self.request("send");
        command.arg("--output-dir").arg(output_dir);
        self.run_with(command, &(serde_json::to_string(request)? + "\n"))
    }

    fn run(&self, command: Command) -> Result<(Processing, Receiver<EngineEvent>)> {
        self.run_with(command, "")
    }

    /// Writes the first input; it stays open until the process is to stop.
    fn run_with(
        &self,
        mut command: Command,
        first: &str,
    ) -> Result<(Processing, Receiver<EngineEvent>)> {
        let mut child = command.spawn().with_context(|| self.not_started())?;
        let mut input = child.stdin.take().context("The process has no input.")?;
        // One that ended already tells why.
        let _ = input.write_all(first.as_bytes());
        let (events, received) = async_channel::unbounded();
        thread::spawn(move || read_events(child, &events));
        Ok((Processing { _input: input }, received))
    }

    fn request(&self, name: &str) -> Command {
        let mut command = command(&self.program);
        command.args(["bridge", name, "--config"]).arg(&self.config);
        command
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        command
    }

    fn ask(&self, mut command: Command, input: &str) -> Result<EngineEvent> {
        let mut child = command.spawn().with_context(|| self.not_started())?;
        // A process that fails first does not read its input; its answer or
        // error output says why.
        let _ = child
            .stdin
            .take()
            .map(|mut stdin| stdin.write_all(input.as_bytes()));
        let output = child.wait_with_output()?;
        let answer = String::from_utf8_lossy(&output.stdout);
        match answer.lines().last().map(serde_json::from_str) {
            Some(Ok(EngineEvent::Failed { detail })) => bail!(detail),
            Some(Ok(event)) => Ok(event),
            _ => Err(anyhow!(last_line(&String::from_utf8_lossy(&output.stderr)))),
        }
    }

    fn not_started(&self) -> String {
        format!("{} could not be started", self.program.display())
    }
}

fn read_events(mut child: Child, events: &Sender<EngineEvent>) {
    // Read beside the answers: a full pipe would stop the process.
    let errors = child.stderr.take().map(|mut stderr| {
        thread::spawn(move || {
            let mut bytes = Vec::new();
            let _ = stderr.read_to_end(&mut bytes);
            String::from_utf8_lossy(&bytes).into_owned()
        })
    });
    let mut ended = false;
    if let Some(stdout) = child.stdout.take() {
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            if let Ok(event) = serde_json::from_str::<EngineEvent>(&line) {
                ended |= matches!(
                    event,
                    EngineEvent::Done { .. }
                        | EngineEvent::Downloaded { .. }
                        | EngineEvent::StreamEnded { .. }
                        | EngineEvent::ModelReady
                        | EngineEvent::Sent { .. }
                        | EngineEvent::SignInNeeded { .. }
                        | EngineEvent::Cancelled
                        | EngineEvent::Failed { .. }
                );
                let _ = events.send_blocking(event);
            }
        }
    }
    let _ = child.wait();
    if !ended {
        let errors = errors
            .and_then(|thread| thread.join().ok())
            .unwrap_or_default();
        let _ = events.send_blocking(EngineEvent::Failed {
            detail: last_line(&errors),
        });
    }
}

fn last_line(text: &str) -> String {
    text.lines()
        .rev()
        .find(|line| !line.trim().is_empty())
        .unwrap_or("The process stopped without an answer.")
        .trim()
        .to_owned()
}

/// A program without a window of its own: Windows would open a console.
pub fn command(program: impl AsRef<std::ffi::OsStr>) -> Command {
    #[allow(unused_mut)]
    let mut command = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt as _;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_lines_the_python_package_writes() {
        let read = |line: &str| serde_json::from_str::<EngineEvent>(line).unwrap();
        assert_eq!(
            read(r#"{"event": "progress", "value": 45}"#),
            EngineEvent::Progress { value: 45. }
        );
        assert_eq!(read(r#"{"event": "saved"}"#), EngineEvent::Saved);
        assert_eq!(
            read(
                r#"{"event": "probed", "duration_seconds": 23.2, "audio_codec": "aac", "channels": null}"#
            ),
            EngineEvent::Probed {
                duration_seconds: 23.2,
                audio_codec: "aac".into(),
                channels: None
            }
        );
    }

    #[test]
    fn an_error_is_named_by_its_last_line() {
        assert_eq!(
            last_line("Traceback\nValueError: no config\n\n"),
            "ValueError: no config"
        );
    }
}
