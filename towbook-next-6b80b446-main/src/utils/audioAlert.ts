let audioContext: AudioContext | null = null;
let isAudioEnabled = false;

// Load audio enabled state from localStorage
const loadAudioState = () => {
  const saved = localStorage.getItem('audioAlertsEnabled');
  return saved === 'true';
};

// Initialize from saved state
isAudioEnabled = loadAudioState();

// Check if audio is enabled
export const isAudioEnabledState = () => isAudioEnabled;

// Initialize audio on user interaction
export const enableAudio = async () => {
  try {
    if (!audioContext) {
      audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    
    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }
    
    isAudioEnabled = true;
    localStorage.setItem('audioAlertsEnabled', 'true');
    console.log('✅ Audio enabled');
    
    // Test with a short beep
    playNotificationBeep();
    
    return true;
  } catch (error) {
    console.error('❌ Error enabling audio:', error);
    return false;
  }
};

// Disable audio
export const disableAudio = () => {
  isAudioEnabled = false;
  localStorage.setItem('audioAlertsEnabled', 'false');
  console.log('🔇 Audio disabled');
};

export const playJobAlert = (message: string = "Roadside Service Request") => {
  console.log('🎵 playJobAlert called with message:', message);
  
  // Play notification beep first
  playNotificationBeep();
  
  // Use browser's built-in speech synthesis
  if ('speechSynthesis' in window && isAudioEnabled) {
    // Cancel any ongoing speech
    speechSynthesis.cancel();
    
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;
    
    // Load voices if not already loaded
    let voices = speechSynthesis.getVoices();
    if (voices.length === 0) {
      speechSynthesis.addEventListener('voiceschanged', () => {
        voices = speechSynthesis.getVoices();
        const preferredVoice = voices.find(voice => 
          voice.name.includes('Google') || 
          voice.name.includes('Microsoft') ||
          voice.lang.startsWith('en-')
        );
        if (preferredVoice) {
          utterance.voice = preferredVoice;
        }
        console.log('🗣️ Speaking with voice:', utterance.voice?.name || 'default');
        speechSynthesis.speak(utterance);
      });
    } else {
      const preferredVoice = voices.find(voice => 
        voice.name.includes('Google') || 
        voice.name.includes('Microsoft') ||
        voice.lang.startsWith('en-')
      );
      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }
      console.log('🗣️ Speaking with voice:', utterance.voice?.name || 'default');
      speechSynthesis.speak(utterance);
    }
  } else {
    console.warn('Speech synthesis not supported or audio not enabled');
  }
};

const playNotificationBeep = () => {
  if (!isAudioEnabled || !audioContext) {
    console.warn('⚠️ Audio not enabled');
    return;
  }
  
  try {
    console.log('🔔 Playing notification beep...');
    
    // Create a pleasant notification sound (two-tone beep)
    const playTone = (frequency: number, startTime: number, duration: number) => {
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      
      oscillator.frequency.value = frequency;
      oscillator.type = 'sine';
      
      gainNode.gain.setValueAtTime(0.3, startTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, startTime + duration);
      
      oscillator.start(startTime);
      oscillator.stop(startTime + duration);
    };
    
    const now = audioContext.currentTime;
    playTone(800, now, 0.15); // First tone
    playTone(1000, now + 0.15, 0.2); // Second tone (higher pitch)
    console.log('✅ Notification beep played');
  } catch (error) {
    console.error('❌ Error playing notification beep:', error);
  }
};

export const playCashRegisterSound = () => {
  if (!isAudioEnabled || !audioContext) {
    console.warn('⚠️ Audio not enabled');
    return;
  }
  
  try {
    console.log('💰 Playing cash register sound...');
    
    // Create cash register "ching" sound
    const now = audioContext.currentTime;
    
    // Bell-like "ching" sound
    const createChingTone = (frequency: number, startTime: number, duration: number, volume: number) => {
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      
      oscillator.frequency.value = frequency;
      oscillator.type = 'sine';
      
      // Sharp attack, quick decay for metallic sound
      gainNode.gain.setValueAtTime(volume, startTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, startTime + duration);
      
      oscillator.start(startTime);
      oscillator.stop(startTime + duration);
    };
    
    // Create multiple harmonics for richer "ching" sound
    createChingTone(1200, now, 0.3, 0.4); // Main tone
    createChingTone(1800, now, 0.25, 0.3); // Higher harmonic
    createChingTone(2400, now, 0.2, 0.2); // Even higher harmonic
    createChingTone(3000, now, 0.15, 0.15); // Bright overtone
    
    // Add a quick "drawer open" low frequency at the end
    createChingTone(200, now + 0.15, 0.1, 0.2);
    
    console.log('✅ Cash register sound played');
  } catch (error) {
    console.error('❌ Error playing cash register sound:', error);
  }
};
