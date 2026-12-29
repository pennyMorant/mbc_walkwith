//! The Mac application: a folder with this program, Python and FFmpeg in
//! it (`tools/build_mac.sh`).

use std::path::{Path, PathBuf};
use std::{env, fs};

use anyhow::{Context as _, Result};

pub struct Bundle {
    resources: PathBuf,
}

impl Bundle {
    /// None when it was not started from an application.
    pub fn around_this_program() -> Option<Self> {
        let program = env::current_exe().ok()?.canonicalize().ok()?;
        Self::around(&program)
    }

    fn around(program: &Path) -> Option<Self> {
        let resources = program.parent()?.parent()?.join("Resources");
        let bundle = Self { resources };
        bundle.engine().is_file().then_some(bundle)
    }

    pub fn engine(&self) -> PathBuf {
        self.resources.join("bin/sermon-studio")
    }

    /// Finds the FFmpeg inside, here and in every process started from here.
    pub fn use_its_programs(&self) {
        let others = env::var_os("PATH").unwrap_or_default();
        let folders = [self.resources.join("bin")].into_iter();
        if let Ok(path) = env::join_paths(folders.chain(env::split_paths(&others))) {
            // SAFETY: called first in `main`, before there is another thread.
            unsafe { env::set_var("PATH", path) };
        }
    }

    /// The settings of the person at this Mac, written at the first start.
    pub fn config(&self) -> Result<PathBuf> {
        let home = env::home_dir().context("This user has no home folder.")?;
        self.config_in(&home.join("Library/Application Support/Sermon Studio"))
    }

    fn config_in(&self, folder: &Path) -> Result<PathBuf> {
        let config = folder.join("config.yaml");
        if !config.exists() {
            fs::create_dir_all(folder)?;
            fs::write(&config, fs::read(self.resources.join("config.yaml"))?)
                .with_context(|| format!("{} could not be written", config.display()))?;
        }
        Ok(config)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_the_settings_that_were_changed() {
        let folder = env::temp_dir().join(format!("sermon-studio-app-{}", std::process::id()));
        let contents = folder.join("Sermon Studio.app/Contents");
        fs::create_dir_all(contents.join("Resources/bin")).unwrap();
        let program = contents.join("MacOS/Sermon Studio");
        assert!(Bundle::around(&program).is_none());

        fs::write(contents.join("Resources/bin/sermon-studio"), "").unwrap();
        fs::write(contents.join("Resources/config.yaml"), "new").unwrap();
        let bundle = Bundle::around(&program).unwrap();
        let config = bundle.config_in(&folder.join("settings")).unwrap();
        assert_eq!(fs::read_to_string(&config).unwrap(), "new");
        fs::write(&config, "changed").unwrap();
        bundle.config_in(&folder.join("settings")).unwrap();
        assert_eq!(fs::read_to_string(&config).unwrap(), "changed");
        fs::remove_dir_all(folder).unwrap();
    }
}
