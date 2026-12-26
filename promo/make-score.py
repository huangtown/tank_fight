import math
import struct
import sys
import wave

import numpy as np


SAMPLE_RATE = 48_000
DURATION = 40.5
BPM = 120
ROOTS = [
    (36.71, [146.83, 174.61, 220.00, 293.66]),  # D minor
    (29.14, [116.54, 146.83, 174.61, 233.08]),  # B-flat
    (43.65, [174.61, 220.00, 261.63, 349.23]),  # F major
    (32.70, [130.81, 164.81, 196.00, 261.63]),  # C major
]


def add_tone(left, right, time, frequency, duration, volume, pan, harmonics=1):
    start = max(0, int(time * SAMPLE_RATE))
    end = min(len(left), int((time + duration) * SAMPLE_RATE))
    if start >= end:
        return
    local = np.arange(end - start, dtype=np.float64) / SAMPLE_RATE
    attack = np.minimum(1, local / 0.018)
    release = np.minimum(1, np.maximum(0, (duration - local) / 0.08))
    envelope = attack * release * np.exp(-local * 0.35)
    signal = np.zeros_like(local)
    for harmonic in range(1, harmonics + 1):
        signal += np.sin(2 * math.pi * frequency * harmonic * local) / harmonic
    signal /= sum(1 / harmonic for harmonic in range(1, harmonics + 1))
    signal *= envelope * volume
    left[start:end] += signal * math.sqrt((1 - pan) * 0.5)
    right[start:end] += signal * math.sqrt((1 + pan) * 0.5)


def add_kick(left, right, time, volume):
    start = int(time * SAMPLE_RATE)
    length = min(int(0.19 * SAMPLE_RATE), len(left) - start)
    if length <= 0:
        return
    local = np.arange(length, dtype=np.float64) / SAMPLE_RATE
    phase = 2 * math.pi * (46 * local + 68 * (1 - np.exp(-local * 35)) / 35)
    transient = np.sin(phase) * np.exp(-local * 23) * volume
    click = np.sin(2 * math.pi * 1_700 * local) * np.exp(-local * 95) * volume * .12
    hit = transient + click
    left[start:start + length] += hit * .76
    right[start:start + length] += hit * .76


def add_pad(left, right, time, frequency, duration, volume, pan, note_index):
    start = int(time * SAMPLE_RATE)
    length = min(int(duration * SAMPLE_RATE), len(left) - start)
    local = np.arange(length, dtype=np.float64) / SAMPLE_RATE
    swell = .78 + .22 * np.sin(math.pi * local / duration) ** 2
    envelope = np.minimum(1, local / 1.5) * np.minimum(1, (duration - local) / .55) * swell
    vibrato = 1 + .0025 * np.sin(2 * math.pi * .22 * local + note_index)
    signal = np.sin(2 * math.pi * frequency * vibrato * local)
    signal += .3 * np.sin(2 * math.pi * frequency * 2.003 * local + .2)
    signal *= volume * envelope
    left[start:start + length] += signal * math.sqrt((1 - pan) * .5)
    right[start:start + length] += signal * math.sqrt((1 + pan) * .5)


def add_noise_hit(left, right, time, volume, seed):
    start = int(time * SAMPLE_RATE)
    length = min(int(.12 * SAMPLE_RATE), len(left) - start)
    if length <= 0:
        return
    local = np.arange(length, dtype=np.float64) / SAMPLE_RATE
    rng = np.random.default_rng(seed)
    noise = rng.standard_normal(length) * np.exp(-local * 34) * volume
    left[start:start + length] += noise * .68
    right[start:start + length] += noise * .68


def add_impact(left, right, time, volume, seed):
    start = int(time * SAMPLE_RATE)
    length = min(int(.92 * SAMPLE_RATE), len(left) - start)
    if length <= 0:
        return
    local = np.arange(length, dtype=np.float64) / SAMPLE_RATE
    phase = 2 * math.pi * (38 * local + 62 * (1 - np.exp(-local * 6)) / 6)
    low = np.sin(phase) * np.exp(-local * 3.1) * volume
    low += .22 * np.sin(2 * math.pi * 74 * local) * np.exp(-local * 5.2) * volume
    rng = np.random.default_rng(seed)
    metal = rng.standard_normal(length) * np.exp(-local * 20) * volume * .17
    metal += np.sin(2 * math.pi * 1_120 * local) * np.exp(-local * 11) * volume * .08
    hit = low + metal
    left[start:start + length] += hit * .82
    right[start:start + length] += hit * .82


def main(output_path):
    sample_count = SAMPLE_RATE * DURATION
    left = np.zeros(sample_count, dtype=np.float64)
    right = np.zeros(sample_count, dtype=np.float64)
    beat = 60 / BPM

    for chord_index, (start, chord_data) in enumerate(zip([0, 10, 20, 30], ROOTS)):
        _, chord = chord_data
        duration = min(10, DURATION - start)
        for note_index, frequency in enumerate(chord):
            pan = [-.58, -.18, .2, .56][note_index]
            add_pad(left, right, start, frequency, duration, .09, pan, note_index)

    for beat_index, time in enumerate(np.arange(0, DURATION, beat)):
        bar_position = beat_index % 4
        chord_index = min(3, int(time / 10))
        bass, chord = ROOTS[chord_index]
        fade = min(1, time / 1.2, (DURATION - time) / 1.4)

        add_tone(left, right, time, bass, .42, .16 * fade, -.12, 3)
        add_tone(left, right, time, chord[1], .16, .052 * fade, -.22, 4)
        if bar_position in (0, 2):
            add_kick(left, right, time, .29 * fade)
        if bar_position in (1, 3):
            add_noise_hit(left, right, time, .105 * fade, 481 + beat_index)

        if beat_index % 2:
            add_noise_hit(left, right, time, .04 * fade, 877 + beat_index)

    for index, (time, volume) in enumerate(zip(range(0, 34, 5), [.72, .43, .52, .46, .58, .48, .82])):
        add_impact(left, right, time, volume, 1_901 + index * 31)

    for eighth_index, time in enumerate(np.arange(0, DURATION, beat / 2)):
        chord_index = min(3, int(time / 10))
        chord = ROOTS[chord_index][1]
        note = chord[(eighth_index // 2) % 4] * (2 if eighth_index % 8 > 3 else 1)
        if eighth_index % 4 in (0, 2):
            add_tone(left, right, time, note, .12, .028, .3, 2)

    stereo = np.stack((left, right), axis=1)
    peak = float(np.max(np.abs(stereo)))
    if peak > .91:
        stereo *= .91 / peak
    pcm = np.int16(np.clip(stereo, -1, 1) * 32767)
    with wave.open(output_path, 'wb') as wav_file:
        wav_file.setnchannels(2)
        wav_file.setsampwidth(2)
        wav_file.setframerate(SAMPLE_RATE)
        wav_file.writeframes(pcm.tobytes())

    print(f'Wrote original {DURATION}-second stereo score to {output_path}')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Usage: python make-score.py <output.wav>')
    main(sys.argv[1])
