import React, { useState, useEffect } from 'react';
import {
  Heart,
  Brain,
  Sparkles,
  Dices,
  Flame,
  X,
  ArrowLeft,
  ShieldAlert,
  Trophy,
  Skull,
  UserCheck,
  Swords,
  Plus,
  Trash2,
  ArrowUpDown,
  SkipForward,
  Users,
  Image as ImageIcon,
  Minimize2,
  Maximize2
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import sistemaData from '../data/sistema.json';
import {
  calculateMaxVida,
  calculateMaxEquilibrio,
  calculateMaxAkasha
} from '../utils/characterCalculations';
import GMScreen from './GMScreen';

const DEFAULT_COMBAT_STATE = { round: 1, activeIndex: 0, order: [] };

const normalizeCombatState = (raw) => {
  if (!raw || typeof raw !== 'object') return DEFAULT_COMBAT_STATE;
  const order = Array.isArray(raw.order) ? raw.order : [];
  const round = Math.max(1, Number(raw.round) || 1);
  const activeIndex = order.length > 0
    ? Math.max(0, Math.min(order.length - 1, Number(raw.activeIndex) || 0))
    : 0;
  return { round, activeIndex, order };
};

export default function CampaignRoom({
  campaign,
  user,
  character,
  onOpenMySheet,
  onLeaveCampaign
}) {
  const [members, setMembers] = useState([]);
  const [rolls, setRolls] = useState([]);
  const [chaosBets, setChaosBets] = useState([]);
  const [monsters, setMonsters] = useState([]);
  const [combatState, setCombatState] = useState(() => normalizeCombatState(campaign.combat_state));
  const [activeHandout, setActiveHandout] = useState(() => campaign.active_handout || null);
  const [isHandoutMinimized, setIsHandoutMinimized] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualInit, setManualInit] = useState(0);
  const [inspectedMember, setInspectedMember] = useState(null);

  const isGM = campaign.mestre_id === user?.id;

  // 1. Sincroniza automaticamente a ficha do jogador atual para a mesa
  useEffect(() => {
    if (!supabase || !campaign || !user || isGM) return;

    const timer = setTimeout(() => {
      supabase.from('campaign_members').upsert({
        campaign_id: campaign.id,
        user_id: user.id,
        role: 'jogador',
        character_data: character,
        updated_at: new Date().toISOString()
      }, { onConflict: 'campaign_id,user_id' });
    }, 600);

    return () => clearTimeout(timer);
  }, [character, campaign.id, user?.id, isGM]);

  // 2. Carrega e escuta em Tempo Real: Membros, Rolagens, Apostas com o Caos, Monstros e Combat State
  useEffect(() => {
    if (!supabase || !campaign) return;

    const loadAll = async () => {
      const [{ data: mData }, { data: rData }, { data: bData }, { data: monData }, { data: campData }] = await Promise.all([
        supabase.from('campaign_members').select('*').eq('campaign_id', campaign.id),
        supabase.from('campaign_rolls').select('*').eq('campaign_id', campaign.id).order('created_at', { ascending: false }).limit(50),
        supabase.from('chaos_bets').select('*').eq('campaign_id', campaign.id).order('created_at', { ascending: false }).limit(5),
        supabase.from('campaign_monsters').select('*').eq('campaign_id', campaign.id).order('created_at', { ascending: true }),
        supabase.from('campaigns').select('combat_state, active_handout').eq('id', campaign.id).single()
      ]);
      if (mData) setMembers(mData);
      if (rData) setRolls(rData);
      if (bData) setChaosBets(bData);
      if (monData) setMonsters(monData);
      if (campData) {
        setCombatState(normalizeCombatState(campData.combat_state));
        setActiveHandout(campData.active_handout || null);
      }
    };

    loadAll();

    const channel = supabase
      .channel(`room-${campaign.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'campaign_members', filter: `campaign_id=eq.${campaign.id}` }, loadAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'campaign_rolls', filter: `campaign_id=eq.${campaign.id}` }, loadAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chaos_bets', filter: `campaign_id=eq.${campaign.id}` }, loadAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'campaign_monsters', filter: `campaign_id=eq.${campaign.id}` }, loadAll)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'campaigns', filter: `id=eq.${campaign.id}` }, (payload) => {
        if (payload?.new) {
          if ('combat_state' in payload.new) {
            setCombatState(normalizeCombatState(payload.new.combat_state));
          }
          if ('active_handout' in payload.new) {
            setActiveHandout(payload.new.active_handout || null);
            setIsHandoutMinimized(false);
          }
        } else {
          loadAll();
        }
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [campaign.id]);

  // Filtra apenas os jogadores (exclui o Mestre dos cards de personagem)
  const playerMembers = members.filter(m => m.role !== 'mestre');

  // Criaturas visíveis na cena (visivel_jogadores === true)
  const visibleMonsters = monsters.filter(m => (m.visivel_jogadores === true || m.ficha_data?.visivel_jogadores === true));

  // Requisito 3: Jogadores veem todas as rolagens EXCETO as rolagens ocultas do Mestre
  const visibleRollsForPlayers = rolls.filter(r => !r.is_gm_roll || r.is_public);

  // Apostas pendentes e última aposta concluída
  const pendingBets = chaosBets.filter(b => b.status === 'pending');
  const latestBet = chaosBets[0] || null;

  // Controles de Iniciativa e Rodadas (Mestre)
  const saveCombatState = async (nextState) => {
    const normalized = normalizeCombatState(nextState);
    setCombatState(normalized);
    if (!supabase || !isGM) return;
    await supabase
      .from('campaigns')
      .update({ combat_state: normalized })
      .eq('id', campaign.id);
  };

  const handlePullFromScene = () => {
    const existingIds = new Set(combatState.order.map(c => c.id));
    const additions = [];

    playerMembers.forEach((m) => {
      const id = `player_${m.user_id || m.id}`;
      if (!existingIds.has(id)) {
        additions.push({
          id,
          nome: m.character_data?.nome || 'Jogador',
          tipo: 'jogador',
          iniciativa: 0
        });
      }
    });

    visibleMonsters.forEach((mon) => {
      const id = `monster_${mon.id}`;
      if (!existingIds.has(id)) {
        additions.push({
          id,
          nome: mon.nome || 'Criatura',
          tipo: 'monstro',
          iniciativa: 0
        });
      }
    });

    if (additions.length === 0) return;
    saveCombatState({
      ...combatState,
      order: [...combatState.order, ...additions]
    });
  };

  const handleAddManualCombatant = (e) => {
    e.preventDefault();
    if (!manualName.trim()) return;
    const newItem = {
      id: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nome: manualName.trim(),
      tipo: 'manual',
      iniciativa: Number(manualInit) || 0
    };
    setManualName('');
    setManualInit(0);
    saveCombatState({
      ...combatState,
      order: [...combatState.order, newItem]
    });
  };

  const handleUpdateInitValue = (id, val) => {
    const num = parseInt(val, 10);
    saveCombatState({
      ...combatState,
      order: combatState.order.map(c => c.id === id ? { ...c, iniciativa: Number.isNaN(num) ? 0 : num } : c)
    });
  };

  const handleRemoveCombatant = (id) => {
    const nextOrder = combatState.order.filter(c => c.id !== id);
    saveCombatState({
      ...combatState,
      order: nextOrder,
      activeIndex: nextOrder.length > 0 ? Math.min(combatState.activeIndex, nextOrder.length - 1) : 0
    });
  };

  const handleSortInitiative = () => {
    const sorted = [...combatState.order].sort((a, b) => (Number(b.iniciativa) || 0) - (Number(a.iniciativa) || 0));
    saveCombatState({
      ...combatState,
      activeIndex: 0,
      order: sorted
    });
  };

  const handleNextTurn = () => {
    if (combatState.order.length === 0) return;
    const isLast = combatState.activeIndex >= combatState.order.length - 1;
    saveCombatState({
      ...combatState,
      activeIndex: isLast ? 0 : combatState.activeIndex + 1,
      round: isLast ? combatState.round + 1 : combatState.round
    });
  };

  const handleAdjustRound = (delta) => {
    saveCombatState({
      ...combatState,
      round: Math.max(1, combatState.round + delta)
    });
  };

  const handleClearInitiative = () => {
    saveCombatState({ round: 1, activeIndex: 0, order: [] });
  };

  // Requisito 2: Clicar em si mesmo abre a própria ficha completa; clicar em outro abre o modal de Perícias
  const handleCardClick = (member) => {
    if (member.user_id === user?.id) {
      onOpenMySheet();
    } else {
      setInspectedMember(member);
    }
  };

  return (
    <div className="max-w-6xl mx-auto my-4 space-y-6">
      {/* Cabeçalho da Campanha */}
      <div className="bg-[#12101b] border border-purple-800/40 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xl">
        <div className="flex items-center gap-3">
          <button
            onClick={onLeaveCampaign}
            className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-slate-300"
            title="Voltar para lista de campanhas"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="font-cinzel text-lg font-bold text-white">{campaign.nome}</h2>
            <p className="text-xs text-slate-400 font-mono">
              Código de Convite: <strong className="text-purple-300 select-all">{campaign.codigo_convite}</strong>
            </p>
          </div>
        </div>

        {!isGM && (
          <button
            onClick={onOpenMySheet}
            className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-cinzel font-bold flex items-center gap-1.5 shadow-lg"
          >
            <UserCheck className="w-4 h-4" /> Abrir Minha Ficha Completa
          </button>
        )}
      </div>

      {/* =====================================================================
          RASTREADOR DE INICIATIVA E RODADAS EM TEMPO REAL (TODOS NA SALA)
          ===================================================================== */}
      {(combatState.order.length > 0 || isGM) && (
        <div className="bg-[#13101d] border-2 border-amber-500/40 rounded-2xl p-4 shadow-2xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-900/30 pb-3">
            <div className="flex items-center gap-2.5">
              <Swords className="w-5 h-5 text-amber-400" />
              <h3 className="font-cinzel text-sm sm:text-base font-bold text-amber-200 uppercase">
                Ordem de Iniciativa — Rodada {combatState.round}
              </h3>
            </div>

            {isGM && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center bg-black/70 border border-neutral-800 rounded-lg px-2 py-1 gap-1.5 text-xs font-mono">
                  <span className="text-slate-400">Rodada:</span>
                  <button
                    type="button"
                    onClick={() => handleAdjustRound(-1)}
                    className="px-1.5 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-white"
                  >
                    -1
                  </button>
                  <span className="text-amber-300 font-bold min-w-[18px] text-center">{combatState.round}</span>
                  <button
                    type="button"
                    onClick={() => handleAdjustRound(1)}
                    className="px-1.5 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-white"
                  >
                    +1
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handlePullFromScene}
                  className="px-2.5 py-1.5 rounded-lg bg-cyan-950 hover:bg-cyan-900 text-cyan-200 border border-cyan-700/50 text-xs font-semibold flex items-center gap-1"
                >
                  <Users className="w-3.5 h-3.5" /> Puxar da Cena
                </button>

                <button
                  type="button"
                  onClick={handleSortInitiative}
                  disabled={combatState.order.length < 2}
                  className="px-2.5 py-1.5 rounded-lg bg-purple-950 hover:bg-purple-900 disabled:opacity-40 text-purple-200 border border-purple-700/50 text-xs font-semibold flex items-center gap-1"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" /> Ordenar (Maior → Menor)
                </button>

                <button
                  type="button"
                  onClick={handleNextTurn}
                  disabled={combatState.order.length === 0}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-xs font-cinzel font-bold flex items-center gap-1 shadow-md"
                >
                  <SkipForward className="w-3.5 h-3.5" /> Próximo Turno
                </button>

                <button
                  type="button"
                  onClick={handleClearInitiative}
                  disabled={combatState.order.length === 0 && combatState.round === 1}
                  className="px-2.5 py-1.5 rounded-lg bg-red-950/70 hover:bg-red-900 disabled:opacity-40 text-red-200 border border-red-800/50 text-xs font-semibold flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Limpar Iniciativa
                </button>
              </div>
            )}
          </div>

          {combatState.order.length === 0 ? (
            <p className="text-xs text-slate-400 font-mono text-center py-2">
              Nenhum combatente na iniciativa. Use "Puxar da Cena" ou adicione manualmente abaixo.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              {combatState.order.map((item, idx) => {
                const isActive = idx === combatState.activeIndex;
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl px-3 py-2 flex items-center gap-2.5 border transition-all ${
                      isActive
                        ? 'bg-amber-950/50 border-2 border-amber-400 shadow-[0_0_15px_rgba(251,191,36,0.35)]'
                        : 'bg-black/75 border-neutral-800'
                    }`}
                  >
                    {isActive && (
                      <span className="text-[9px] font-cinzel font-bold bg-amber-500 text-black px-1.5 py-0.5 rounded uppercase tracking-wider">
                        TURNO ATUAL
                      </span>
                    )}
                    <div className="min-w-0">
                      <span className={`font-cinzel font-bold text-xs block truncate ${
                        item.tipo === 'monstro' ? 'text-red-300' : item.tipo === 'jogador' ? 'text-cyan-200' : 'text-purple-200'
                      }`}>
                        {item.nome}
                      </span>
                      <span className="text-[9px] text-slate-500 uppercase font-mono">{item.tipo}</span>
                    </div>

                    {isGM ? (
                      <div className="flex items-center gap-1 ml-1">
                        <input
                          type="number"
                          value={item.iniciativa}
                          onChange={(e) => handleUpdateInitValue(item.id, e.target.value)}
                          className="w-12 bg-neutral-900 border border-neutral-700 rounded px-1 py-0.5 text-center font-mono text-xs text-amber-300 font-bold"
                          title="Valor de Iniciativa"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveCombatant(item.id)}
                          className="p-1 text-slate-500 hover:text-red-400"
                          title="Remover da iniciativa"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="ml-1 px-2 py-0.5 rounded bg-neutral-900 border border-neutral-800 font-mono text-xs text-amber-300 font-bold">
                        {item.iniciativa}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {isGM && (
            <form onSubmit={handleAddManualCombatant} className="flex flex-wrap items-center gap-2 pt-2 border-t border-neutral-800/80">
              <input
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Combatente manual (ex: Armadilha, Aliado, Evento)..."
                className="flex-1 min-w-[200px] bg-black/80 border border-neutral-700 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
              <input
                type="number"
                value={manualInit}
                onChange={(e) => setManualInit(e.target.value)}
                placeholder="Iniciativa"
                className="w-24 bg-black/80 border border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs text-amber-300 font-mono text-center focus:outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-amber-300 border border-amber-700/40 text-xs font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Adicionar
              </button>
            </form>
          )}
        </div>
      )}

      {/* =====================================================================
          REQUISITO 4 (PARTE A): BANNER AO VIVO DE APOSTA COM O CAOS PARA TODOS
          ===================================================================== */}
      {latestBet && (latestBet.status === 'pending' || (Date.now() - new Date(latestBet.created_at).getTime() < 120000)) && (
        <div className={`rounded-2xl p-4 border-2 shadow-2xl ${
          latestBet.status === 'pending'
            ? 'bg-red-950/50 border-red-500'
            : latestBet.status === 'player_won'
            ? 'bg-emerald-950/50 border-emerald-500'
            : 'bg-red-950/70 border-red-600'
        }`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-cinzel font-bold text-sm text-white">
                <ShieldAlert className="w-5 h-5 text-red-400" />
                <span>APOSTA COM O CAOS AO VIVO — {latestBet.player_name}</span>
              </div>
              {latestBet.desejo && (
                <p className="text-xs text-slate-200">Desejo: <em>"{latestBet.desejo}"</em></p>
              )}
              <div className="flex flex-wrap items-center gap-4 text-xs font-mono pt-1">
                <span>
                  Jogador ({latestBet.player_name}): <strong className="text-yellow-300 text-base">{latestBet.player_total}</strong>
                  <span className="text-[10px] text-slate-400 ml-1">[{Array.isArray(latestBet.player_dice) ? latestBet.player_dice.join(', ') : ''}]</span>
                </span>
                {latestBet.status !== 'pending' ? (
                  <span>
                    Mestre: <strong className="text-red-300 text-base">{latestBet.gm_total}</strong>
                    <span className="text-[10px] text-slate-400 ml-1">[{Array.isArray(latestBet.gm_dice) ? latestBet.gm_dice.join(', ') : ''}]</span>
                  </span>
                ) : (
                  <span className="text-amber-300 animate-pulse">Aguardando o Mestre rolar seus 8D8...</span>
                )}
              </div>
            </div>

            {latestBet.status !== 'pending' && (
              <div className="flex items-center gap-2 font-cinzel font-bold text-sm px-4 py-2 rounded-xl bg-black/60">
                {latestBet.status === 'player_won' ? (
                  <><Trophy className="w-5 h-5 text-emerald-400" /><span className="text-emerald-300">DESEJO REALIZADO!</span></>
                ) : (
                  <><Skull className="w-5 h-5 text-red-400" /><span className="text-red-300">MESTRE VENCEU (-8 EQUILÍBRIO)</span></>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          REQUISITO 4 (PARTE B): ESCUDO DO MESTRE (APENAS PARA O MESTRE)
          ===================================================================== */}
      {isGM && (
        <GMScreen
          campaign={campaign}
          user={user}
          allRolls={rolls}
          pendingBets={pendingBets}
          activeHandout={activeHandout}
        />
      )}

      {/* =====================================================================
          CRIATURAS NA CENA (APENAS MONSTROS COM visivel_jogadores === true)
          ===================================================================== */}
      {visibleMonsters.length > 0 && (
        <div className="bg-[#15111e] border-2 border-red-900/60 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-4">
          <div className="flex items-center justify-between border-b border-red-900/40 pb-2">
            <h3 className="font-cinzel text-sm sm:text-base font-bold text-red-300 uppercase flex items-center gap-2">
              <Skull className="w-5 h-5 text-red-500 animate-pulse" /> CRIATURAS NA CENA ({visibleMonsters.length})
            </h3>
            <span className="text-[11px] text-red-400/80 font-mono">
              Inimigos visíveis no combate
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleMonsters.map((monster) => {
              const maxHp = monster.vida_max || 20;
              const currentHp = monster.vida_atual ?? maxHp;
              const hpPercent = maxHp > 0 ? Math.max(0, Math.min(100, (currentHp / maxHp) * 100)) : 0;

              return (
                <div
                  key={monster.id}
                  className="bg-black/80 rounded-2xl p-4 border border-red-950/80 shadow-xl space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-full bg-red-950/80 border border-red-500/40 flex items-center justify-center flex-shrink-0 shadow-md">
                        <Skull className="w-5 h-5 text-red-400" />
                      </div>
                      <div>
                        <h4 className="font-cinzel font-bold text-base text-red-200">
                          {monster.nome}
                        </h4>
                        <span className="text-[10px] bg-red-950 text-red-300 border border-red-800/40 px-2 py-0.5 rounded font-mono font-bold">
                          ND {monster.nd}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Vida: ??? / ??? com barra visual proporcional para jogadores */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-red-400 font-cinzel font-bold flex items-center gap-1">
                        <Heart className="w-3.5 h-3.5 fill-red-500/20" /> Vida
                      </span>
                      <span className="text-slate-300 font-bold font-mono tracking-widest">
                        {isGM ? `${currentHp} / ${maxHp}` : '??? / ???'}
                      </span>
                    </div>

                    <div className="w-full h-2.5 bg-neutral-900 rounded-full overflow-hidden border border-neutral-800">
                      <div
                        className="h-full bg-gradient-to-r from-red-700 via-rose-600 to-red-500 transition-all duration-300"
                        style={{ width: `${hpPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =====================================================================
          REQUISITO 1 & 2: JOGADORES DA MESA (NOME, FOTO, VIDA, EQUILÍBRIO, AKASHA)
          ===================================================================== */}
      <div className="bg-[#12101b] border border-neutral-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
          <h3 className="font-cinzel text-sm font-bold text-purple-200 uppercase">
            PERSONAGENS NA CAMPANHA ({playerMembers.length})
          </h3>
          <span className="text-[11px] text-slate-400">
            Clique em outro jogador para ver perícias • Clique em si mesmo para abrir sua ficha
          </span>
        </div>

        {playerMembers.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-6">
            Nenhum jogador entrou com ficha nesta campanha ainda. Compartilhe o código <strong>{campaign.codigo_convite}</strong>!
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {playerMembers.map((member) => {
              const char = member.character_data || {};
              const isMe = member.user_id === user?.id;
              const maxVida = calculateMaxVida(char);
              const maxEq = calculateMaxEquilibrio(char);
              const maxAk = calculateMaxAkasha(char);
              const vidaAtual = char.vidaAtual ?? maxVida;
              const eqAtual = char.equilibrioAtual ?? char.sanidadeAtual ?? maxEq;
              const akAtual = char.akashaAtual ?? maxAk;

              return (
                <div
                  key={member.id}
                  onClick={() => handleCardClick(member)}
                  className={`bg-black/80 rounded-2xl p-4 border transition-all cursor-pointer hover:scale-[1.01] ${
                    isMe
                      ? 'border-purple-500/70 shadow-lg shadow-purple-950/30'
                      : 'border-neutral-800 hover:border-cyan-500/50'
                  }`}
                >
                  {/* Topo do Card: Foto + Nome */}
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-12 h-12 rounded-full bg-neutral-900 border border-purple-500/50 overflow-hidden flex items-center justify-center flex-shrink-0">
                      {char.foto ? (
                        <img src={char.foto} alt={char.nome} className="w-full h-full object-cover" />
                      ) : (
                        <Flame className="w-5 h-5 text-purple-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h4 className="font-cinzel font-bold text-sm text-white truncate">
                          {char.nome || 'Sem Nome'}
                        </h4>
                        {isMe && (
                          <span className="text-[9px] bg-purple-950 text-purple-300 border border-purple-600/40 px-1.5 py-0.2 rounded font-mono">
                            Você
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 font-mono">
                        Nível {char.nivelPessoal || 1} • {isMe ? 'Abrir ficha completa' : 'Ver perícias'}
                      </p>
                    </div>
                  </div>

                  {/* Status Vitais: Vida, Equilíbrio e Akasha */}
                  <div className="space-y-2 text-xs font-mono">
                    {/* Vida */}
                    <div>
                      <div className="flex justify-between text-[11px] mb-0.5">
                        <span className="text-red-400 flex items-center gap-1"><Heart className="w-3 h-3" /> Vida</span>
                        <span className="text-white">{vidaAtual} / {maxVida}</span>
                      </div>
                      <div className="w-full h-1.5 bg-neutral-900 rounded-full overflow-hidden">
                        <div className="h-full bg-red-600" style={{ width: `${maxVida > 0 ? Math.min(100, (vidaAtual / maxVida) * 100) : 0}%` }} />
                      </div>
                    </div>

                    {/* Equilíbrio */}
                    <div>
                      <div className="flex justify-between text-[11px] mb-0.5">
                        <span className="text-indigo-400 flex items-center gap-1"><Brain className="w-3 h-3" /> Equilíbrio</span>
                        <span className="text-white">{eqAtual} / {maxEq}</span>
                      </div>
                      <div className="w-full h-1.5 bg-neutral-900 rounded-full overflow-hidden">
                        <div className="h-full bg-indigo-500" style={{ width: `${maxEq > 0 ? Math.min(100, (eqAtual / maxEq) * 100) : 0}%` }} />
                      </div>
                    </div>

                    {/* Akasha */}
                    <div className="flex items-center justify-between pt-1 border-t border-neutral-900 text-[11px]">
                      <span className="text-cyan-400 flex items-center gap-1"><Sparkles className="w-3 h-3" /> Akasha</span>
                      <span className="text-cyan-300 font-bold">{akAtual} / {maxAk}</span>
                    </div>

                    {/* Condições Ativas */}
                    {Array.isArray(char.condicoes) && char.condicoes.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1.5 border-t border-neutral-900">
                        {char.condicoes.map((cond) => (
                          <span
                            key={cond}
                            className={`px-1.5 py-0.5 rounded-full text-[9px] font-sans font-bold border ${
                              cond === 'Focado'
                                ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
                                : 'bg-red-950/70 border-red-500/50 text-red-300'
                            }`}
                          >
                            {cond}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* =====================================================================
          REQUISITO 3: ABA DE ROLAGENS DOS JOGADORES (OCULTA AS PRIVADAS DO MESTRE)
          ===================================================================== */}
      <div className="bg-[#12101b] border border-neutral-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-3">
        <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
          <h3 className="font-cinzel text-sm font-bold text-cyan-200 uppercase flex items-center gap-2">
            <Dices className="w-4 h-4 text-cyan-400" /> ROLAGENS DA CAMPANHA (AO VIVO)
          </h3>
          <span className="text-[10px] text-slate-500 font-mono">
            Rolagens secretas do Mestre ficam ocultas aqui
          </span>
        </div>

        {visibleRollsForPlayers.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-6">Nenhuma rolagem pública registrada nesta campanha ainda.</p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {visibleRollsForPlayers.map((r) => (
              <div key={r.id} className="bg-black/70 border border-neutral-800 rounded-xl p-3 flex items-center justify-between text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`font-bold ${r.is_gm_roll ? 'text-yellow-400' : 'text-cyan-300'}`}>
                      {r.sender_name}:
                    </span>
                    <span className="text-white">{r.roll_data?.title}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                    {r.roll_data?.diceRolled?.map(d => `${d.die} (${d.value})`).join(' + ')}
                    {r.roll_data?.chaosRoll && (
                      <span className={`ml-2 font-bold ${r.roll_data.chaosRoll.type === 'mantra' ? 'text-emerald-400' : 'text-red-400'}`}>
                        [{r.roll_data.chaosRoll.type.toUpperCase()}!]
                      </span>
                    )}
                  </div>
                </div>
                <span className="font-cinzel font-bold text-lg text-white">{r.roll_data?.total}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* =====================================================================
          MODAL DE INSPEÇÃO DE PERÍCIAS (AO CLICAR EM OUTRO JOGADOR)
          ===================================================================== */}
      {inspectedMember && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#14121f] border border-cyan-500/40 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-neutral-900 border border-cyan-500/50 overflow-hidden flex items-center justify-center">
                  {inspectedMember.character_data?.foto ? (
                    <img src={inspectedMember.character_data.foto} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <Flame className="w-5 h-5 text-cyan-400" />
                  )}
                </div>
                <div>
                  <h4 className="font-cinzel font-bold text-base text-white">
                    {inspectedMember.character_data?.nome || 'Personagem'}
                  </h4>
                  <p className="text-[11px] text-cyan-300">Perícias Gerais</p>
                </div>
              </div>
              <button onClick={() => setInspectedMember(null)} className="p-1 text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {sistemaData.pericias.map((per) => {
                const die = inspectedMember.character_data?.pericias?.[per.id] || '—';
                const grau = sistemaData.dados_escala[die]?.grau || 'Não definido';
                return (
                  <div key={per.id} className="bg-black/80 border border-neutral-800 rounded-xl p-3 flex items-center justify-between">
                    <div>
                      <span className="font-cinzel font-bold text-xs text-slate-200 block">{per.nome}</span>
                      <span className="text-[10px] text-slate-500">{grau}</span>
                    </div>
                    <span className="font-cinzel font-bold text-sm text-cyan-400 font-mono">{die}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          PROJEÇÃO DE PISTA / IMAGEM NA CENA (MODAL OU BOTÃO MINIMIZADO)
          ===================================================================== */}
      {activeHandout?.url && (
        isHandoutMinimized ? (
          <button
            type="button"
            onClick={() => setIsHandoutMinimized(false)}
            className="fixed bottom-4 left-4 z-40 px-3.5 py-2 rounded-xl bg-purple-900/95 hover:bg-purple-800 border border-purple-400/60 text-white text-xs font-cinzel font-bold shadow-2xl flex items-center gap-2 backdrop-blur-md"
          >
            <Maximize2 className="w-4 h-4 text-purple-300" />
            <span>Reabrir Pista: {activeHandout.title || 'Imagem'}</span>
          </button>
        ) : (
          <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-[#12101b] border-2 border-purple-500/50 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
              <div className="flex items-center justify-between px-4 py-3 border-b border-purple-900/40 bg-black/60">
                <div className="flex items-center gap-2 min-w-0">
                  <ImageIcon className="w-4 h-4 text-purple-400 flex-shrink-0" />
                  <h4 className="font-cinzel font-bold text-sm text-white truncate">
                    {activeHandout.title || 'Pista / Cena'}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setIsHandoutMinimized(true)}
                  className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-slate-200 text-xs font-semibold flex items-center gap-1"
                  title="Minimizar imagem"
                >
                  <Minimize2 className="w-3.5 h-3.5" /> Minimizar
                </button>
              </div>
              <div className="p-3 overflow-auto flex items-center justify-center bg-black/40">
                <img
                  src={activeHandout.url}
                  alt={activeHandout.title || 'Pista Projetada'}
                  className="max-h-[75vh] w-auto object-contain rounded-lg shadow-xl"
                />
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
}