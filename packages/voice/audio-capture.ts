export interface AudioCaptureOptions {
  targetSampleRate?: number;
  workletUrl?: string;
  onPcmChunk?: (pcm16Buffer: ArrayBuffer) => void;
  onLevel?: (level: number, bars: number[]) => void;
}

function downsampleToPcm16(
  input: Float32Array,
  inputSampleRate: number,
  targetSampleRate: number,
): Int16Array {
  if (inputSampleRate === targetSampleRate) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }

  const ratio = inputSampleRate / targetSampleRate;
  const outputLength = Math.floor(input.length / ratio);
  const out = new Int16Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    const srcIndex = i * ratio;
    const lower = Math.floor(srcIndex);
    const upper = Math.min(lower + 1, input.length - 1);
    const weight = srcIndex - lower;
    const sample = input[lower] * (1 - weight) + input[upper] * weight;
    const clamped = Math.max(-1, Math.min(1, sample));
    out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }

  return out;
}

export class AudioCapture {
  private stream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: BlobPart[] = [];
  private rafId: number | null = null;
  private pcmPending: number[] = [];

  async start(options: AudioCaptureOptions = {}): Promise<void> {
    this.stopSync();

    const targetRate = options.targetSampleRate ?? 16000;
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        sampleRate: targetRate,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    this.recordedChunks = [];
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';
    this.mediaRecorder = new MediaRecorder(this.stream, { mimeType });
    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        this.recordedChunks.push(event.data);
      }
    };
    this.mediaRecorder.start(250);

    this.audioContext = new AudioContext();
    const source = this.audioContext.createMediaStreamSource(this.stream);
    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 64;

    const chunkSamples = Math.round(targetRate * 0.1); // ~100ms (1600 samples = 3200 bytes)
    const handleSamples = (input: Float32Array) => {
      if (!options.onPcmChunk || !this.audioContext) return;
      const pcm = downsampleToPcm16(input, this.audioContext.sampleRate, targetRate);

      for (let i = 0; i < pcm.length; i++) {
        this.pcmPending.push(pcm[i]);
      }

      while (this.pcmPending.length >= chunkSamples) {
        const slice = this.pcmPending.splice(0, chunkSamples);
        const buf = new Int16Array(slice);
        options.onPcmChunk(buf.buffer);
      }
    };

    const silentGain = this.audioContext.createGain();
    silentGain.gain.value = 0;
    source.connect(this.analyser);

    const workletUrl =
      options.workletUrl ??
      (typeof chrome !== 'undefined' && chrome.runtime?.getURL
        ? chrome.runtime.getURL('pcm-worklet.js')
        : undefined);

    let attachedWorklet = false;
    if (workletUrl && this.audioContext.audioWorklet) {
      try {
        await this.audioContext.audioWorklet.addModule(workletUrl);
        this.workletNode = new AudioWorkletNode(this.audioContext, 'clickme-pcm-processor');
        this.workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
          handleSamples(event.data);
        };
        source.connect(this.workletNode);
        this.workletNode.connect(silentGain);
        attachedWorklet = true;
      } catch {
        attachedWorklet = false;
      }
    }

    if (!attachedWorklet) {
      this.processor = this.audioContext.createScriptProcessor(2048, 1, 1);
      this.processor.onaudioprocess = (event) => {
        handleSamples(event.inputBuffer.getChannelData(0));
      };
      source.connect(this.processor);
      this.processor.connect(silentGain);
    }

    silentGain.connect(this.audioContext.destination);

    if (options.onLevel && this.analyser) {
      const bins = new Uint8Array(this.analyser.frequencyBinCount);
      const tick = () => {
        if (!this.analyser) return;
        this.analyser.getByteFrequencyData(bins);
        const bars: number[] = [];
        const barCount = 16;
        const step = Math.max(1, Math.floor(bins.length / barCount));
        let sum = 0;
        for (let i = 0; i < barCount; i++) {
          const val = (bins[i * step] ?? 0) / 255;
          bars.push(val);
          sum += val;
        }
        options.onLevel?.(sum / barCount, bars);
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }
  }

  async stop(): Promise<Blob | null> {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    const recorder = this.mediaRecorder;
    let blob: Blob | null = null;

    if (recorder && recorder.state !== 'inactive') {
      blob = await new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(this.recordedChunks, { type: recorder.mimeType || 'audio/webm' }));
        };
        recorder.stop();
      });
    }

    this.stopSync();
    return blob;
  }

  private stopSync(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.workletNode?.disconnect();
    this.workletNode = null;
    this.processor?.disconnect();
    this.processor = null;
    this.analyser?.disconnect();
    this.analyser = null;
    if (this.audioContext && this.audioContext.state !== 'closed') {
      void this.audioContext.close().catch(() => {});
    }
    this.audioContext = null;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.mediaRecorder = null;
    this.pcmPending = [];
  }
}
