/**
 * DeutschMeister AI V4.2.0 — Pimsleur-Style Hands-Free Audio Recall Sprint
 */

export class CommuteSprintSession {
  constructor(options = {}) {
    this.cards = Array.isArray(options.cards) ? options.cards : [];
    this.pauseMs = Math.min(8000, Math.max(1500, Number(options.pauseMs) || 4000));
    this.helpLang = options.helpLang || 'en';
    this.speechRate = Number(options.speechRate) || 0.95;
    this.speakFn = typeof options.speakFn === 'function' ? options.speakFn : null;
    this.stopSpeakFn = typeof options.stopSpeakFn === 'function' ? options.stopSpeakFn : null;
    this.onUpdate = typeof options.onUpdate === 'function' ? options.onUpdate : () => {};

    this.state = 'idle';
    this.index = 0;
    this.completedCount = 0;
    this.countdownRemainingMs = 0;
    this._timer = null;
    this._tickInterval = null;
    this._runToken = 0;
  }

  getCurrentCard() {
    return this.cards[this.index] || null;
  }

  getSnapshot() {
    return {
      state: this.state,
      index: this.index,
      total: this.cards.length,
      completedCount: this.completedCount,
      pauseMs: this.pauseMs,
      countdownRemainingMs: this.countdownRemainingMs,
      card: this.getCurrentCard()
    };
  }

  _emit() {
    this.onUpdate(this.getSnapshot());
    this._syncMediaSession();
  }

  _clearTimers() {
    if (this._timer) {
      clearTimeout(this._timer);
      this._timer = null;
    }
    if (this._tickInterval) {
      clearInterval(this._tickInterval);
      this._tickInterval = null;
    }
  }

  _syncMediaSession() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      const card = this.getCurrentCard();
      if (typeof MediaMetadata !== 'undefined' && card) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `Audio-Sprint (${this.index + 1}/${this.cards.length}): ${card.en || card.german}`,
          artist: 'DeutschMeister AI · Pimsleur Recall',
          album: `Niveau ${card.level || 'B1'}`
        });
      }
      navigator.mediaSession.playbackState =
        this.state === 'prompt' || this.state === 'pause' || this.state === 'reveal' ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => this.resume());
      navigator.mediaSession.setActionHandler('pause', () => this.pause());
      navigator.mediaSession.setActionHandler('nexttrack', () => this.next());
      navigator.mediaSession.setActionHandler('previoustrack', () => this.previous());
    } catch {
      // Media Session not supported
    }
  }

  async _speak(text, lang = 'de-DE') {
    if (!text) return;
    if (this.speakFn) {
      await Promise.resolve(this.speakFn(text, lang, this.speechRate));
      return;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    await new Promise((resolve) => {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang;
        u.rate = this.speechRate;
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        u.onend = done;
        u.onerror = done;
        setTimeout(done, Math.min(12000, Math.max(2500, text.length * 95)));
        window.speechSynthesis.speak(u);
      } catch {
        resolve();
      }
    });
  }

  start(cards = null, pauseMs = null) {
    if (Array.isArray(cards)) this.cards = cards;
    if (Number.isFinite(Number(pauseMs))) {
      this.pauseMs = Math.min(8000, Math.max(1500, Number(pauseMs)));
    }
    this._clearTimers();
    this.stopSpeakFn?.();
    this.index = 0;
    this.completedCount = 0;
    if (!this.cards.length) {
      this.state = 'done';
      this._emit();
      return;
    }
    this._runCard();
  }

  pause() {
    if (this.state === 'idle' || this.state === 'done' || this.state === 'paused') return;
    this._runToken += 1;
    this._clearTimers();
    this.stopSpeakFn?.();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    this.state = 'paused';
    this._emit();
  }

  resume() {
    if (this.state === 'paused') {
      this._runCard();
    } else if (this.state === 'idle' || this.state === 'done') {
      this.start();
    }
  }

  stop() {
    this._runToken += 1;
    this._clearTimers();
    this.stopSpeakFn?.();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    this.state = 'idle';
    this.countdownRemainingMs = 0;
    this._emit();
  }

  next() {
    if (!this.cards.length) return;
    this._runToken += 1;
    this._clearTimers();
    this.stopSpeakFn?.();
    if (this.index + 1 >= this.cards.length) {
      this.state = 'done';
      this._emit();
      return;
    }
    this.index += 1;
    this._runCard();
  }

  previous() {
    if (!this.cards.length) return;
    this._runToken += 1;
    this._clearTimers();
    this.stopSpeakFn?.();
    this.index = Math.max(0, this.index - 1);
    this._runCard();
  }

  async _runCard() {
    const token = ++this._runToken;
    const card = this.getCurrentCard();
    if (!card) {
      this.state = 'done';
      this._emit();
      return;
    }

    this.state = 'prompt';
    this.countdownRemainingMs = this.pauseMs;
    this._emit();

    const cueText =
      this.helpLang === 'ar' && card.ar
        ? `Wie sagt man auf Deutsch: ${card.en || card.german}?`
        : `Wie sagt man auf Deutsch: ${card.en || card.exampleEn || card.german}?`;
    await this._speak(cueText, 'de-DE');
    if (token !== this._runToken) return;

    this.state = 'pause';
    const startedAt = Date.now();
    this.countdownRemainingMs = this.pauseMs;
    this._emit();

    this._tickInterval = setInterval(() => {
      if (token !== this._runToken) return;
      this.countdownRemainingMs = Math.max(0, this.pauseMs - (Date.now() - startedAt));
      this._emit();
    }, 250);

    await new Promise((resolve) => {
      this._timer = setTimeout(resolve, this.pauseMs);
    });
    this._clearTimers();
    if (token !== this._runToken) return;

    this.state = 'reveal';
    this.countdownRemainingMs = 0;
    this._emit();

    const confirmText = card.exampleDe ? `${card.german}. ${card.exampleDe}` : card.german;
    await this._speak(confirmText, 'de-DE');
    if (token !== this._runToken) return;

    this.completedCount += 1;
    if (this.index + 1 >= this.cards.length) {
      this.state = 'done';
      this._emit();
      return;
    }

    this._timer = setTimeout(() => {
      if (token !== this._runToken) return;
      this.index += 1;
      this._runCard();
    }, 900);
  }
}
