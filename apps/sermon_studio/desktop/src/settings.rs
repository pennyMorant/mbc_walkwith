//! What the window remembers: `mbc-sermon-studio/settings.json` in the
//! configuration folder.

use std::path::{Path, PathBuf};
use std::{env, fs, io};

use serde::{Deserialize, Serialize};

const KEPT_RECORDINGS: usize = 10;

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Serialize)]
#[serde(default)]
pub struct Settings {
    pub output_dir: String,
    /// Where OBS records.
    pub obs_dir: String,
    pub model: String,
    pub language: Option<String>,
    /// Detecting the language is a choice too, unlike never having chosen.
    pub language_is_set: bool,
    pub recent_sources: Vec<String>,
}

impl Settings {
    /// Unreadable settings are like none.
    pub fn load(path: &Path) -> Self {
        fs::read_to_string(path)
            .ok()
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or_default()
    }

    pub fn save(&self, path: &Path) -> io::Result<()> {
        if let Some(folder) = path.parent() {
            fs::create_dir_all(folder)?;
        }
        let temporary = path.with_extension("tmp");
        fs::write(&temporary, serde_json::to_string_pretty(self)? + "\n")?;
        fs::rename(temporary, path)
    }

    pub fn add_recent(&mut self, source: &str) {
        self.recent_sources.retain(|recent| recent != source);
        self.recent_sources.insert(0, source.to_owned());
        self.recent_sources.truncate(KEPT_RECORDINGS);
    }
}

pub fn settings_path() -> PathBuf {
    env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .or_else(|| env::home_dir().map(|home| home.join(".config")))
        .unwrap_or_default()
        .join("mbc-sermon-studio/settings.json")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn come_back_as_they_were_saved() {
        let folder = env::temp_dir().join(format!("sermon-studio-{}", std::process::id()));
        let path = folder.join("settings.json");
        let mut settings = Settings {
            model: "medium".into(),
            language_is_set: true,
            ..Default::default()
        };
        settings.add_recent("/recordings/sunday.mp4");
        settings.save(&path).unwrap();
        assert_eq!(Settings::load(&path), settings);
        fs::write(&path, "not json").unwrap();
        assert_eq!(Settings::load(&path), Settings::default());
        fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn keep_the_last_ten_recordings_once_each() {
        let mut settings = Settings::default();
        for number in 0..12 {
            settings.add_recent(&format!("{number}.mp4"));
        }
        settings.add_recent("5.mp4");
        assert_eq!(settings.recent_sources.len(), 10);
        assert_eq!(settings.recent_sources[..2], ["5.mp4", "11.mp4"]);
    }
}
