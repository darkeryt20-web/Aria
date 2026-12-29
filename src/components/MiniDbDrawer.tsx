import { useState } from 'react';
import {
  X,
  ListMusic,
  Sparkles,
  History,
  Play,
  ListPlus,
  Pin,
  Trash2,
  Plus,
  Pencil,
  Check,
  ArrowUp,
  ArrowDown,
  RotateCcw,
} from 'lucide-react';
import type { MiniDbData, MusicList } from '../types/chat';

interface MiniDbDrawerProps {
  open: boolean;
  onClose: () => void;
  miniDb: MiniDbData;
  isConnected: boolean;
  isPcSynced: boolean;
  onPlayTracks: (
    queries: string[],
    mode: 'replace' | 'queue_next' | 'queue_end',
    sourceList?: { id: string; name: string },
  ) => void;
  onSaveNewList: (name: string, tracks: string[]) => void;
  onRenameList: (listId: string, name: string) => void;
  onTogglePinList: (listId: string) => void;
  onUpdateListTracks: (listId: string, tracks: string[]) => void;
  onDeleteList: (listId: string) => void;
  onAddAlias: (phrase: string, targetQuery: string) => void;
  onAdjustAliasWeight: (aliasId: string, delta: number) => void;
  onDeleteAlias: (aliasId: string) => void;
}

type DrawerTab = 'lists' | 'aliases' | 'history';

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function MiniDbDrawer({
  open,
  onClose,
  miniDb,
  isConnected,
  isPcSynced,
  onPlayTracks,
  onSaveNewList,
  onRenameList,
  onTogglePinList,
  onUpdateListTracks,
  onDeleteList,
  onAddAlias,
  onAdjustAliasWeight,
  onDeleteAlias,
}: MiniDbDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>('lists');
  const [newListName, setNewListName] = useState('');
  const [newListTracksText, setNewListTracksText] = useState('');
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [editNameDraft, setEditNameDraft] = useState('');
  const [editTracksDraft, setEditTracksDraft] = useState('');
  const [aliasPhrase, setAliasPhrase] = useState('');
  const [aliasTarget, setAliasTarget] = useState('');

  if (!open) return null;

  const startEditingList = (list: MusicList) => {
    setEditingListId(list.id);
    setEditNameDraft(list.name);
    setEditTracksDraft(list.tracks.join('\n'));
  };

  const commitListEdit = (listId: string) => {
    if (editNameDraft.trim()) {
      onRenameList(listId, editNameDraft.trim());
    }
    const parsedTracks = editTracksDraft
      .split(/\r?\n|,/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (parsedTracks.length > 0) {
      onUpdateListTracks(listId, parsedTracks);
    }
    setEditingListId(null);
  };

  const handleCreateList = () => {
    const tracks = newListTracksText
      .split(/\r?\n|,/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (tracks.length === 0) return;
    onSaveNewList(newListName.trim() || 'Custom Mix', tracks);
    setNewListName('');
    setNewListTracksText('');
  };

  const handleCreateAlias = () => {
    if (!aliasPhrase.trim() || !aliasTarget.trim()) return;
    onAddAlias(aliasPhrase.trim(), aliasTarget.trim());
    setAliasPhrase('');
    setAliasTarget('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#040611]/70 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="minidb-drawer-heading"
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l border-white/12 bg-[#0B1024]/95 text-slate-100 shadow-2xl backdrop-blur-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <h2
              id="minidb-drawer-heading"
              className="text-base font-semibold tracking-tight text-slate-50"
            >
              Music Lists &amp; Mini DB Memory
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Cross-chat playlists, learned aliases, and playback history
              {isConnected && isPcSynced ? ' · Synced to PC' : ' · Local Web DB'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Mini DB drawer"
            className="rounded-lg border border-white/10 bg-[#121833]/80 p-2 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="border-b border-white/10 px-5 py-3">
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-[#080B1A]/80 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('lists')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'lists'
                  ? 'bg-sky-500/20 text-sky-100 border border-sky-400/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ListMusic className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lists ({miniDb.lists.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('aliases')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'aliases'
                  ? 'bg-sky-500/20 text-sky-100 border border-sky-400/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Aliases ({miniDb.aliases.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-sky-500/20 text-sky-100 border border-sky-400/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              <span>History ({miniDb.history.length})</span>
            </button>
          </div>
        </div>

        <div className="aria-scroll flex-1 overflow-y-auto p-5 space-y-4">
          {activeTab === 'lists' && (
            <>
              <div className="aria-glass-inner p-4 space-y-2.5">
                <p className="text-xs font-semibold text-slate-200">
                  Save New Music List
                </p>
                <input
                  type="text"
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  placeholder="List name (e.g. morning_mix)"
                  className="w-full rounded-lg border border-slate-700/80 bg-[#090E1A] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
                <textarea
                  rows={2}
                  value={newListTracksText}
                  onChange={(e) => setNewListTracksText(e.target.value)}
                  placeholder="One song per line or comma-separated (e.g. Dai Dai, Snowman)"
                  className="w-full rounded-lg border border-slate-700/80 bg-[#090E1A] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCreateList}
                  disabled={!newListTracksText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-45 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save List to Mini DB</span>
                </button>
              </div>

              {miniDb.lists.length === 0 ? (
                <div className="aria-glass-inner p-6 text-center text-xs text-slate-400">
                  No saved lists yet. Ask the AI for song suggestions (e.g. &ldquo;give me 5 chill songs&rdquo;) or paste a list above — it will be available in every chat.
                </div>
              ) : (
                miniDb.lists.map((list) => {
                  const isLatest = miniDb.latestListId === list.id;
                  const isEditing = editingListId === list.id;

                  return (
                    <div
                      key={list.id}
                      className="aria-glass-inner p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editNameDraft}
                              onChange={(e) => setEditNameDraft(e.target.value)}
                              className="w-full rounded-md border border-slate-700 bg-[#090E1A] px-2.5 py-1 text-xs font-semibold text-slate-100 focus:border-sky-500 focus:outline-none"
                            />
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="truncate text-sm font-semibold text-slate-100">
                                {list.name}
                              </h3>
                              {list.source === 'apple_music' && (
                                <span className="rounded-md border border-rose-500/40 bg-rose-500/10 px-1.5 py-0.5 text-[10.5px] font-medium text-rose-300">
                                  Apple Music
                                </span>
                              )}
                              {isLatest && (
                                <span className="rounded-md border border-sky-500/40 bg-sky-500/10 px-1.5 py-0.5 text-[10.5px] font-medium text-sky-300">
                                  Latest
                                </span>
                              )}
                              {list.pinned && (
                                <span className="rounded-md border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10.5px] font-medium text-amber-300">
                                  Pinned
                                </span>
                              )}
                            </div>
                          )}
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {list.tracks.length} tracks · {list.sourceChatId.slice(-8)} · {formatShortTime(list.updatedAt || list.createdAt)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onTogglePinList(list.id)}
                            title={list.pinned ? 'Unpin list' : 'Pin list'}
                            className={`rounded-md p-1.5 cursor-pointer ${
                              list.pinned
                                ? 'text-amber-300 bg-amber-500/10'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          {isEditing ? (
                            <button
                              type="button"
                              onClick={() => commitListEdit(list.id)}
                              title="Save edits"
                              className="rounded-md p-1.5 text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEditingList(list)}
                              title="Edit list"
                              className="rounded-md p-1.5 text-slate-400 hover:text-white cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteList(list.id)}
                            title="Delete list"
                            className="rounded-md p-1.5 text-slate-400 hover:text-red-300 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {isEditing ? (
                        <textarea
                          rows={4}
                          value={editTracksDraft}
                          onChange={(e) => setEditTracksDraft(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-[#090E1A] p-2.5 font-mono text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
                        />
                      ) : (
                        <ul className="space-y-1 max-h-44 overflow-y-auto">
                          {list.tracks.map((track, idx) => (
                            <li
                              key={`${list.id}-${idx}`}
                              className="flex items-center justify-between gap-2 rounded-md border border-slate-800/90 bg-[#090E1A] px-2.5 py-1.5 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                  #{idx + 1}
                                </span>
                                <span className="truncate text-slate-200">
                                  {track}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={!isConnected}
                                  onClick={() =>
                                    onPlayTracks([track], 'replace', {
                                      id: list.id,
                                      name: list.name,
                                    })
                                  }
                                  title={`Play ${track}`}
                                  className="rounded px-1.5 py-0.5 text-[11px] font-medium text-sky-300 hover:bg-sky-500/15 disabled:opacity-40 cursor-pointer"
                                >
                                  Play
                                </button>
                                <button
                                  type="button"
                                  disabled={!isConnected}
                                  onClick={() =>
                                    onPlayTracks([track], 'queue_end', {
                                      id: list.id,
                                      name: list.name,
                                    })
                                  }
                                  title={`Queue ${track}`}
                                  className="rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                                >
                                  Queue
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}

                      {!isEditing && list.tracks.length > 0 && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={!isConnected}
                            onClick={() =>
                              onPlayTracks(list.tracks, 'replace', {
                                id: list.id,
                                name: list.name,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-45 whitespace-nowrap cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Play All</span>
                          </button>
                          <button
                            type="button"
                            disabled={!isConnected}
                            onClick={() =>
                              onPlayTracks(list.tracks, 'queue_end', {
                                id: list.id,
                                name: list.name,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#090E1A] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-600 disabled:opacity-45 whitespace-nowrap cursor-pointer"
                          >
                            <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Queue All</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </>
          )}

          {activeTab === 'aliases' && (
            <>
              <div className="aria-glass-inner p-4 space-y-2.5">
                <p className="text-xs font-semibold text-slate-200">
                  Add Custom Alias / Nickname
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={aliasPhrase}
                    onChange={(e) => setAliasPhrase(e.target.value)}
                    placeholder='Phrase (e.g. "me quedo")'
                    className="rounded-lg border border-white/10 bg-[#080B1A] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400/50 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={aliasTarget}
                    onChange={(e) => setAliasTarget(e.target.value)}
                    placeholder='Exact track (e.g. "Daddy Yankee - Me Quedo")'
                    className="rounded-lg border border-white/10 bg-[#080B1A] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400/50 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleCreateAlias}
                  disabled={!aliasPhrase.trim() || !aliasTarget.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-45 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save Alias</span>
                </button>
              </div>

              {miniDb.aliases.length === 0 ? (
                <div className="aria-glass-inner p-6 text-center text-xs text-slate-400">
                  No learned aliases yet. Aliases auto-train whenever you play tracks or correct mismatches.
                </div>
              ) : (
                <div className="space-y-2">
                  {miniDb.aliases.map((al) => (
                    <div
                      key={al.id}
                      className="aria-glass-inner p-3 text-xs space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-sky-300">
                              &ldquo;{al.phrase}&rdquo;
                            </span>
                            <span className="text-slate-500">→</span>
                            <span className="font-semibold text-slate-100 break-words">
                              {al.targetTitle}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                            <span className="rounded-md border border-slate-700 bg-[#090E1A] px-1.5 py-0.5 font-mono tabular-nums">
                              w={al.weight}
                            </span>
                            <span className="tabular-nums">
                              {al.hits} {al.hits === 1 ? 'hit' : 'hits'}
                            </span>
                            <span className="rounded-md border border-slate-700 bg-[#090E1A] px-1.5 py-0.5">
                              {al.source}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={!isConnected}
                            onClick={() => onPlayTracks([al.targetQuery], 'replace')}
                            title="Play target"
                            className="rounded p-1.5 text-sky-300 hover:bg-sky-500/15 disabled:opacity-40 cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onAdjustAliasWeight(al.id, 0.5)}
                            title="Boost weight"
                            className="rounded p-1.5 text-slate-400 hover:text-emerald-300 cursor-pointer"
                          >
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onAdjustAliasWeight(al.id, -0.5)}
                            title="Lower weight"
                            className="rounded p-1.5 text-slate-400 hover:text-amber-300 cursor-pointer"
                          >
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteAlias(al.id)}
                            title="Delete alias"
                            className="rounded p-1.5 text-slate-400 hover:text-red-300 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {activeTab === 'history' && (
            <>
              {miniDb.lastPlayedTrack && (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                      Last Played Track
                    </span>
                    <button
                      type="button"
                      disabled={!isConnected}
                      onClick={() =>
                        onPlayTracks(
                          [
                            miniDb.lastPlayedTrack!.videoId
                              ? `https://www.youtube.com/watch?v=${miniDb.lastPlayedTrack!.videoId}`
                              : miniDb.lastPlayedTrack!.resolvedTitle ||
                                miniDb.lastPlayedTrack!.query,
                          ],
                          'replace',
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-400 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-300 disabled:opacity-45 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>Replay Last</span>
                    </button>
                  </div>
                  <p className="text-sm font-semibold text-slate-50 truncate">
                    {miniDb.lastPlayedTrack.resolvedTitle}
                  </p>
                  <p className="text-[11px] text-emerald-200/80 font-mono">
                    Query: &ldquo;{miniDb.lastPlayedTrack.query}&rdquo;
                    {miniDb.lastPlayedTrack.videoId
                      ? ` · ${miniDb.lastPlayedTrack.videoId}`
                      : ''}
                  </p>
                </div>
              )}

              {miniDb.history.length === 0 ? (
                <div className="aria-glass-inner p-6 text-center text-xs text-slate-400">
                  No playback history yet. Tracks played on your PC will auto-log here.
                </div>
              ) : (
                <div className="space-y-2">
                  {miniDb.history.map((item) => (
                    <div
                      key={item.id}
                      className="aria-glass-inner flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-slate-100">
                          {item.resolvedTitle}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-400">
                          Played {item.playCount}x · {formatShortTime(item.playedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={!isConnected}
                          onClick={() =>
                            onPlayTracks(
                              [
                                item.videoId
                                  ? `https://www.youtube.com/watch?v=${item.videoId}`
                                  : item.resolvedTitle || item.query,
                              ],
                              'replace',
                            )
                          }
                          className="rounded-md border border-slate-700 bg-[#090E1A] px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:border-sky-500/50 disabled:opacity-45 cursor-pointer"
                        >
                          Play
                        </button>
                        <button
                          type="button"
                          disabled={!isConnected}
                          onClick={() =>
                            onPlayTracks(
                              [
                                item.videoId
                                  ? `https://www.youtube.com/watch?v=${item.videoId}`
                                  : item.resolvedTitle || item.query,
                              ],
                              'queue_end',
                            )
                          }
                          className="rounded-md border border-slate-700 bg-[#090E1A] px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:border-slate-600 disabled:opacity-45 cursor-pointer"
                        >
                          Queue
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
