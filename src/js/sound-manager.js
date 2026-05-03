/* 音频管理器 */
const SoundManager = {
  audioContext: null,
  playingAudio: null,   // 当前正在播放的 Audio 对象

  defaultSounds: [
    { id: 'gentle', name: '柔和提示', type: 'generated' },
    { id: 'chime', name: '清脆铃声', type: 'generated' },
    { id: 'alert', name: '警示音', type: 'generated' }
  ],

  customSounds: [],

  init() {
    this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    this.loadCustomSounds();
  },

  generateSound(type) {
    const ctx = this.audioContext;
    const now = ctx.currentTime;

    if (type === 'gentle') {
      this.playTone(523.25, 0.3, 0.4, 'sine', now);
      this.playTone(659.25, 0.3, 0.4, 'sine', now + 0.15);
    } else if (type === 'chime') {
      this.playTone(880, 0.2, 0.5, 'triangle', now);
      this.playTone(1108.73, 0.2, 0.5, 'triangle', now + 0.12);
      this.playTone(1318.51, 0.2, 0.5, 'triangle', now + 0.24);
    } else if (type === 'alert') {
      this.playTone(440, 0.4, 0.6, 'square', now);
      this.playTone(523.25, 0.4, 0.6, 'square', now + 0.3);
    }
  },

  playTone(frequency, duration, volume, type, startTime) {
    const ctx = this.audioContext;
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);

    oscillator.frequency.value = frequency;
    oscillator.type = type;

    gainNode.gain.setValueAtTime(0, startTime);
    gainNode.gain.linearRampToValueAtTime(volume, startTime + 0.01);
    gainNode.gain.linearRampToValueAtTime(0, startTime + duration);

    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.01);
  },

  async play(soundId) {
    if (this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }

    // 先停止正在播放的音效
    this.stop();

    const customSound = this.customSounds.find(s => s.id === soundId);
    if (customSound && customSound.audio) {
      customSound.audio.currentTime = 0;
      customSound.audio.play().catch(() => {
        this.generateSound('gentle');
      });
      this.playingAudio = customSound.audio;

      // 播放结束后清除引用
      this.playingAudio.onended = () => {
        this.playingAudio = null;
      };
      return;
    }

    const defaultSound = this.defaultSounds.find(s => s.id === soundId);
    if (defaultSound) {
      this.generateSound(defaultSound.id);
      return;
    }

    this.generateSound('gentle');
  },

  // 停止当前播放的音效
  stop() {
    if (this.playingAudio) {
      this.playingAudio.pause();
      this.playingAudio.currentTime = 0;
      this.playingAudio.onended = null;
      this.playingAudio = null;
    }
  },

  async loadCustomSounds() {
    const saved = await Storage.getWithDefault('am_custom_sounds', []);
    this.customSounds = saved.map(s => ({
      ...s,
      audio: new Audio(s.dataUrl)
    }));
  },

  async addCustomSound(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async (e) => {
        const sound = {
          id: Utils.generateId(),
          name: file.name.replace(/\.[^/.]+$/, ''),
          dataUrl: e.target.result,
          type: 'custom'
        };
        sound.audio = new Audio(sound.dataUrl);
        this.customSounds.push(sound);
        await this.saveCustomSounds();
        resolve(sound);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  },

  async removeCustomSound(id) {
    this.customSounds = this.customSounds.filter(s => s.id !== id);
    await this.saveCustomSounds();
  },

  async saveCustomSounds() {
    const toSave = this.customSounds.map(({ id, name, dataUrl, type }) => ({ id, name, dataUrl, type }));
    await Storage.set('am_custom_sounds', toSave);
  },

  getAllSounds() {
    return [
      ...this.defaultSounds,
      ...this.customSounds.map(s => ({ id: s.id, name: s.name, type: 'custom' }))
    ];
  },

  async preview(soundId) {
    await this.play(soundId);
  }
};
