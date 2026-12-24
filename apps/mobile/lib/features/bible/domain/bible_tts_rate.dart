/// Speech rates for Bible text-to-speech. The reader shows them relative to
/// [bibleTtsDefaultRate] (1.0x).
const bibleTtsDefaultRate = 0.48;
const bibleTtsMinRate = 0.32;
const bibleTtsMaxRate = 0.72;

/// The speeds the reader offers, as multiples of [bibleTtsDefaultRate]:
/// 0.75x to 1.5x, the fastest being [bibleTtsMaxRate].
const bibleTtsSpeedChoices = [0.75, 1.0, 1.25, 1.5];

/// The speech rate of [speed], a multiple of [bibleTtsDefaultRate].
double bibleTtsRateForSpeed(double speed) => (speed * bibleTtsDefaultRate)
    .clamp(bibleTtsMinRate, bibleTtsMaxRate)
    .toDouble();

/// The multiple of [bibleTtsDefaultRate] that [rate] reads at.
double bibleTtsSpeedForRate(double rate) => rate / bibleTtsDefaultRate;
