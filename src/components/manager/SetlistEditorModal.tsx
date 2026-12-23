import React, { useState, useEffect } from 'react';
import {
  X,
  Save,
  ListMusic,
  Plus,
  GripVertical,
  Trash2,
  Clock,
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
  createSetlist,
  updateSetlist,
  getSetlistFullData,
  saveSetlistItems
} from '../../db/database';
import { SongMultiPickerModal } from './SongMultiPickerModal';
import type { Setlist, Song } from '../../types';

interface SetlistEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  setlistToEdit?: Setlist | null;
  setlistToDuplicate?: Setlist | null;
  onSaved: () => void;
}

interface SetlistItemDraft {
  uid: string;
  song_id: string;
  song: Song;
  position: number;
  set_block: string;
  override_key: string;
  specific_note: string;
}

const SET_BLOCKS = ['Abertura', 'Set 1', 'Set 2', 'Set 3', 'Bis', 'Encore'];

const createDraftUid = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

interface SortableSetlistRowProps {
  item: SetlistItemDraft;
  index: number;
  onUpdateItem: (
    uid: string,
    field: 'set_block' | 'override_key' | 'specific_note',
    value: string
  ) => void;
  onRemove: (uid: string) => void;
}

const SortableSetlistRow: React.FC<SortableSetlistRowProps> = ({
  item,
  index,
  onUpdateItem,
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
      {/* Alça de Arraste, Posição e Identificação */}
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
          <h4 className="font-bold text-sm text-white truncate">
            {item.song.title}
          </h4>
          <p className="text-xs text-zinc-400 truncate">
            {item.song.artist} • Tom original: {item.song.key}
          </p>
        </div>
      </div>

      {/* Configurações específicas da faixa no show */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Bloco */}
        <select
          value={item.set_block}
          onChange={(e) => onUpdateItem(item.uid, 'set_block', e.target.value)}
          className="px-2.5 py-1.5 rounded bg-black border border-zinc-700 text-xs text-red-500 font-bold focus:outline-none focus:border-red-500"
        >
          {SET_BLOCKS.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>

        {/* Override Key */}
        <input
          type="text"
          value={item.override_key}
          onChange={(e) => onUpdateItem(item.uid, 'override_key', e.target.value)}
          placeholder="Tom (+/-)"
          className="w-16 px-2 py-1.5 rounded bg-black border border-zinc-700 text-xs text-red-400 font-mono text-center focus:outline-none focus:border-red-500"
          title="Tom específico para este show (deixe em branco para tom original)"
        />

        {/* Specific Note (Cue) */}
        <input
          type="text"
          value={item.specific_note}
          onChange={(e) => onUpdateItem(item.uid, 'specific_note', e.target.value)}
          placeholder="Nota de transição..."
          className="flex-1 sm:w-44 px-2 py-1.5 rounded bg-black border border-zinc-700 text-xs text-zinc-200 focus:outline-none focus:border-red-500"
          title="Indicação para o palco (ex: sem intervalo, virada de bateria)"
        />

        {/* Remover */}
        <button
          type="button"
          onClick={() => onRemove(item.uid)}
          className="p-1.5 text-zinc-500 hover:text-red-400 rounded transition"
          title="Remover do setlist"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export const SetlistEditorModal: React.FC<SetlistEditorModalProps> = ({
  isOpen,
  onClose,
  setlistToEdit,
  setlistToDuplicate,
  onSaved
}) => {
  const [title, setTitle] = useState('');
  const [venue, setVenue] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [items, setItems] = useState<SetlistItemDraft[]>([]);
  const [allSongs, setAllSongs] = useState<Song[]>([]);
  const [selectedSongToAdd, setSelectedSongToAdd] = useState<string>('');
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

      if (setlistToEdit) {
        setTitle(setlistToEdit.title);
        setVenue(setlistToEdit.venue || '');
        setEventDate(setlistToEdit.event_date || '');

        const fullItems = await getSetlistFullData(setlistToEdit.id);
        setItems(
          fullItems.map((fi, idx) => ({
            uid: fi.item.id || createDraftUid(),
            song_id: fi.song.id,
            song: fi.song,
            position: idx + 1,
            set_block: fi.item.set_block || 'Set 1',
            override_key: fi.item.override_key || '',
            specific_note: fi.item.specific_note || ''
          }))
        );
      } else if (setlistToDuplicate) {
        setTitle(`${setlistToDuplicate.title} (Cópia)`);
        setVenue(setlistToDuplicate.venue || '');
        setEventDate(new Date().toISOString().split('T')[0]);

        const fullItems = await getSetlistFullData(setlistToDuplicate.id);
        setItems(
          fullItems.map((fi, idx) => ({
            uid: createDraftUid(),
            song_id: fi.song.id,
            song: fi.song,
            position: idx + 1,
            set_block: fi.item.set_block || 'Set 1',
            override_key: fi.item.override_key || '',
            specific_note: fi.item.specific_note || ''
          }))
        );
      } else {
        setTitle('Novo Show');
        setVenue('');
        setEventDate(new Date().toISOString().split('T')[0]);
        setItems([]);
      }
    };

    if (isOpen) {
      loadAll();
    }
  }, [isOpen, setlistToEdit, setlistToDuplicate]);

  if (!isOpen) return null;

  // Duração total estimada
  const totalSeconds = items.reduce((acc, it) => acc + (it.song.duration_sec || 0), 0);
  const totalMin = Math.floor(totalSeconds / 60);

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
        set_block: 'Set 1',
        override_key: '',
        specific_note: ''
      }
    ]);
  };

  const handleAddMultipleSongs = (selectedSongs: Song[], targetBlock: string) => {
    setItems((prev) => {
      let currentPos = prev.length;
      const newItems: SetlistItemDraft[] = selectedSongs.map((song) => {
        currentPos += 1;
        return {
          uid: createDraftUid(),
          song_id: song.id,
          song,
          position: currentPos,
          set_block: targetBlock || 'Set 1',
          override_key: '',
          specific_note: ''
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

  const handleRemove = (uid: string) => {
    setItems((prev) =>
      prev.filter((it) => it.uid !== uid).map((it, idx) => ({ ...it, position: idx + 1 }))
    );
  };

  const handleUpdateItem = (
    uid: string,
    field: 'set_block' | 'override_key' | 'specific_note',
    value: string
  ) => {
    setItems((prev) =>
      prev.map((it) => (it.uid === uid ? { ...it, [field]: value } : it))
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    let targetSetlistId = setlistToEdit?.id;

    if (targetSetlistId) {
      await updateSetlist(targetSetlistId, {
        title: title.trim(),
        venue: venue.trim(),
        event_date: eventDate || null
      });
    } else {
      targetSetlistId = await createSetlist({
        band_id: 'b001-rock-band',
        title: title.trim(),
        venue: venue.trim(),
        event_date: eventDate || null,
        is_active: false
      });
    }

    // Salva itens do setlist
    await saveSetlistItems(
      targetSetlistId,
      items.map((it) => ({
        song_id: it.song_id,
        position: it.position,
        set_block: it.set_block,
        override_key: it.override_key || null,
        specific_note: it.specific_note || ''
      }))
    );

    onSaved();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div className="fixed inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full max-w-5xl bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl z-10 flex flex-col max-h-[92vh] overflow-hidden text-white">
        {/* Topo do Modal */}
        <div className="flex items-center justify-between p-4 border-b border-zinc-800 bg-zinc-900/40">
          <div className="flex items-center gap-2">
            <ListMusic className="w-5 h-5 text-red-500" />
            <h2 className="text-lg font-black uppercase tracking-wide">
              {setlistToEdit
                ? 'Editar Repertório / Ordem do Show'
                : setlistToDuplicate
                ? 'Copiar Repertório para Novo Show'
                : 'Novo Repertório para o Show'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white rounded-lg active:bg-zinc-800"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Formulário */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Metadados do Show */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                Nome do Repertório *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="ex: Rock Fest 2026"
                required
                className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white focus:outline-none focus:border-red-500 text-sm font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                Local do Show (Venue)
              </label>
              <input
                type="text"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="ex: Galpão Rock Club"
                className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white focus:outline-none focus:border-red-500 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                Data do Show
              </label>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white focus:outline-none focus:border-red-500 text-sm font-mono"
              />
            </div>
          </div>

          {/* Barra de Resumo e Adição de Músicas */}
          <div className="p-3 bg-zinc-900/60 border border-zinc-800 rounded-xl flex flex-col sm:flex-row justify-between items-center gap-3">
            <div className="flex items-center gap-4 text-xs font-mono">
              <div>
                <span className="text-zinc-500">MÚSICAS:</span>{' '}
                <strong className="text-red-500 text-sm">{items.length}</strong>
              </div>
              <div className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-zinc-400" />
                <span className="text-zinc-500">TEMPO TOTAL:</span>{' '}
                <strong className="text-cyan-400 text-sm">{totalMin} min</strong>
              </div>
            </div>

            {/* Seletor para adicionar música */}
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setIsPickerOpen(true)}
                className="flex-1 sm:flex-initial px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-black uppercase text-xs rounded-lg flex items-center justify-center gap-1.5 shadow-lg shadow-red-600/20 active:scale-95 transition"
              >
                <ListPlus className="w-4 h-4 stroke-[2.5]" />
                <span>Selecionar Músicas (+ Múltiplas)</span>
              </button>

              {/* Seletor rápido individual opcional */}
              <div className="hidden md:flex items-center gap-1">
                <select
                  value={selectedSongToAdd}
                  onChange={(e) => setSelectedSongToAdd(e.target.value)}
                  className="max-w-[160px] px-2.5 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-xs text-white focus:outline-none focus:border-red-500 truncate"
                  title="Adicionar música individual"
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
                  title="Adicionar individualmente"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Lista de Músicas Ordenadas do Setlist */}
          <div className="space-y-2">
            {items.length > 1 && (
              <p className="text-[11px] text-zinc-500 flex items-center gap-1.5 px-1">
                <GripVertical className="w-3.5 h-3.5 text-zinc-400" />
                Arraste pelo ícone à esquerda para mudar a ordem das músicas.
              </p>
            )}

            {items.length === 0 ? (
              <div className="py-12 px-4 text-center text-zinc-400 font-mono text-sm border border-dashed border-zinc-800 rounded-xl flex flex-col items-center justify-center gap-3">
                <p>Nenhuma música neste repertório ainda.</p>
                <button
                  type="button"
                  onClick={() => setIsPickerOpen(true)}
                  className="px-5 py-2.5 bg-red-600 hover:bg-red-500 text-white font-black uppercase text-xs rounded-lg flex items-center gap-2 shadow-lg shadow-red-600/20 active:scale-95 transition"
                >
                  <ListPlus className="w-4 h-4 stroke-[2.5]" />
                  <span>Selecionar Músicas da Biblioteca</span>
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
                      <SortableSetlistRow
                        key={it.uid}
                        item={it}
                        index={index}
                        onUpdateItem={handleUpdateItem}
                        onRemove={handleRemove}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            )}
          </div>

          {/* Botões de Ação */}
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
              <Save className="w-4 h-4" /> Salvar Repertório
            </button>
          </div>
        </form>
      </div>

      {/* Modal de Seleção Múltipla de Músicas */}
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
