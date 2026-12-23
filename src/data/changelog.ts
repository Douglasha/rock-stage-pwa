export type ChangeCategory = 'feature' | 'visual' | 'fix';

export interface ChangelogItem {
  category: ChangeCategory;
  text: string;
}

export interface ReleaseNote {
  version: string;
  date: string;
  title: string;
  highlights: ChangelogItem[];
}

export const APP_VERSION = '1.7.0';

export const CHANGELOG: ReleaseNote[] = [
  {
    version: '1.7.0',
    date: '22/12/2026',
    title: 'Exportação de Repertórios em PDF (Palco e Ficha Técnica)',
    highlights: [
      {
        category: 'feature',
        text: 'Exportação de qualquer repertório em PDF (funciona até offline!) com o logotipo oficial da Delta Brothers no cabeçalho.'
      },
      {
        category: 'feature',
        text: 'Dois formatos prontos: Folha de Palco (fonte grande por blocos para imprimir e colar no chão) e Ficha Técnica Completa (tabela com bloco, artista, tom, BPM, duração, notas e resumo por bloco para enviar no WhatsApp ou ao técnico de som).'
      }
    ]
  },
  {
    version: '1.6.0',
    date: '22/12/2026',
    title: 'Duplicar Repertórios e Sessões de Ensaio',
    highlights: [
      {
        category: 'feature',
        text: 'Novo botão Copiar/Duplicar nos cards de Repertórios (Setlists) e de Sessões de Ensaio — abre o editor já preenchido com todas as músicas na mesma ordem, blocos, tons específicos e notas para agilizar novos shows.'
      }
    ]
  },
  {
    version: '1.5.1',
    date: '21/12/2026',
    title: 'Manutenção Automática do Banco (Supabase Keep-Alive)',
    highlights: [
      {
        category: 'fix',
        text: 'Adicionada rotina automática no GitHub Actions a cada 4 dias para manter o banco Supabase ativo e evitar pausa por inatividade entre ensaios.'
      }
    ]
  },
  {
    version: '1.5.0',
    date: '18/12/2026',
    title: 'Preferências, Tema Claro, Layout Desktop & Aba Sobre',
    highlights: [
      {
        category: 'feature',
        text: 'Nova aba Preferências: altere sua própria senha, escolha uma 2ª habilidade/instrumento na banda (incluindo Backing Vocal e Violão) e personalize o tema.'
      },
      {
        category: 'visual',
        text: 'Opção de Tema Claro (letras pretas sobre fundo branco, inclusive no Modo Palco) ao lado do Tema Escuro OLED padrão, salvo individualmente por integrante.'
      },
      {
        category: 'feature',
        text: 'Nova aba Sobre com versionamento SemVer, linha do tempo de melhorias e botão para verificar atualizações do PWA.'
      },
      {
        category: 'visual',
        text: 'Melhor aproveitamento da tela no computador com grids de até 4 colunas e modais de edição mais largos.'
      },
      {
        category: 'fix',
        text: 'Removida a aba "Cadastrar" do topo do login (mantendo "Crie sua conta aqui"), limpeza de placeholders e remoção do repertório fictício no primeiro acesso.'
      }
    ]
  },
  {
    version: '1.4.0',
    date: '17/12/2026',
    title: 'Identidade Visual Oficial Delta Brothers',
    highlights: [
      {
        category: 'visual',
        text: 'Logotipo oficial da banda aplicado nas telas do app e ícone PNG do símbolo "D" (palheta + chapéu) configurado para Android, iOS e navegador.'
      },
      {
        category: 'visual',
        text: 'Paleta de destaques da interface atualizada para o vermelho Delta Brothers.'
      }
    ]
  },
  {
    version: '1.3.0',
    date: '02/12/2026',
    title: 'Sala de Ensaio & Reordenação por Arraste',
    highlights: [
      {
        category: 'feature',
        text: 'Nova aba Ensaio com pautas, referências oficiais do YouTube/Cifras, combinados de guitarra e barras de desenvolvimento por integrante com selo de prontidão.'
      },
      {
        category: 'feature',
        text: 'Modo Treino em Casa com player do YouTube embutido, letra/cifra e metrônomo integrado no BPM da música.'
      },
      {
        category: 'feature',
        text: 'Reordenação de músicas por arraste e soltar (mouse e toque) ao editar repertórios e ensaios.'
      }
    ]
  },
  {
    version: '1.2.0',
    date: '23/10/2026',
    title: 'Seleção Múltipla, Palco Avulso & Rolagem',
    highlights: [
      {
        category: 'feature',
        text: 'Seleção múltipla de músicas para montar repertórios com mais agilidade.'
      },
      {
        category: 'feature',
        text: 'Modo Palco Avulso direto da biblioteca e Acesso Rápido protegido pela senha do integrante.'
      },
      {
        category: 'fix',
        text: 'Correção da rolagem vertical na biblioteca de músicas e na gaveta rápida do Modo Palco.'
      }
    ]
  },
  {
    version: '1.1.0',
    date: '09/09/2026',
    title: 'Sincronização em Nuvem & Gestão de Integrantes',
    highlights: [
      {
        category: 'feature',
        text: 'Sincronização completa via Supabase (músicas, repertórios, notas e perfis) mantendo operação 100% offline-first no palco via Dexie.js.'
      },
      {
        category: 'feature',
        text: 'Redefinição de senha dos integrantes pelo Administrador e Backup/Restauração em JSON.'
      }
    ]
  }
];
