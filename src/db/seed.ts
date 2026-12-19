import { db } from './database';
import type { Band } from '../types';

const SEEDED_KEY = 'delta_brothers_db_initialized_v2';
const DEMO_CLEANUP_KEY = 'delta_brothers_demo_setlist_cleaned_v1';
const DEMO_SETLIST_ID = 's001-tour-setlist';

export async function seedDatabaseIfNeeded() {
  // 1. Limpeza única do antigo repertório de demonstração ("Delta Brothers Live Tour 2026")
  // em dispositivos que fizeram primeiro login antes desta atualização
  if (typeof window === 'undefined' || localStorage.getItem(DEMO_CLEANUP_KEY) !== 'true') {
    try {
      const existingDemo = await db.setlists.get(DEMO_SETLIST_ID);
      if (existingDemo) {
        await db.transaction('rw', [db.setlists, db.setlist_items], async () => {
          await db.setlist_items.where('setlist_id').equals(DEMO_SETLIST_ID).delete();
          await db.setlists.delete(DEMO_SETLIST_ID);
        });
      }
      if (typeof window !== 'undefined') {
        localStorage.setItem(DEMO_CLEANUP_KEY, 'true');
      }
    } catch (err) {
      console.warn('Aviso ao limpar repertório padrão antigo:', err);
    }
  }

  // 2. Se já foi inicializado anteriormente no navegador, não executa novamente
  if (typeof window !== 'undefined' && localStorage.getItem(SEEDED_KEY) === 'true') {
    return;
  }

  // 3. Garante apenas o registro base da banda Delta Brothers (sem repertório ou músicas fictícias)
  const bandCount = await db.bands.count();
  if (bandCount === 0) {
    const band: Band = {
      id: 'b001-rock-band',
      name: 'Delta Brothers',
      created_at: new Date().toISOString()
    };
    await db.bands.put(band);
  }

  if (typeof window !== 'undefined') {
    localStorage.setItem(SEEDED_KEY, 'true');
  }
}
