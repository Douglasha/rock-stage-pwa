import React, { useState, useEffect } from 'react';
import {
  X,
  Save,
  Headphones,
  Plus,
  GripVertical,
  Trash2,
  ListPlus
} from 'lucide-react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy
} from '@dnd-kit/sortable';
import { restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { CSS } from '@dnd-kit/utilities';
import {
  getAllSongs,
  createRehearsal,
  updateRehearsal,
  getRehearsalFullData,
  saveRehearsalItems
} from '../../db/database';
import { SongMultiPickerModal } from '../manager/SongMultiPickerModal';
import type { Rehearsal, Song } from '../../types';

interface RehearsalEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  rehearsalToEdit?: Rehearsal | null;
  rehearsalToDuplicate?: Rehearsal | null;
  onSaved: (savedRehearsalId: string) => void;
}

interface RehearsalItemDraft {
  uid: string;
  song_id: string;
  song: Song;
  position: number;
  focus_note: string;
}

const createDraftUid = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

interface SortableRehearsalRowProps {
  item: RehearsalItemDraft;
  index: number;
  onUpdateFocus: (uid: string, value: string) => void;
  onRemove: (uid: string) => void;
}

const SortableRehearsalRow: React.FC<SortableRehearsalRowProps> = ({
  item,
  index,
  onUpdateFocus,
  onRemove
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: item.uid });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`border p-3 rounded-xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 transition-colors ${
        isDragging
          ? 'relative z-20 bg-zinc-900 border-red-500 shadow-2xl shadow-red-600/20 ring-1 ring-red-500/50'
          : 'bg-zinc-900/90 border-zinc-800 hover:border-zinc-700'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          className={`p-2 -ml-1 rounded-lg flex-shrink-0 touch-none select-none cursor-grab active:cursor-grabbing transition ${
            isDragging
              ? 'text-red-500 bg-zinc-800'
              : 'text-zinc-500 hover:text-red-400 hover:bg-zinc-800/80'
          }`}
          title="Arrastar para reordenar"
          aria-label={`Arrastar ${item.song.title} para reordenar`}
        >
          <GripVertical className="w-5 h-5" />
        </button>

        <span
          className={`font-mono text-sm font-bold w-6 text-center flex-shrink-0 ${
            isDragging ? 'text-red-500' : 'text-zinc-500'
          }`}
        >
          {String(index + 1).padStart(2, '0')}
        </span>

        <div className="min-w-0">
          <h4 className="font-bold text-sm text-white truncate">{item.song.title}</h4>
          <p className="text-xs text-zinc-400 truncate">
            {item.song.artist} • {item.song.key} • {item.song.bpm} BPM
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={item.focus_note}
          onChange={(e) => onUpdateFocus(item.uid, e.target.value)}
          placeholder="Foco no ensaio (ex: passar final 3x)..."
          className="flex-1 sm:w-64 px-2.5 py-1.5 rounded bg-black border border-zinc-700 text-xs text-zinc-200 focus:outline-none focus:border-red-500"
        />

        <button
          type="button"
          onClick={() => onRemove(item.uid)}
          className="p-1.5 text-zinc-500 hover:text-red-400 rounded transition"
          title="Remover da pauta"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export const RehearsalEditorModal: React.FC<RehearsalEditorModalProps> = ({
  isOpen,
  onClose,
  rehearsalToEdit,
  rehearsalToDuplicate,
  onSaved
}) => {
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [rehearsalDate, setRehearsalDate] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<RehearsalItemDraft[]>([]);
  const [allSongs, setAllSongs] = useState<Song[]>([]);
  const [selectedSongToAdd, setSelectedSongToAdd] = useState('');
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 4
      }
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates
    })
  );

  useEffect(() => {
    const loadAll = async () => {
      const songs = await getAllSongs();
      setAllSongs(songs);
      if (songs.length > 0) {
        setSelectedSongToAdd(songs[0].id);
      }

      if (rehearsalToEdit) {
        setTitle(rehearsalToEdit.title);
        setLocation(rehearsalToEdit.location || '');
        setRehearsalDate(rehearsalToEdit.rehearsal_date || '');
        setNotes(rehearsalToEdit.notes || '');

        const fullItems = await getRehearsalFullData(rehearsalToEdit.id);
        setItems(
          fullItems.map((fi, idx) => ({
            uid: fi.item.id || createDraftUid(),
            song_id: fi.song.id,
            song: fi.song,
            position: idx + 1,
            focus_note: fi.item.focus_note || ''
          }))
        );
      } else if (rehearsalToDuplicate) {
        setTitle(`${rehearsalToDuplicate.title} (Cópia)`);
        setLocation(rehearsalToDuplicate.location || '');
        setRehearsalDate(new Date().toISOString().split('T')[0]);
        setNotes(rehearsalToDuplicate.notes || '');

        const fullItems = await getRehearsalFullData(rehearsalToDuplicate.id);
        setItems(
          fullItems.map((fi, idx) => ({
            uid: createDraftUid(),
            song_id: fi.song.id,
            song: fi.song,
            position: idx + 1,
            focus_note: fi.item.focus_note || ''
          }))
        );
      } else {
        setTitle('Próximo Ensaio');
        setLocation('');
        setRehearsalDate(new Date().toISOString().split('T')[0]);
        setNotes('');
        setItems([]);
      }
    };

    if (isOpen) {
      loadAll();
    }
  }, [isOpen, rehearsalToEdit, rehearsalToDuplicate]);

  if (!isOpen) return null;

  const handleAddSong = () => {
    if (!selectedSongToAdd) return;
    const song = allSongs.find((s) => s.id === selectedSongToAdd);
    if (!song) return;

    setItems((prev) => [
      ...prev,
      {
        uid: createDraftUid(),
        song_id: song.id,
        song,
        position: prev.length + 1,
        focus_note: ''
      }
    ]);
  };

  const handleAddMultipleSongs = (selectedSongs: Song[]) => {
    setItems((prev) => {
      let currentPos = prev.length;
      const newItems: RehearsalItemDraft[] = selectedSongs.map((song) => {
        currentPos += 1;
        return {
          uid: createDraftUid(),
          song_id: song.id,
          song,
          position: currentPos,
          focus_note: ''
        };
      });
      return [...prev, ...newItems];
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setItems((prev) => {
      const oldIndex = prev.findIndex((it) => it.uid === active.id);
      const newIndex = prev.findIndex((it) => it.uid === over.id);
      if (oldIndex === -1 || newIndex === -1) return prev;
      return arrayMove(prev, oldIndex, newIndex).map((it, idx) => ({
        ...it,
        position: idx + 1
      }));
    });
  };

  const handleUpdateFocus = (uid: string, value: string) => {
    setItems((prev) => prev.map((it) => (it.uid === uid ? { ...it, focus_note: value } : it)));
  };

  const handleRemove = (uid: string) => {
    setItems((prev) =>
      prev.filter((it) => it.uid !== uid).map((it, idx) => ({ ...it, position: idx + 1 }))
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    let targetId = rehearsalToEdit?.id;

    if (targetId) {
      await updateRehearsal(targetId, {
        title: title.trim(),
        location: location.trim(),
        rehearsal_date: rehearsalDate || null,
        notes: notes.trim()
      });
    } else {
      targetId = await createRehearsal({
        band_id: 'b001-rock-band',
        title: title.trim(),
        location: location.trim(),
        rehearsal_date: rehearsalDate || null,
        notes: notes.trim(),
        is_active: !rehearsalToDuplicate
      });
    }

    await saveRehearsalItems(
      targetId,
      items.map((it, idx) => ({
        song_id: it.song_id,
        position: idx + 1,
        focus_note: it.focus_note || ''
      }))
    );

    onSaved(targetId);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div className="fixed inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full max-w-5xl bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl z-10 flex flex-col max-h-[92vh] overflow-hidden text-white">
        {/* Topo */}
        <div className="flex items-center justify-between p-4 border-b border-zinc-800 bg-zinc-900/40">
          <div className="flex items-center gap-2">
            <Headphones className="w-5 h-5 text-red-500" />
            <h2 className="text-lg font-black uppercase tracking-wide">
              {rehearsalToEdit
                ? 'Editar Pauta de Ensaio'
                : rehearsalToDuplicate
                ? 'Copiar Pauta de Ensaio'
                : 'Nova Sessão de Ensaio'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white rounded-lg active:bg-zinc-800"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Metadados da Sessão */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                Nome do Ensaio *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="ex: Ensaio Quinta — Novas"
                required
                className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white focus:outline-none focus:border-red-500 text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                Estúdio / Local
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="ex: Estúdio Rock House"
                className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white focus:outline-none focus:border-red-500 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                Data do Ensaio
              </label>
              <input
                type="date"
                value={rehearsalDate}
                onChange={(e) => setRehearsalDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white focus:outline-none focus:border-red-500 text-sm font-mono"
              />
            </div>
          </div>

          {/* Recado / Objetivo do Ensaio */}
          <div>
            <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
              Objetivo / Recado Geral do Ensaio
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="ex: Fechar as 4 músicas novas em Eb e ajustar viradas antes do show de sábado"
              className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-200 focus:outline-none focus:border-red-500 text-xs"
            />
          </div>

          {/* Barra de adição */}
          <div className="p-3 bg-zinc-900/60 border border-zinc-800 rounded-xl flex flex-col sm:flex-row justify-between items-center gap-3">
            <div className="text-xs font-mono text-zinc-400">
              PAUTA: <strong className="text-red-500 text-sm">{items.length}</strong> música
              {items.length === 1 ? '' : 's'}
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setIsPickerOpen(true)}
                className="flex-1 sm:flex-initial px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-black uppercase text-xs rounded-lg flex items-center justify-center gap-1.5 shadow-lg shadow-red-600/20 active:scale-95 transition"
              >
                <ListPlus className="w-4 h-4 stroke-[2.5]" />
                <span>Selecionar Músicas (+ Múltiplas)</span>
              </button>

              <div className="hidden md:flex items-center gap-1">
                <select
                  value={selectedSongToAdd}
                  onChange={(e) => setSelectedSongToAdd(e.target.value)}
                  className="max-w-[170px] px-2.5 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-xs text-white focus:outline-none focus:border-red-500 truncate"
                >
                  {allSongs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.key})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddSong}
                  className="p-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-lg active:scale-95 transition"
                  title="Adicionar música"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Lista com Drag-and-Drop */}
          <div className="space-y-2">
            {items.length > 1 && (
              <p className="text-[11px] text-zinc-500 flex items-center gap-1.5 px-1">
                <GripVertical className="w-3.5 h-3.5 text-zinc-400" />
                Arraste pelo ícone à esquerda para definir a ordem do ensaio.
              </p>
            )}

            {items.length === 0 ? (
              <div className="py-10 px-4 text-center text-zinc-400 font-mono text-sm border border-dashed border-zinc-800 rounded-xl flex flex-col items-center gap-3">
                <p>Nenhuma música na pauta deste ensaio ainda.</p>
                <button
                  type="button"
                  onClick={() => setIsPickerOpen(true)}
                  className="px-5 py-2.5 bg-red-600 hover:bg-red-500 text-white font-black uppercase text-xs rounded-lg flex items-center gap-2 shadow-lg shadow-red-600/20 active:scale-95 transition"
                >
                  <ListPlus className="w-4 h-4 stroke-[2.5]" />
                  <span>Escolher Músicas da Biblioteca</span>
                </button>
              </div>
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                modifiers={[restrictToVerticalAxis]}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={items.map((it) => it.uid)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-2">
                    {items.map((it, index) => (
                      <SortableRehearsalRow
                        key={it.uid}
                        item={it}
                        index={index}
                        onUpdateFocus={handleUpdateFocus}
                        onRemove={handleRemove}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            )}
          </div>

          {/* Ações */}
          <div className="pt-4 border-t border-zinc-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded-lg text-sm font-bold"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-sm font-black uppercase flex items-center gap-1.5 shadow-lg shadow-red-600/20 active:scale-95 transition"
            >
              <Save className="w-4 h-4" /> Salvar Ensaio
            </button>
          </div>
        </form>
      </div>

      <SongMultiPickerModal
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        allSongs={allSongs}
        existingSongIds={items.map((it) => it.song_id)}
        onAddSongs={handleAddMultipleSongs}
      />
    </div>
  );
};
