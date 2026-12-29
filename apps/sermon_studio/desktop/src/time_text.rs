//! Positions in a recording, as `HH:MM:SS`.

/// Seconds, `MM:SS` or `HH:MM:SS`, as the command line takes them.
pub fn parse_time(text: &str) -> Option<u32> {
    let parts = text
        .trim()
        .split(':')
        .map(|part| part.parse::<u32>().ok())
        .collect::<Option<Vec<_>>>()?;
    match parts[..] {
        [seconds] => Some(seconds),
        [minutes, seconds] if seconds < 60 => minutes.checked_mul(60)?.checked_add(seconds),
        [hours, minutes, seconds] if minutes < 60 && seconds < 60 => {
            hours.checked_mul(3600)?.checked_add(minutes * 60 + seconds)
        }
        _ => None,
    }
}

pub fn format_time(seconds: f64) -> String {
    let seconds = seconds.max(0.) as u64;
    format!(
        "{:02}:{:02}:{:02}",
        seconds / 3600,
        seconds / 60 % 60,
        seconds % 60
    )
}

/// A day as `2027-01-03`. Whether the month has so many days the backend says.
pub fn is_day(text: &str) -> bool {
    let parts: Vec<&str> = text.split('-').collect();
    let number = |part: &str, digits: usize| {
        (part.len() == digits && part.bytes().all(|byte| byte.is_ascii_digit()))
            .then(|| part.parse::<u32>().ok())
            .flatten()
    };
    matches!(parts[..], [year, month, day]
        if number(year, 4).is_some()
            && number(month, 2).is_some_and(|month| (1..=12).contains(&month))
            && number(day, 2).is_some_and(|day| (1..=31).contains(&day)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_the_command_line_reads() {
        assert_eq!(parse_time("90"), Some(90));
        assert_eq!(parse_time(" 12:30 "), Some(750));
        assert_eq!(parse_time("01:02:03"), Some(3723));
        for wrong in ["", "1:75", "a:10", "1:2:3:4", "-5"] {
            assert_eq!(parse_time(wrong), None, "{wrong}");
        }
    }

    #[test]
    fn writes_hours_minutes_and_seconds() {
        assert_eq!(format_time(3723.9), "01:02:03");
        assert_eq!(format_time(-1.), "00:00:00");
    }

    #[test]
    fn knows_a_day() {
        assert!(is_day("2026-12-27"));
        for text in [
            "",
            "2026-13-01",
            "2026-1-1",
            "12/27/26",
            "2026-12-32",
            "2026-12",
        ] {
            assert!(!is_day(text), "{text}");
        }
    }
}
