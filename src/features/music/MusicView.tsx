import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Disc3,
  ListMusic,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { useAudioEngine } from '../../core/audioEngine';
import { generateBlobKey, saveLocalBlob } from '../../core/storage';
import {
  addTrackToPlaylist,
  createPlaylist,
  createTrack,
  deletePlaylist,
  deleteTrack,
  listPlaylists,
  listTracks,
  listTracksInPlaylist,
  removeTrackFromPlaylist,
} from '../../data/repositories/musicRepo';
import { getSettings, updateSettings } from '../../data/repositories/settingsRepo';
import { formatBytes, formatDurationSeconds } from '../../core/dates';
import { Modal } from '../../shared/components/Modal';
import { EmptyState } from '../../shared/components/EmptyState';
import {
  AppCard,
  GradientCard,
  IconButtonSoft,
  PrimaryButton,
  SecondaryButton,
} from '../../shared/components/ui';
import { getStaggerDelayMs } from '../../core/theme/motion';

function probeAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';
    const done = (sec: number) => {
      URL.revokeObjectURL(url);
      resolve(sec);
    };
    audio.onloadedmetadata = () => done(Number.isFinite(audio.duration) ? audio.duration : 0);
    audio.onerror = () => done(0);
    audio.src = url;
  });
}

export function MusicView({
  onToast,
  refreshKey,
}: {
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  refreshKey: number;
}) {
  const audio = useAudioEngine();
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<number | null>(null);
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [plName, setPlName] = useState('');
  const [plDesc, setPlDesc] = useState('');
  const [addToPlaylistTrackId, setAddToPlaylistTrackId] = useState<number | null>(null);

  const data = useMemo(() => {
    void refreshKey;
    const settings = getSettings();
    const tracks = listTracks();
    const playlists = listPlaylists();
    const playlistTracks =
      selectedPlaylistId != null ? listTracksInPlaylist(selectedPlaylistId) : tracks;
    return { settings, tracks, playlists, playlistTracks };
  }, [refreshKey, selectedPlaylistId]);

  const handleImportAudio = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    let added = 0;
    for (const file of Array.from(files)) {
      try {
        const blobKey = generateBlobKey('audio');
        await saveLocalBlob(blobKey, file);
        const dur = await probeAudioDuration(file);
        createTrack({
          title: file.name.replace(/\.[^/.]+$/, ''),
          artist: '',
          file_name: file.name,
          blob_key: blobKey,
          file_size: file.size,
          duration_seconds: dur,
        });
        added += 1;
      } catch {
        onToast(`Failed to import "${file.name}".`, 'error');
      }
    }
    if (added > 0) {
      onToast(`Imported ${added} audio track${added === 1 ? '' : 's'}.`, 'success');
    }
  };

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = createPlaylist(plName, plDesc);
      setPlaylistModalOpen(false);
      setPlName('');
      setPlDesc('');
      setSelectedPlaylistId(created.id);
      onToast(`Playlist "${created.name}" created.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not create playlist.', 'error');
    }
  };

  const displayedTracks = selectedPlaylistId != null ? data.playlistTracks : data.tracks;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
            Focus Audio
          </h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            Offline local audio playback with playlists, shuffle, repeat, and timer sync.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SecondaryButton type="button" onClick={() => setPlaylistModalOpen(true)}>
            <Plus className="h-4 w-4" />
            New Playlist
          </SecondaryButton>
          <label
            className="vx-btn-press inline-flex items-center justify-center gap-2 rounded-[14px] px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
            style={{
              backgroundImage: 'var(--vx-brand-gradient)',
              boxShadow: '0 6px 20px var(--vx-glow)',
            }}
          >
            <Upload className="h-4 w-4" />
            Import Audio
            <input
              type="file"
              accept="audio/*"
              multiple
              className="sr-only"
              onChange={(e) => {
                void handleImportAudio(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      {/* Play during focus toggle */}
      <AppCard className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-[var(--vx-text-primary)]">
            Auto-play during focus sessions
          </div>
          <div className="text-xs text-[var(--vx-text-secondary)]">
            Starts and pauses your default playlist alongside the Focus Timer.
          </div>
        </div>
        <label className="inline-flex items-center gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={data.settings.play_music_during_focus === 1}
            onChange={(e) => {
              updateSettings({ play_music_during_focus: e.target.checked ? 1 : 0 });
              onToast(
                e.target.checked ? 'Focus audio enabled.' : 'Focus audio disabled.',
                'success'
              );
            }}
            className="h-4 w-4 accent-[var(--vx-primary)]"
          />
          <span className="text-xs font-semibold text-[var(--vx-text-primary)]">
            {data.settings.play_music_during_focus === 1 ? 'On' : 'Off'}
          </span>
        </label>
      </AppCard>

      {audio.errorMessage && (
        <div
          className="rounded-[18px] border px-4 py-3 text-sm flex items-center justify-between gap-3"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--vx-danger) 12%, var(--vx-surface))',
            borderColor: 'color-mix(in srgb, var(--vx-danger) 40%, transparent)',
            color: 'var(--vx-danger)',
          }}
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {audio.errorMessage}
          </span>
          <button
            type="button"
            onClick={audio.clearError}
            className="text-xs font-semibold underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Gradient Now-Playing Hero Card */}
      {audio.currentTrack && (
        <GradientCard className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-center gap-4 min-w-0">
              <div
                className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white/15 backdrop-blur-sm border border-white/25 ${
                  audio.isPlaying ? 'vx-animate-spin-slow' : ''
                }`}
              >
                <Disc3 className="h-9 w-9 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-white/80">
                    Now Playing
                  </span>
                  {audio.isPlaying ? (
                    <span className="inline-flex items-end gap-0.5 h-3" aria-hidden="true">
                      <span className="vx-eq-bar h-3 w-1 rounded-full bg-white" />
                      <span
                        className="vx-eq-bar h-3 w-1 rounded-full bg-white"
                        style={{ animationDelay: '0.18s' }}
                      />
                      <span
                        className="vx-eq-bar h-3 w-1 rounded-full bg-white"
                        style={{ animationDelay: '0.36s' }}
                      />
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 text-lg sm:text-xl font-bold truncate">
                  {audio.currentTrack.title}
                </div>
                <div className="text-xs text-white/75 truncate">
                  {audio.currentTrack.artist || 'Local Audio File'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={audio.toggleShuffle}
                aria-label="Toggle shuffle"
                className={`p-2 rounded-[12px] transition-colors cursor-pointer ${
                  audio.shuffle ? 'bg-white/25 text-white' : 'text-white/70 hover:bg-white/15'
                }`}
              >
                <Shuffle className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => void audio.previous()}
                aria-label="Previous track"
                className="p-2 rounded-[12px] text-white/85 hover:bg-white/15 cursor-pointer"
              >
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => void audio.togglePlayPause()}
                aria-label={audio.isPlaying ? 'Pause' : 'Play'}
                className="vx-btn-press flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#151833] shadow-lg cursor-pointer"
              >
                {audio.isPlaying ? (
                  <Pause className="h-5 w-5" />
                ) : (
                  <Play className="h-5 w-5 ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => void audio.next()}
                aria-label="Next track"
                className="p-2 rounded-[12px] text-white/85 hover:bg-white/15 cursor-pointer"
              >
                <SkipForward className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={audio.cycleRepeat}
                aria-label={`Repeat mode: ${audio.repeatMode}`}
                className={`p-2 rounded-[12px] transition-colors cursor-pointer ${
                  audio.repeatMode !== 'off'
                    ? 'bg-white/25 text-white'
                    : 'text-white/70 hover:bg-white/15'
                }`}
              >
                {audio.repeatMode === 'one' ? (
                  <Repeat1 className="h-4 w-4" />
                ) : (
                  <Repeat className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex-1 flex items-center gap-2.5">
              <span className="font-mono text-xs text-white/85 tabular-nums w-10 text-right">
                {formatDurationSeconds(audio.currentTime)}
              </span>
              <input
                type="range"
                aria-label="Seek track"
                min={0}
                max={Math.max(1, audio.duration)}
                step={0.5}
                value={Math.min(audio.currentTime, Math.max(1, audio.duration))}
                onChange={(e) => audio.seek(Number(e.target.value))}
                className="flex-1 accent-white cursor-pointer"
              />
              <span className="font-mono text-xs text-white/85 tabular-nums w-10">
                {formatDurationSeconds(audio.duration)}
              </span>
            </div>
            <div className="flex items-center gap-2 sm:w-32">
              <Volume2 className="h-4 w-4 text-white/85 shrink-0" />
              <input
                type="range"
                aria-label="Volume"
                min={0}
                max={1}
                step={0.05}
                value={audio.volume}
                onChange={(e) => audio.setVolume(Number(e.target.value))}
                className="flex-1 accent-white cursor-pointer"
              />
            </div>
          </div>
        </GradientCard>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Playlists */}
        <div className="lg:col-span-4 space-y-2.5">
          <button
            type="button"
            onClick={() => setSelectedPlaylistId(null)}
            className="vx-btn-press w-full flex items-center justify-between rounded-[18px] border px-4 py-3.5 text-sm font-semibold cursor-pointer"
            style={
              selectedPlaylistId === null
                ? {
                    borderColor: 'var(--vx-primary)',
                    backgroundColor: 'color-mix(in srgb, var(--vx-primary) 14%, var(--vx-surface))',
                    color: 'var(--vx-text-primary)',
                  }
                : {
                    borderColor: 'var(--vx-border)',
                    backgroundColor: 'var(--vx-surface)',
                    color: 'var(--vx-text-secondary)',
                  }
            }
          >
            <span className="inline-flex items-center gap-2.5">
              <Music className="h-4 w-4 text-[var(--vx-accent)]" />
              All Tracks
            </span>
            <span className="font-mono text-xs tabular-nums">{data.tracks.length}</span>
          </button>

          {data.playlists.map((p) => {
            const active = selectedPlaylistId === p.id;
            return (
              <div
                key={p.id}
                className="rounded-[18px] border px-4 py-3 flex items-center justify-between gap-2"
                style={
                  active
                    ? {
                        borderColor: 'var(--vx-primary)',
                        backgroundColor: 'color-mix(in srgb, var(--vx-primary) 14%, var(--vx-surface))',
                      }
                    : {
                        borderColor: 'var(--vx-border)',
                        backgroundColor: 'var(--vx-surface)',
                      }
                }
              >
                <button
                  type="button"
                  onClick={() => setSelectedPlaylistId(p.id)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="text-sm font-semibold text-[var(--vx-text-primary)] truncate flex items-center gap-2">
                    <ListMusic className="h-4 w-4 shrink-0 text-[var(--vx-primary-soft)]" />
                    <span className="truncate">{p.name}</span>
                  </div>
                  <div className="text-xs text-[var(--vx-text-secondary)] tabular-nums mt-0.5">
                    {p.trackCount} tracks
                  </div>
                </button>
                <IconButtonSoft
                  tone="danger"
                  onClick={() => {
                    deletePlaylist(p.id);
                    if (selectedPlaylistId === p.id) setSelectedPlaylistId(null);
                    onToast('Playlist deleted.', 'success');
                  }}
                  aria-label={`Delete playlist ${p.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </IconButtonSoft>
              </div>
            );
          })}
        </div>

        {/* Tracks */}
        <div className="lg:col-span-8">
          {displayedTracks.length === 0 ? (
            <EmptyState
              icon={<Music className="h-6 w-6" />}
              title={selectedPlaylistId != null ? 'Playlist is empty' : 'No local audio tracks'}
              description="Import MP3, WAV, M4A, or OGG files from your device to play offline while you focus."
            />
          ) : (
            <div className="space-y-2.5">
              {displayedTracks.map((t, idx) => {
                const isCurrent = audio.currentTrack?.id === t.id;
                return (
                  <AppCard
                    key={t.id}
                    className={`vx-animate-stagger flex items-center justify-between gap-3 !p-3.5 ${
                      isCurrent ? 'border-[var(--vx-primary)]' : ''
                    }`}
                    style={{ animationDelay: `${getStaggerDelayMs(idx)}ms` }}
                  >
                    <button
                      type="button"
                      onClick={() => void audio.playQueue(displayedTracks, idx)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]"
                        style={
                          isCurrent
                            ? {
                                backgroundImage: 'var(--vx-brand-gradient)',
                                color: '#FFFFFF',
                                boxShadow: '0 0 14px var(--vx-glow)',
                              }
                            : {
                                backgroundColor: 'var(--vx-surface-elevated)',
                                color: 'var(--vx-text-secondary)',
                              }
                        }
                      >
                        {isCurrent && audio.isPlaying ? (
                          <Pause className="h-4 w-4" />
                        ) : (
                          <Play className="h-4 w-4 ml-0.5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div
                          className="text-sm font-semibold truncate"
                          style={{
                            color: isCurrent ? 'var(--vx-accent)' : 'var(--vx-text-primary)',
                          }}
                        >
                          {t.title}
                        </div>
                        <div className="text-xs text-[var(--vx-text-secondary)] tabular-nums">
                          {formatDurationSeconds(t.duration_seconds)} · {formatBytes(t.file_size)}
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {selectedPlaylistId == null && data.playlists.length > 0 && (
                        <SecondaryButton
                          type="button"
                          onClick={() => setAddToPlaylistTrackId(t.id)}
                          className="!px-2.5 !py-1.5 text-xs"
                        >
                          + Playlist
                        </SecondaryButton>
                      )}
                      <IconButtonSoft
                        tone="danger"
                        onClick={() => {
                          if (selectedPlaylistId != null) {
                            removeTrackFromPlaylist(selectedPlaylistId, t.id);
                            onToast('Removed from playlist.', 'success');
                          } else {
                            void deleteTrack(t.id).then(() => onToast('Track deleted.', 'success'));
                          }
                        }}
                        aria-label={`Remove ${t.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </IconButtonSoft>
                    </div>
                  </AppCard>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Create Playlist Modal */}
      <Modal
        open={playlistModalOpen}
        title="New Playlist"
        onClose={() => setPlaylistModalOpen(false)}
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleCreatePlaylist} className="space-y-4">
          <div>
            <label
              htmlFor="pl-name"
              className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
            >
              Playlist Name
            </label>
            <input
              id="pl-name"
              type="text"
              required
              value={plName}
              onChange={(e) => setPlName(e.target.value)}
              placeholder="e.g., Deep Focus"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="pl-desc"
              className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
            >
              Description
            </label>
            <input
              id="pl-desc"
              type="text"
              value={plDesc}
              onChange={(e) => setPlDesc(e.target.value)}
              placeholder="Optional description"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setPlaylistModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Create</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Add to Playlist Modal */}
      <Modal
        open={addToPlaylistTrackId != null}
        title="Add to Playlist"
        onClose={() => setAddToPlaylistTrackId(null)}
        maxWidthClass="max-w-xs"
      >
        <div className="space-y-2">
          {data.playlists.map((p) => (
            <SecondaryButton
              key={p.id}
              type="button"
              onClick={() => {
                if (addToPlaylistTrackId != null) {
                  addTrackToPlaylist(p.id, addToPlaylistTrackId);
                  onToast(`Added to "${p.name}".`, 'success');
                  setAddToPlaylistTrackId(null);
                }
              }}
              className="w-full justify-start"
            >
              {p.name}
            </SecondaryButton>
          ))}
        </div>
      </Modal>
    </div>
  );
}
