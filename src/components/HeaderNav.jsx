import React, { useRef, useState } from 'react';
import { 
  FileDown, 
  FileUp, 
  Printer, 
  Dices, 
  RotateCcw, 
  BookOpen, 
  Flame, 
  ShieldAlert,
  Save,
  Palette,
  X,
  Image as ImageIcon,
  Trash2
} from 'lucide-react';

const THEME_PRESETS = [
  { id: 'caos', name: 'Caos (Roxo)', primary: '#8b5cf6', secondary: '#6366f1' },
  { id: 'sangue', name: 'Sangue (Carmesim)', primary: '#dc2626', secondary: '#991b1b' },
  { id: 'eter', name: 'Éter (Ciano)', primary: '#06b6d4', secondary: '#0284c7' },
  { id: 'solar', name: 'Solar (Dourado)', primary: '#f59e0b', secondary: '#d97706' },
  { id: 'mantra', name: 'Mantra (Esmeralda)', primary: '#10b981', secondary: '#059669' },
  { id: 'obsidiana', name: 'Obsidiana (Monocromático)', primary: '#94a3b8', secondary: '#475569' }
];

export default function HeaderNav({
  character,
  user,
  activeView,
  onChangeView,
  onOpenAuth,
  onLogout,
  onReset,
  onImport,
  onExport,
  onPrint,
  onToggleDiceDrawer,
  onOpenApostaModal,
  onOpenRulesModal,
  diceHistoryCount = 0,
  isDirty = false,
  uiTheme,
  onUpdateUiTheme
}) {
  const fileInputRef = useRef(null);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const parsed = JSON.parse(event.target.result);
          onImport(parsed);
        } catch (err) {
          alert('Erro ao importar JSON. Verifique se o arquivo é válido.');
        }
      };
      reader.readAsText(file);
    }
    // reset input value so re-importing works
    e.target.value = '';
  };

  return (
    <>
    <header className="no-print sticky top-0 z-40 bg-[#0f0e15]/90 backdrop-blur-md border-b theme-accent-border px-4 py-3 shadow-xl">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Brand / Logo */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-black border theme-accent-border flex items-center justify-center shadow-lg" style={{ boxShadow: '0 0 14px var(--accent-glow)' }}>
            <Flame className="w-5 h-5 animate-pulse theme-accent-text" />
          </div>
          <div>
            <h1 className="font-cinzel text-lg md:text-xl font-bold tracking-widest text-white">
              MITOS DO CAOS
            </h1>
            <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
              <span>PLAYTEST FAST</span>
              <span>•</span>
              <span className="flex items-center gap-1 text-emerald-400">
                <Save className="w-3 h-3" /> Salvo no Navegador
              </span>
            </div>
          </div>
        </div>

        {/* Abas Fichas / Campanhas */}
        <div className="flex items-center bg-black/70 p-1 rounded-xl border theme-accent-border">
          <button
            onClick={() => onChangeView('fichas')}
            className={`px-3 py-1 rounded-lg text-xs font-cinzel font-bold transition-all ${
              activeView === 'fichas' || activeView === 'ficha'
                ? 'theme-accent-btn text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Fichas
          </button>
          <button
            onClick={() => onChangeView('campanha')}
            className={`px-3 py-1 rounded-lg text-xs font-cinzel font-bold transition-all ${
              activeView === 'campanha'
                ? 'theme-accent-btn text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Campanhas
          </button>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center flex-wrap gap-2">
          {/* Aposta com o Caos */}
          <button
            onClick={onOpenApostaModal}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-red-950/80 to-purple-950/80 hover:from-red-900 hover:to-purple-900 border border-red-500/40 text-red-200 text-xs font-semibold shadow-md transition-all hover:scale-105 active:scale-95"
            title="Apostar 1 Ponto de Caos (8D8 contra 8D8 da Entidade)"
          >
            <ShieldAlert className="w-4 h-4 text-red-400" />
            <span className="hidden sm:inline">Apostar com o Caos</span>
            <span className="bg-red-500/20 text-red-300 px-1.5 py-0.5 rounded text-[10px] font-mono">
              {character?.pontosCaos ?? 1} PC
            </span>
          </button>

          {/* Aparência / Tema */}
          {uiTheme && onUpdateUiTheme && (
            <button
              onClick={() => setIsThemeModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181622] hover:bg-white/10 border theme-accent-border text-slate-200 text-xs font-medium transition-all"
              title="Customizar Aparência / Tema"
            >
              <Palette className="w-4 h-4 theme-accent-text" />
              <span className="hidden md:inline">Tema</span>
            </button>
          )}

          {/* Regras Rápidas */}
          <button
            onClick={onOpenRulesModal}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181622] hover:bg-purple-950/50 border border-purple-500/30 text-purple-200 text-xs font-medium transition-all"
            title="Tabelas de Mantra/Karma e Regras"
          >
            <BookOpen className="w-4 h-4 text-purple-400" />
            <span className="hidden md:inline">Regras</span>
          </button>

          {/* Imprimir, Exportar, Importar e Nova — apenas com ficha aberta */}
          {activeView === 'ficha' && (
            <>
              {/* Imprimir / Salvar PDF */}
              <button
                onClick={onPrint}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181622] hover:bg-purple-950/50 border border-purple-500/30 text-slate-200 text-xs font-medium transition-all"
                title="Imprimir ou Salvar em PDF"
              >
                <Printer className="w-4 h-4 text-slate-300" />
                <span className="hidden lg:inline">PDF / Imprimir</span>
              </button>

              {/* Exportar JSON */}
              <button
                onClick={onExport}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181622] hover:bg-purple-950/50 border border-purple-500/30 text-slate-200 text-xs font-medium transition-all"
                title="Exportar dados da ficha em formato .json"
              >
                <FileDown className="w-4 h-4 text-cyan-400" />
                <span className="hidden sm:inline">Exportar</span>
              </button>

              {/* Importar JSON */}
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept=".json"
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181622] hover:bg-purple-950/50 border border-purple-500/30 text-slate-200 text-xs font-medium transition-all"
                title="Importar ficha existente de um arquivo .json"
              >
                <FileUp className="w-4 h-4 text-emerald-400" />
                <span className="hidden sm:inline">Importar</span>
              </button>

              {/* Nova Ficha */}
              <button
                onClick={onReset}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#181622] hover:bg-red-950/40 border border-red-500/20 text-red-300 text-xs font-medium transition-all"
                title="Limpar e criar nova ficha"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Nova</span>
              </button>
            </>
          )}

          {/* Toggle Dice Roller Sidebar */}
          <button
            onClick={onToggleDiceDrawer}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg theme-accent-btn text-white text-xs font-semibold transition-all hover:scale-105 active:scale-95 ml-1"
          >
            <Dices className="w-4 h-4" />
            <span>Dados</span>
            {diceHistoryCount > 0 && (
              <span className="bg-black/50 text-white text-[10px] font-mono px-1.5 py-0.2 rounded-full border border-white/25">
                {diceHistoryCount}
              </span>
            )}
          </button>

          {user ? (
          <button
            onClick={onLogout}
            className="px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-red-950/50 border border-neutral-700 text-slate-300 text-xs"
            title={`Logado como ${user.email} (Clique para sair)`}
          >
            Sair
          </button>
        ) : (
          <button
            onClick={onOpenAuth}
            className="px-3 py-1.5 rounded-lg bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-500/40 text-emerald-200 text-xs font-semibold"
          >
            Entrar
          </button>
        )}
        </div>
      </div>
    </header>

    {/* Modal Aparência / Tema */}
    {isThemeModalOpen && uiTheme && onUpdateUiTheme && (
      <div className="no-print fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div className="bg-[#12101b] border theme-accent-border rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
            <h3 className="font-cinzel font-bold text-base text-white flex items-center gap-2">
              <Palette className="w-5 h-5 theme-accent-text" /> Aparência & Tema
            </h3>
            <button onClick={() => setIsThemeModalOpen(false)} className="p-1 text-slate-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Predefinições de Cor */}
          <div className="space-y-2">
            <label className="text-[11px] font-cinzel text-slate-300 uppercase block">Predefinições de Cor</label>
            <div className="grid grid-cols-2 gap-2">
              {THEME_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onUpdateUiTheme({
                    ...uiTheme,
                    presetId: preset.id,
                    primary: preset.primary,
                    secondary: preset.secondary
                  })}
                  className={`flex items-center gap-2 p-2 rounded-xl border text-left text-xs transition-all ${
                    uiTheme.presetId === preset.id
                      ? 'bg-white/10 border-white/50 text-white font-bold'
                      : 'bg-black/60 border-neutral-800 text-slate-300 hover:border-neutral-600'
                  }`}
                >
                  <span className="w-4 h-4 rounded-full flex-shrink-0 border border-white/30" style={{ background: `linear-gradient(135deg, ${preset.primary}, ${preset.secondary})` }} />
                  <span className="truncate">{preset.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Cor Livre */}
          <div className="flex items-center justify-between bg-black/60 border border-neutral-800 rounded-xl p-3">
            <span className="text-xs text-slate-300 font-medium">Cor Personalizada (Livre)</span>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-slate-400">{uiTheme.primary}</span>
              <input
                type="color"
                value={uiTheme.primary}
                onChange={(e) => onUpdateUiTheme({
                  ...uiTheme,
                  presetId: 'custom',
                  primary: e.target.value,
                  secondary: e.target.value
                })}
                className="w-8 h-7 rounded cursor-pointer bg-transparent border-0"
              />
            </div>
          </div>

          {/* Imagem de Fundo (Wallpaper) */}
          <div className="space-y-2 bg-black/60 border border-neutral-800 rounded-xl p-3">
            <label className="text-[11px] font-cinzel text-slate-300 uppercase flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 theme-accent-text" /> Imagem de Fundo (Wallpaper)
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={uiTheme.wallpaperUrl || ''}
                onChange={(e) => onUpdateUiTheme({ ...uiTheme, wallpaperUrl: e.target.value })}
                placeholder="Cole a URL da imagem..."
                className="flex-1 bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none"
              />
              {uiTheme.wallpaperUrl && (
                <button
                  type="button"
                  onClick={() => onUpdateUiTheme({ ...uiTheme, wallpaperUrl: '' })}
                  className="px-2.5 py-1.5 rounded-lg bg-red-950/70 hover:bg-red-900 text-red-200 text-xs flex items-center gap-1"
                  title="Remover imagem de fundo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-slate-400">Escurecimento: {Math.round((uiTheme.wallpaperOpacity ?? 0.78) * 100)}%</span>
              <input
                type="range"
                min="0.2"
                max="0.95"
                step="0.05"
                value={uiTheme.wallpaperOpacity ?? 0.78}
                onChange={(e) => onUpdateUiTheme({ ...uiTheme, wallpaperOpacity: parseFloat(e.target.value) })}
                className="w-36 accent-purple-500 cursor-pointer"
              />
            </div>
          </div>

          {/* Estilo dos Cartões */}
          <div className="space-y-2">
            <label className="text-[11px] font-cinzel text-slate-300 uppercase block">Estilo dos Cartões</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdateUiTheme({ ...uiTheme, cardStyle: 'solid' })}
                className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                  uiTheme.cardStyle !== 'glass'
                    ? 'theme-accent-btn text-white border-transparent'
                    : 'bg-black/60 border-neutral-800 text-slate-300'
                }`}
              >
                Sólido Escuro
              </button>
              <button
                type="button"
                onClick={() => onUpdateUiTheme({ ...uiTheme, cardStyle: 'glass' })}
                className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                  uiTheme.cardStyle === 'glass'
                    ? 'theme-accent-btn text-white border-transparent'
                    : 'bg-black/60 border-neutral-800 text-slate-300'
                }`}
              >
                Vidro Translúcido
              </button>
            </div>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
