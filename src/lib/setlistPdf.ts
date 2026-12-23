import type { ActiveStageSong, Setlist } from '../types';

export type SetlistPdfMode = 'stage' | 'complete';

interface LoadedLogo {
  dataUrl: string;
  width: number;
  height: number;
}

const BRAND_RED: [number, number, number] = [206, 20, 30];
const DARK_INK: [number, number, number] = [18, 18, 22];
const MUTED_INK: [number, number, number] = [100, 100, 110];

function slugifyFilename(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'repertorio';
}

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '--:--';
  const min = Math.floor(seconds / 60);
  const sec = seconds % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

function formatDateBr(isoDate?: string | null): string {
  if (!isoDate) return 'Data a definir';
  try {
    return new Date(`${isoDate}T00:00:00`).toLocaleDateString('pt-BR');
  } catch {
    return isoDate;
  }
}

async function loadBrandLogoForPdf(): Promise<LoadedLogo | null> {
  try {
    const res = await fetch('/logo-light.png');
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });

    const dims = await new Promise<{ width: number; height: number }>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth || 700, height: img.naturalHeight || 420 });
      img.onerror = () => resolve({ width: 700, height: 420 });
      img.src = dataUrl;
    });

    return { dataUrl, ...dims };
  } catch {
    return null;
  }
}

export async function exportSetlistToPdf(
  setlist: Setlist,
  songs: ActiveStageSong[],
  mode: SetlistPdfMode
): Promise<void> {
  const [{ jsPDF }, autoTableMod] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable')
  ]);
  const autoTable = autoTableMod.default;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  const totalSec = songs.reduce((acc, s) => acc + (s.song.duration_sec || 0), 0);
  const totalMin = Math.floor(totalSec / 60);
  const dateLabel = formatDateBr(setlist.event_date);
  const logo = await loadBrandLogoForPdf();

  // ============================================================================
  // CABEÇALHO PRINCIPAL (COMUM AOS 2 FORMATOS)
  // ============================================================================
  const drawHeader = (subtitle: string): number => {
    let textStartX = marginX;
    if (logo) {
      const logoH = 16;
      const logoW = (logo.width / logo.height) * logoH;
      doc.addImage(logo.dataUrl, 'PNG', marginX, 11, logoW, logoH);
      textStartX = marginX + logoW + 6;
    }

    // Título do Show
    doc.setTextColor(...DARK_INK);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    const maxTitleW = pageWidth - marginX - textStartX;
    const titleLines = doc.splitTextToSize(setlist.title.toUpperCase(), maxTitleW);
    doc.text(titleLines[0] || setlist.title.toUpperCase(), textStartX, 17);

    // Subtítulo e Metadados
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...BRAND_RED);
    doc.text(subtitle.toUpperCase(), textStartX, 22);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED_INK);
    const metaParts = [
      setlist.venue ? `Local: ${setlist.venue}` : null,
      `Data: ${dateLabel}`,
      `${songs.length} música${songs.length === 1 ? '' : 's'}`,
      totalMin > 0 ? `~${totalMin} min` : null
    ].filter(Boolean);
    doc.text(metaParts.join('  •  '), textStartX, 27);

    // Linha divisória vermelha Delta Brothers
    doc.setDrawColor(...BRAND_RED);
    doc.setLineWidth(0.9);
    doc.line(marginX, 31, pageWidth - marginX, 31);

    return 37;
  };

  const drawContinuationHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED_INK);
    doc.text(`DELTA BROTHERS  •  ${setlist.title.toUpperCase()}`, marginX, 12);
    doc.setDrawColor(...BRAND_RED);
    doc.setLineWidth(0.5);
    doc.line(marginX, 14.5, pageWidth - marginX, 14.5);
    return 20;
  };

  if (mode === 'stage') {
    // ==========================================================================
    // FORMATO 1: FOLHA DE PALCO (CHÃO / IMPRESSÃO EM FONTE GIGANTE)
    // ==========================================================================
    let y = drawHeader('Folha de Palco — Ordem do Show');
    let currentBlock = '';

    // Ajusta levemente a densidade para repertórios muito longos ficarem confortáveis
    const isDense = songs.length > 26;
    const titleFontSize = isDense ? 15.5 : 18.5;
    const rowMinHeight = isDense ? 10.5 : 13;

    songs.forEach((entry, idx) => {
      const blockName = (entry.item.set_block || 'Set 1').trim();
      const noteText = (entry.item.specific_note || '').trim();

      // Calcula altura necessária para este item (+ cabeçalho de bloco se mudou)
      const needsBlockHeader = blockName.toLowerCase() !== currentBlock.toLowerCase();
      const blockHeaderH = needsBlockHeader ? (idx === 0 ? 9 : 12) : 0;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(titleFontSize);
      const titleMaxW = contentWidth - 38;
      const wrappedTitle: string[] = doc.splitTextToSize(entry.song.title.toUpperCase(), titleMaxW);
      const titleH = wrappedTitle.length * (isDense ? 6.2 : 7.2);
      const noteH = noteText ? 5.2 : 0;
      const itemH = Math.max(rowMinHeight, titleH + noteH + 3.5);

      if (y + blockHeaderH + itemH > pageHeight - 16) {
        doc.addPage();
        y = drawContinuationHeader();
      }

      // Faixa preta de bloco (ABERTURA / SET 1 / SET 2 / BIS)
      if (needsBlockHeader) {
        if (idx > 0) y += 2.5;
        doc.setFillColor(...DARK_INK);
        doc.roundedRect(marginX, y, contentWidth, 7.2, 1.5, 1.5, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(255, 255, 255);
        doc.text(blockName.toUpperCase(), marginX + 3, y + 5.1);
        y += 10.2;
        currentBlock = blockName;
      }

      // Número da faixa
      const numStr = String(idx + 1).padStart(2, '0');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isDense ? 13 : 15);
      doc.setTextColor(...BRAND_RED);
      doc.text(numStr, marginX + 1, y + (isDense ? 5.5 : 6.4));

      // Título gigante da música
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(titleFontSize);
      doc.setTextColor(...DARK_INK);
      doc.text(wrappedTitle, marginX + 12, y + (isDense ? 5.6 : 6.5));

      // Badge de Tom à direita (alto contraste)
      const keyLabel = (entry.effectiveKey || entry.song.key || '-').toUpperCase();
      const badgeW = Math.max(16, doc.getTextWidth(keyLabel) * 0.65 + 7);
      const badgeX = pageWidth - marginX - badgeW;
      doc.setDrawColor(...DARK_INK);
      doc.setFillColor(245, 245, 247);
      doc.setLineWidth(0.5);
      doc.roundedRect(badgeX, y + 0.3, badgeW, isDense ? 7.2 : 8.2, 1.5, 1.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isDense ? 11.5 : 13);
      doc.setTextColor(...DARK_INK);
      doc.text(keyLabel, badgeX + badgeW / 2, y + (isDense ? 5.3 : 6.1), { align: 'center' });

      // Nota de transição (se houver)
      if (noteText) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(9.5);
        doc.setTextColor(...BRAND_RED);
        const noteY = y + titleH + 2.6;
        const wrappedNote = doc.splitTextToSize(`* ${noteText}`, titleMaxW);
        doc.text(wrappedNote[0] || `* ${noteText}`, marginX + 12, noteY);
      }

      // Linha separadora bem suave entre músicas
      const nextY = y + itemH;
      doc.setDrawColor(228, 228, 232);
      doc.setLineWidth(0.25);
      doc.line(marginX, nextY - 1, pageWidth - marginX, nextY - 1);

      y = nextY;
    });
  } else {
    // ==========================================================================
    // FORMATO 2: FICHA TÉCNICA COMPLETA (BANDA / TÉCNICO DE SOM / WHATSAPP)
    // ==========================================================================
    const startY = drawHeader('Ficha Técnica Completa do Repertório');

    const rows = songs.map((entry, idx) => {
      const hasOverride =
        Boolean(entry.item.override_key) && entry.item.override_key !== entry.song.key;
      const keyDisplay = hasOverride
        ? `${entry.effectiveKey} (orig. ${entry.song.key})`
        : entry.effectiveKey || entry.song.key || '-';

      return [
        String(idx + 1).padStart(2, '0'),
        entry.item.set_block || 'Set 1',
        entry.song.title,
        entry.song.artist,
        keyDisplay,
        entry.song.bpm > 0 ? String(entry.song.bpm) : '-',
        formatDuration(entry.song.duration_sec),
        entry.item.specific_note || ''
      ];
    });

    autoTable(doc, {
      startY,
      margin: { left: marginX, right: marginX, bottom: 16 },
      head: [['#', 'Bloco', 'Música', 'Artista', 'Tom', 'BPM', 'Tempo', 'Nota / Transição']],
      body: rows,
      theme: 'striped',
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        cellPadding: 2.3,
        textColor: DARK_INK,
        lineColor: [230, 230, 235],
        lineWidth: 0.2,
        valign: 'middle'
      },
      headStyles: {
        fillColor: DARK_INK,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.5
      },
      alternateRowStyles: {
        fillColor: [248, 248, 250]
      },
      columnStyles: {
        0: { halign: 'center', fontStyle: 'bold', cellWidth: 9 },
        1: { fontStyle: 'bold', cellWidth: 19 },
        2: { fontStyle: 'bold', cellWidth: 42 },
        3: { cellWidth: 30, textColor: MUTED_INK },
        4: { halign: 'center', fontStyle: 'bold', textColor: BRAND_RED, cellWidth: 18 },
        5: { halign: 'center', cellWidth: 12 },
        6: { halign: 'center', cellWidth: 13 },
        7: { cellWidth: 'auto', fontStyle: 'italic' }
      }
    });

    // Resumo por bloco ao final da tabela
    const blockStats = new Map<string, { count: number; sec: number }>();
    for (const entry of songs) {
      const blk = entry.item.set_block || 'Set 1';
      const cur = blockStats.get(blk) || { count: 0, sec: 0 };
      cur.count += 1;
      cur.sec += entry.song.duration_sec || 0;
      blockStats.set(blk, cur);
    }

    const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || startY + 20;
    if (blockStats.size > 0 && finalY + 18 < pageHeight - 12) {
      let summaryY = finalY + 8;
      doc.setFillColor(246, 246, 248);
      doc.setDrawColor(225, 225, 230);
      doc.roundedRect(marginX, summaryY, contentWidth, 12, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...BRAND_RED);
      doc.text('RESUMO POR BLOCO:', marginX + 3, summaryY + 4.8);

      const summaryText = Array.from(blockStats.entries())
        .map(([blk, st]) => `${blk}: ${st.count} mús. (~${Math.floor(st.sec / 60)} min)`)
        .join('   •   ');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...DARK_INK);
      doc.text(summaryText, marginX + 3, summaryY + 9.5, { maxWidth: contentWidth - 6 });
    }
  }

  // ============================================================================
  // RODAPÉ EM TODAS AS PÁGINAS
  // ============================================================================
  const totalPages = doc.getNumberOfPages();
  const generatedAt = new Date().toLocaleDateString('pt-BR');
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED_INK);
    const footerLeft =
      mode === 'stage'
        ? `Delta Brothers • Folha de Palco • ${setlist.title}`
        : `Delta Brothers • Ficha Técnica • Gerado em ${generatedAt}`;
    doc.text(footerLeft, marginX, pageHeight - 8);
    doc.text(`Página ${p} de ${totalPages}`, pageWidth - marginX, pageHeight - 8, {
      align: 'right'
    });
  }

  const suffix = mode === 'stage' ? 'palco' : 'completo';
  const fileName = `delta-brothers-${slugifyFilename(setlist.title)}-${suffix}.pdf`;
  doc.save(fileName);
}
