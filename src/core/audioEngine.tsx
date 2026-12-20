import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { loadLocalBlob } from './storage';
import type { AudioTrack, RepeatAudioMode } from '../domain/models';

interface AudioContextValue {
  queue: AudioTrack[];
  currentTrack: AudioTrack | null;
  currentIndex: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeatMode: RepeatAudioMode;
  errorMessage: string | null;
  playQueue: (tracks: AudioTrack[], startIndex?: number) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  pause: () => void;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  seek: (seconds: number) => void;
  setVolume: (v: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  clearError: () => void;
  clearQueue: () => void;
}

const AudioEngineContext = createContext<AudioContextValue | null>(null);

export function AudioEngineProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const [queue, setQueue] = useState<AudioTrack[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.8);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatAudioMode>('off');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const queueRef = useRef(queue);
  queueRef.current = queue;
  const indexRef = useRef(currentIndex);
  indexRef.current = currentIndex;
  const shuffleRef = useRef(shuffle);
  shuffleRef.current = shuffle;
  const repeatRef = useRef(repeatMode);
  repeatRef.current = repeatMode;

  const currentTrack = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;

  const revokeUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const loadAndPlayAt = useCallback(
    async (tracks: AudioTrack[], idx: number) => {
      if (!audioRef.current || idx < 0 || idx >= tracks.length) return;
      const track = tracks[idx];
      setErrorMessage(null);
      try {
        const blob = await loadLocalBlob(track.blob_key);
        if (!blob) {
          setIsPlaying(false);
          setErrorMessage(`Audio file for "${track.title}" is missing from local storage. Re-import it to play.`);
          return;
        }
        revokeUrl();
        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;
        audioRef.current.src = url;
        audioRef.current.volume = volume;
        setCurrentIndex(idx);
        setCurrentTime(0);
        setDuration(track.duration_seconds || 0);
        await audioRef.current.play();
        setIsPlaying(true);

        if ('mediaSession' in navigator) {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: track.title,
            artist: track.artist || 'VAIXJA Local Library',
            album: 'Offline Study Audio',
          });
        }
      } catch {
        setIsPlaying(false);
        setErrorMessage(`Unable to play "${track.title}". The file may be unsupported or moved.`);
      }
    },
    [revokeUrl, volume]
  );

  const next = useCallback(async () => {
    const list = queueRef.current;
    if (list.length === 0) return;
    if (repeatRef.current === 'one' && audioRef.current) {
      audioRef.current.currentTime = 0;
      await audioRef.current.play().catch(() => undefined);
      setIsPlaying(true);
      return;
    }
    if (shuffleRef.current && list.length > 1) {
      let randIdx = indexRef.current;
      while (randIdx === indexRef.current) {
        randIdx = Math.floor(Math.random() * list.length);
      }
      await loadAndPlayAt(list, randIdx);
      return;
    }
    const nextIdx = indexRef.current + 1;
    if (nextIdx < list.length) {
      await loadAndPlayAt(list, nextIdx);
    } else if (repeatRef.current === 'all') {
      await loadAndPlayAt(list, 0);
    } else {
      setIsPlaying(false);
    }
  }, [loadAndPlayAt]);

  const previous = useCallback(async () => {
    const list = queueRef.current;
    if (list.length === 0) return;
    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0;
      return;
    }
    const prevIdx = indexRef.current - 1 >= 0 ? indexRef.current - 1 : list.length - 1;
    await loadAndPlayAt(list, prevIdx);
  }, [loadAndPlayAt]);

  const playQueue = useCallback(
    async (tracks: AudioTrack[], startIndex = 0) => {
      setQueue(tracks);
      if (tracks.length === 0) {
        setCurrentIndex(-1);
        setIsPlaying(false);
        return;
      }
      await loadAndPlayAt(tracks, Math.max(0, Math.min(startIndex, tracks.length - 1)));
    },
    [loadAndPlayAt]
  );

  const togglePlayPause = useCallback(async () => {
    const el = audioRef.current;
    if (!el || !currentTrack) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      try {
        await el.play();
        setIsPlaying(true);
        setErrorMessage(null);
      } catch {
        await loadAndPlayAt(queueRef.current, indexRef.current);
      }
    }
  }, [currentTrack, isPlaying, loadAndPlayAt]);

  const pause = useCallback(() => {
    audioRef.current?.pause();
    setIsPlaying(false);
  }, []);

  const seek = useCallback((seconds: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = Math.max(0, seconds);
    setCurrentTime(seconds);
  }, []);

  const setVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    setVolumeState(clamped);
    if (audioRef.current) audioRef.current.volume = clamped;
  }, []);

  const toggleShuffle = useCallback(() => setShuffle((prev) => !prev), []);

  const cycleRepeat = useCallback(() => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const clearQueue = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    revokeUrl();
    setQueue([]);
    setCurrentIndex(-1);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, [revokeUrl]);

  useEffect(() => {
    const el = new Audio();
    el.preload = 'metadata';
    audioRef.current = el;

    const onTime = () => setCurrentTime(el.currentTime || 0);
    const onMeta = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) setDuration(el.duration);
    };
    const onEnded = () => {
      void next();
    };
    const onError = () => {
      setIsPlaying(false);
      setErrorMessage('Audio playback error. The file may be missing or corrupted.');
    };

    el.addEventListener('timeupdate', onTime);
    el.addEventListener('loadedmetadata', onMeta);
    el.addEventListener('ended', onEnded);
    el.addEventListener('error', onError);

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', () => void togglePlayPause());
        navigator.mediaSession.setActionHandler('pause', () => pause());
        navigator.mediaSession.setActionHandler('nexttrack', () => void next());
        navigator.mediaSession.setActionHandler('previoustrack', () => void previous());
      } catch {
        // Ignore unsupported handlers
      }
    }

    return () => {
      el.pause();
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('loadedmetadata', onMeta);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('error', onError);
      revokeUrl();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AudioEngineContext.Provider
      value={{
        queue,
        currentTrack,
        currentIndex,
        isPlaying,
        currentTime,
        duration,
        volume,
        shuffle,
        repeatMode,
        errorMessage,
        playQueue,
        togglePlayPause,
        pause,
        next,
        previous,
        seek,
        setVolume,
        toggleShuffle,
        cycleRepeat,
        clearError: () => setErrorMessage(null),
        clearQueue,
      }}
    >
      {children}
    </AudioEngineContext.Provider>
  );
}

export function useAudioEngine(): AudioContextValue {
  const ctx = useContext(AudioEngineContext);
  if (!ctx) throw new Error('useAudioEngine must be used inside AudioEngineProvider');
  return ctx;
}
