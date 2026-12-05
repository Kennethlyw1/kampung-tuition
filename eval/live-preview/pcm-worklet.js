const OUTPUT_RATE = 16_000;
const CHUNK_SAMPLES = 640;

class PreviewMicrophoneProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samplesPerOutput = sampleRate / OUTPUT_RATE;
    this.remaining = this.samplesPerOutput;
    this.sum = 0;
    this.chunk = new DataView(new ArrayBuffer(CHUNK_SAMPLES * 2));
    this.written = 0;
  }

  process(inputs) {
    const samples = inputs[0]?.[0];
    if (!samples) return true;

    // Average each output interval across the input samples it overlaps.
    for (const sample of samples) {
      let available = 1;
      while (available > 1e-8) {
        const used = Math.min(available, this.remaining);
        this.sum += sample * used;
        available -= used;
        this.remaining -= used;
        if (this.remaining > 1e-8) continue;

        const value = Math.max(-1, Math.min(1, this.sum / this.samplesPerOutput));
        this.chunk.setInt16(this.written * 2, Math.round(value * (value < 0 ? 32768 : 32767)), true);
        this.written++;
        this.remaining = this.samplesPerOutput;
        this.sum = 0;
        if (this.written === CHUNK_SAMPLES) {
          this.port.postMessage(this.chunk.buffer, [this.chunk.buffer]);
          this.chunk = new DataView(new ArrayBuffer(CHUNK_SAMPLES * 2));
          this.written = 0;
        }
      }
    }

    // The graph stays connected so Chrome processes the worklet. Its output is silence.
    return true;
  }
}

registerProcessor('preview-microphone', PreviewMicrophoneProcessor);
