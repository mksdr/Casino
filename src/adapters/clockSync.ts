interface ClockSample {
  rttMs: number;
  offsetMs: number;
  recordedAtMs: number;
}

const MAX_SAMPLES = 6;
const SAMPLE_TTL_MS = 60_000;

/**
 * Cristian / NTP-style client-server clock offset estimator.
 * Uses the minimum-RTT sample in a short sliding window because the lowest-latency
 * round trip has the smallest queueing jitter and most symmetric path delay.
 */
export class ClockSync {
  private samples: ClockSample[] = [];
  private offsetMs = 0;
  private bestRttMs: number | null = null;

  public recordSample(t0Ms: number, t1Ms: number, serverNowMs: number): void {
    if (
      !Number.isFinite(t0Ms) ||
      !Number.isFinite(t1Ms) ||
      !Number.isFinite(serverNowMs) ||
      serverNowMs <= 0
    ) {
      return;
    }
    const rttMs = Math.max(0, t1Ms - t0Ms);
    const midpointMs = t0Ms + rttMs / 2;
    const offsetMs = serverNowMs - midpointMs;

    const cutoff = t1Ms - SAMPLE_TTL_MS;
    this.samples = this.samples.filter((s) => s.recordedAtMs >= cutoff);
    this.samples.push({ rttMs, offsetMs, recordedAtMs: t1Ms });
    if (this.samples.length > MAX_SAMPLES) {
      this.samples.shift();
    }

    let best = this.samples[0];
    for (let i = 1; i < this.samples.length; i++) {
      if (this.samples[i].rttMs < best.rttMs) {
        best = this.samples[i];
      }
    }
    this.offsetMs = best.offsetMs;
    this.bestRttMs = best.rttMs;
  }

  public now(localNowMs = Date.now()): number {
    return Math.round(localNowMs + this.offsetMs);
  }

  public getOffsetMs(): number {
    return this.offsetMs;
  }

  public getRttMs(): number | null {
    return this.bestRttMs;
  }
}
