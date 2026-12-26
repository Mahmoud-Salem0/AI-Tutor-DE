/**
 * DeutschMeister AI V4.2.0 — Browser-Side Adaptive Acoustic VAD & Silero-Ready Speech Gate
 */

export class AdaptiveVadGate {
  constructor(options = {}) {
    this.noiseFloorRms = Number.isFinite(options.initialNoiseFloor) ? options.initialNoiseFloor : 0.014;
    this.minSpeechRms = Number.isFinite(options.minSpeechRms) ? options.minSpeechRms : 0.032;
    this.snrMultiplier = Number.isFinite(options.snrMultiplier) ? options.snrMultiplier : 2.25;
    this.onsetFramesRequired = Number.isFinite(options.onsetFramesRequired) ? options.onsetFramesRequired : 2;
    this.hangoverMs = Number.isFinite(options.hangoverMs) ? options.hangoverMs : 460;
    this.maxSpectralFlatness = Number.isFinite(options.maxSpectralFlatness) ? options.maxSpectralFlatness : 0.78;
    this.sileroThreshold = Number.isFinite(options.sileroThreshold) ? options.sileroThreshold : 0.5;

    this._onsetCount = 0;
    this._speaking = false;
    this._lastSpeechAt = 0;
    this._framesEvaluated = 0;
    this._framesRejectedNoise = 0;
    this._framesAcceptedSpeech = 0;
    this._sileroPredictor = null;
  }

  attachSileroOnnx(predictorFn) {
    this._sileroPredictor = typeof predictorFn === 'function' ? predictorFn : null;
  }

  static computeTimeMetrics(samples) {
    if (!samples || samples.length === 0) return { rms: 0, zcr: 0 };
    const isByte = samples instanceof Uint8Array;
    let sumSq = 0;
    let crossings = 0;
    let prev = 0;

    for (let i = 0; i < samples.length; i += 1) {
      const v = isByte ? (samples[i] - 128) / 128 : Number(samples[i]) || 0;
      sumSq += v * v;
      if (i > 0 && ((v >= 0 && prev < 0) || (v < 0 && prev >= 0))) {
        crossings += 1;
      }
      prev = v;
    }

    const rms = Math.sqrt(sumSq / samples.length);
    const zcr = samples.length > 1 ? crossings / (samples.length - 1) : 0;
    return { rms, zcr };
  }

  static computeSpectralFlatness(freqBytes) {
    if (!freqBytes || freqBytes.length === 0) return 0.35;
    let logSum = 0;
    let linSum = 0;
    const eps = 1e-6;
    for (let i = 0; i < freqBytes.length; i += 1) {
      const mag = Math.max(eps, (Number(freqBytes[i]) || 0) / 255);
      logSum += Math.log(mag);
      linSum += mag;
    }
    const geoMean = Math.exp(logSum / freqBytes.length);
    const ariMean = linSum / freqBytes.length;
    if (ariMean <= eps) return 1.0;
    return Math.min(1, Math.max(0, geoMean / ariMean));
  }

  evaluateFrame(timeSamples, freqBytes = null, nowMs = Date.now()) {
    this._framesEvaluated += 1;
    const { rms, zcr } = AdaptiveVadGate.computeTimeMetrics(timeSamples);
    const flatness = freqBytes ? AdaptiveVadGate.computeSpectralFlatness(freqBytes) : 0.35;
    const threshold = Math.max(this.minSpeechRms, this.noiseFloorRms * this.snrMultiplier);

    let rawSpeech = false;
    let probability = 0;
    let source = 'acoustic-gate';

    if (this._sileroPredictor) {
      try {
        const prob = Number(this._sileroPredictor(timeSamples));
        if (Number.isFinite(prob)) {
          probability = Math.min(1, Math.max(0, prob));
          rawSpeech = probability >= this.sileroThreshold;
          source = 'silero-onnx';
        }
      } catch {
        // Fall back seamlessly to acoustic gate
      }
    }

    if (source === 'acoustic-gate') {
      const energyPass = rms >= threshold;
      const zcrPlausible = zcr <= 0.48;
      const tonalPass = flatness <= this.maxSpectralFlatness;
      rawSpeech = energyPass && zcrPlausible && tonalPass;
      const snrRatio = threshold > 0 ? rms / threshold : 0;
      probability = rawSpeech
        ? Math.min(0.99, 0.55 + Math.min(0.44, (snrRatio - 1) * 0.28))
        : Math.max(0.01, Math.min(0.45, snrRatio * 0.35));
    }

    if (rawSpeech) {
      this._onsetCount += 1;
      if (this._onsetCount >= this.onsetFramesRequired) {
        this._speaking = true;
        this._lastSpeechAt = nowMs;
      }
    } else {
      this._onsetCount = 0;
      if (this._speaking && nowMs - this._lastSpeechAt > this.hangoverMs) {
        this._speaking = false;
      }
      if (!this._speaking && rms < threshold * 1.15) {
        this.noiseFloorRms = this.noiseFloorRms * 0.96 + rms * 0.04;
      }
    }

    if (this._speaking) {
      this._framesAcceptedSpeech += 1;
    } else {
      this._framesRejectedNoise += 1;
    }

    return {
      isSpeech: this._speaking,
      rawSpeech,
      rms,
      zcr,
      flatness,
      threshold,
      noiseFloorRms: this.noiseFloorRms,
      probability,
      source
    };
  }

  getStats() {
    const total = Math.max(1, this._framesEvaluated);
    return {
      framesEvaluated: this._framesEvaluated,
      framesAcceptedSpeech: this._framesAcceptedSpeech,
      framesRejectedNoise: this._framesRejectedNoise,
      noiseRejectionPct: Math.round((this._framesRejectedNoise / total) * 100),
      noiseFloorRms: Number(this.noiseFloorRms.toFixed(4)),
      sileroAttached: Boolean(this._sileroPredictor),
      isSpeaking: this._speaking
    };
  }

  reset() {
    this._onsetCount = 0;
    this._speaking = false;
    this._lastSpeechAt = 0;
  }
}
