import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AudioLines,
  RadioOff,
  ChevronRight,
  CircleHelp,
  Heart,
  Keyboard,
  Moon,
  Pause,
  Play,
  Minimize2,
  Maximize2,
  X,
  RotateCcw,
  Sparkles,
  Trophy,
  WandSparkles,
} from 'lucide-react';
import { GameRuntime } from './game/GameRuntime';
import type { GamePhase, GameSignal, GameSnapshot } from './game/types';
import { ru } from './game/locale';
import type { UpgradeId } from './game/progression/UpgradeCatalog.js';
import type { MetaUpgradeId, QualityLevel } from './game/types';
import { MAGE_CLASSES } from './game/combat/MageClassCatalog.js';
import { RUNE_CATALOG, RUNE_SLOT_LIMIT } from './game/combat/RuneCatalog.js';
import type { MageClassId } from './game/combat/MageClassCatalog.js';
import type { RuneId, SpellSlotId } from './game/combat/RuneCatalog.js';

const initialSnapshot: GameSnapshot = {
  level: 1,
  experience: 0,
  experienceToNext: 100,
  upgradeChoices: [],
  phase: 'menu',
  health: 100,
  maxHealth: 100,
  mana: 100,
  maxMana: 100,
  score: 0,
  kills: 0,
  runReward: 0,
  bestScore: 0,
  wave: 0,
  enemies: 0,
  combat: {
    classId: 'pyromancer',
    element: 'fire',
    novaElement: 'frost',
    heat: 0,
    overheatSeconds: 0,
    chronoCooldown: 0,
    chronoHistorySeconds: 0,
    combo: { score: 0, rank: 'D', multiplier: 1, timeRemaining: 0, lastAction: 'none' },
    boltRunes: [],
    novaRunes: [],
  },
  meta: {
    sigils: 0,
    bestScore: 0,
    completedRuns: 0,
    totalKills: 0,
    totalBossKills: 0,
    bestWave: 0,
    achievements: [],
    settings: { soundEnabled: true, quality: 'medium', volume: 0.72 },
    upgrades: [],
    codex: [],
  },
};

function meterValue(value: number, max: number): number {
  return Math.max(0, Math.min(100, (value / max) * 100));
}

function App() {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameRuntime | null>(null);
  const [snapshot, setSnapshot] = useState<GameSnapshot>(initialSnapshot);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [quality, setQuality] = useState<QualityLevel>('medium');
  const [volume, setVolume] = useState(0.72);
  const [signal, setSignal] = useState<GameSignal | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [menuPanel, setMenuPanel] = useState<'shop' | 'codex' | 'settings' | 'achievements' | 'arsenal' | null>(null);
  const [desktopFullscreen, setDesktopFullscreen] = useState(false);
  const [desktopResolution, setDesktopResolution] = useState('1600x900');
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const bridge = window.aetherfallDesktop;
    if (!bridge) return;
    let mounted = true;
    void bridge.getWindowState().then((state) => {
      if (!mounted) return;
      setDesktopFullscreen(state.fullscreen);
      const presets = ['1280x720', '1600x900', '1920x1080', '2560x1440'] as const;
      const matched = presets.find((preset) => {
        const [width, height] = preset.split('x').map(Number);
        return state.bounds?.width === width && state.bounds?.height === height;
      });
      setDesktopResolution(matched ?? 'native');
    });
    const unsubscribe = bridge.onWindowState((state) => setDesktopFullscreen(state.fullscreen));
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const suppressContextMenu = (event: MouseEvent) => event.preventDefault();
    document.addEventListener('contextmenu', suppressContextMenu);
    return () => document.removeEventListener('contextmenu', suppressContextMenu);
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let engine: GameRuntime | null = null;
    try {
      engine = new GameRuntime(
        host,
        (nextSnapshot) => {
          setSnapshot(nextSnapshot);
          setMenuPanel((current) => nextSnapshot.phase === 'playing' ? null : current);
          setSoundEnabled(nextSnapshot.meta.settings.soundEnabled);
          setQuality(nextSnapshot.meta.settings.quality);
          setVolume(nextSnapshot.meta.settings.volume);
        },
        (nextSignal) => {
          setSignal(nextSignal);
          if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
          toastTimerRef.current = window.setTimeout(() => {
            setSignal((current) => current === nextSignal ? null : current);
            toastTimerRef.current = null;
          }, 2600);
        },
      );
      engineRef.current = engine;
    } catch (error) {
      setEngineError(error instanceof Error ? error.message : 'Не удалось создать 3D-сцену.');
    }
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  const startGame = () => engineRef.current?.start();
  const restartGame = () => engineRef.current?.restart();
  const returnToMenu = () => {
    engineRef.current?.returnToMenu();
    setMenuPanel(null);
  };
  const togglePause = () => {
    setMenuPanel(null);
    engineRef.current?.togglePause();
  };
  const chooseUpgrade = (id: UpgradeId) => engineRef.current?.chooseUpgrade(id);
  const purchaseMetaUpgrade = (id: MetaUpgradeId) => engineRef.current?.purchaseMetaUpgrade(id);
  const selectMageClass = (id: MageClassId) => engineRef.current?.selectMageClass(id);
  const toggleRune = (slot: SpellSlotId, id: RuneId) => engineRef.current?.toggleRune(slot, id);
  const changeQuality = (value: QualityLevel) => {
    setQuality(value);
    engineRef.current?.setQuality(value);
  };
  const changeVolume = (value: number) => {
    const normalized = Math.max(0, Math.min(1, value));
    setVolume(normalized);
    engineRef.current?.setVolume(normalized);
  };
  const changeSoundEnabled = (enabled: boolean) => {
    setSoundEnabled(enabled);
    engineRef.current?.setSoundEnabled(enabled);
  };

  const phase: GamePhase = snapshot.phase;

  return (
    <main className="game-shell" onContextMenu={(event) => event.preventDefault()}>
      <div className="world-canvas" ref={hostRef} />
      <div className="world-vignette" />
      <div className="ambient-grain" />

      {engineError && (
        <section className="engine-error">
          <div className="error-mark"><Activity size={21} /></div>
          <p className="eyebrow">СИСТЕМА НЕ ГОТОВА</p>
          <h1>Не удалось открыть разлом</h1>
          <p>{engineError}</p>
          <p className="error-hint">Проверь, что браузер поддерживает WebGL и аппаратное ускорение включено.</p>
        </section>
      )}

      {!engineError && (
        <>
          <header className="topbar desktop-drag-region">
            <a className="brand-lockup" href="#" aria-label="Aetherfall — главная">
              <span className="brand-mark"><Sparkles size={17} /></span>
              <span>
                <strong>AETHERFALL</strong>
                <small>ЭФИРНЫЙ РАЗЛОМ</small>
              </span>
            </a>

            {phase !== 'menu' && (
              <div className="run-meta">
                <div className="meta-chip">
                  <span className="meta-label">УРОВЕНЬ</span>
                  <strong>{String(snapshot.level).padStart(2, '0')}</strong>
                </div>
                <div className="meta-divider" />
                <div className="meta-chip">
                  <span className="meta-label">ВОЛНА</span>
                  <strong>{String(snapshot.wave).padStart(2, '0')}</strong>
                </div>
                <div className="meta-divider" />
                <div className="meta-chip">
                  <span className="meta-label">СУЩНОСТИ</span>
                  <strong>{String(snapshot.enemies).padStart(2, '0')}</strong>
                </div>
                <div className="meta-divider" />
                <div className="meta-chip score-chip">
                  <span className="meta-label">ОСКОЛКИ</span>
                  <strong>{snapshot.score.toLocaleString('ru-RU')}</strong>
                </div>
              </div>
            )}

            <div className="top-actions">
              <button
                className="icon-button"
                onClick={() => changeSoundEnabled(!soundEnabled)}
                aria-label={soundEnabled ? 'Выключить звук' : 'Включить звук'}
                title={soundEnabled ? 'Звук включён' : 'Звук выключен'}
              >
                {soundEnabled ? <AudioLines size={17} /> : <RadioOff size={17} />}
              </button>
              {phase === 'playing' && (
                <button className="icon-button" onClick={togglePause} aria-label="Пауза" title="Пауза · Esc">
                  <Pause size={17} />
                </button>
              )}
              {window.aetherfallDesktop && (
                <div className="desktop-window-controls" aria-label="Управление окном">
                  <button className="window-control" onClick={() => void window.aetherfallDesktop?.minimize()} aria-label="Свернуть окно" title="Свернуть">
                    <Minimize2 size={14} />
                  </button>
                  <button className="window-control" onClick={() => void window.aetherfallDesktop?.toggleFullscreen()} aria-label={desktopFullscreen ? 'Оконный режим' : 'Полный экран'} title={desktopFullscreen ? 'Оконный режим' : 'Полный экран · F11'}>
                    <Maximize2 size={14} />
                  </button>
                  <button className="window-control window-close" onClick={() => void window.aetherfallDesktop?.close()} aria-label="Закрыть игру" title="Закрыть AETHERFALL">
                    <X size={15} />
                  </button>
                </div>
              )}
            </div>
          </header>

          {phase !== 'menu' && (
            <section className="hud" aria-label="Состояние мага">
              <div className="vitals-panel">
                <div className="vital-row">
                  <span className="vital-icon health-icon"><Heart size={14} fill="currentColor" /></span>
                  <div className="vital-copy">
                    <div className="vital-heading"><span>{ru.health}</span><b>{Math.ceil(snapshot.health)} <i>/ {snapshot.maxHealth}</i></b></div>
                    <div className="meter health-meter"><span style={{ width: meterValue(snapshot.health, snapshot.maxHealth) + '%' }} /></div>
                  </div>
                </div>
                <div className="vital-row">
                  <span className="vital-icon mana-icon"><WandSparkles size={15} /></span>
                  <div className="vital-copy">
                    <div className="vital-heading"><span>{ru.mana}</span><b>{Math.floor(snapshot.mana)} <i>/ {snapshot.maxMana}</i></b></div>
                    <div className="meter mana-meter"><span style={{ width: meterValue(snapshot.mana, snapshot.maxMana) + '%' }} /></div>
                  </div>
                </div>
                <div className="experience-row">
                  <div className="experience-heading">
                    <span>ОПЫТ · УРОВЕНЬ {snapshot.level}</span>
                    <b>{Math.floor(snapshot.experience)} / {snapshot.experienceToNext}</b>
                  </div>
                  <div className="meter experience-meter">
                    <span style={{ width: meterValue(snapshot.experience, snapshot.experienceToNext) + '%' }} />
                  </div>
                </div>
              </div>
              <div
                className="combat-status-panel"
                aria-label="Боевой стиль"
                data-chrono-history={snapshot.combat.chronoHistorySeconds.toFixed(2)}
              >
                <div className="combat-status-heading">
                  <span>{MAGE_CLASSES.find((mage) => mage.id === snapshot.combat.classId)?.name ?? 'Маг'}</span>
                  <strong className={'combo-rank combo-rank-' + snapshot.combat.combo.rank.toLowerCase()}>{snapshot.combat.combo.rank}</strong>
                </div>
                <div className="combo-meter"><span style={{ width: Math.min(100, snapshot.combat.combo.score / 1580 * 100) + '%' }} /></div>
                <div className="combat-status-foot">
                  <span>КОМБО ×{snapshot.combat.combo.multiplier.toFixed(2)}</span>
                  {snapshot.combat.classId === 'pyromancer' && <span>ЖАР {Math.round(snapshot.combat.heat)}%</span>}
                  {snapshot.combat.classId === 'chronomancer' && (
                    <span>Q {snapshot.combat.chronoCooldown > 0
                      ? snapshot.combat.chronoCooldown.toFixed(1) + 'с'
                      : snapshot.combat.chronoHistorySeconds >= 3
                        ? 'ГОТОВО'
                        : 'ЗАПИСЬ ' + snapshot.combat.chronoHistorySeconds.toFixed(1) + '/3с'}
                    </span>
                  )}
                </div>
              </div>
              <div className="record-panel">
                <span><Trophy size={13} /> ЛУЧШИЙ РЕЗУЛЬТАТ</span>
                <strong>{snapshot.bestScore.toLocaleString('ru-RU')}</strong>
              </div>
            </section>
          )}

          {phase === 'menu' && (
            <section className="intro-screen">
              <div className="intro-kicker"><span /> ХРОНИКИ ПОСЛЕДНЕГО СВЕТА <span /></div>
              <h1 className="hero-title">AETHER<span>FALL</span></h1>
              <p className="hero-subtitle">ЭФИРНЫЙ РАЗЛОМ</p>
              <div className="hero-rule"><span /></div>
              <p className="hero-copy">
                Мир раскололся. Между осколками реальности остался лишь тонкий след света.
                <br />Ты — последний хранитель, способный удержать его.
              </p>
              <button className="primary-button" onClick={() => { setMenuPanel(null); startGame(); }}>
                <span className="button-icon"><Play size={16} fill="currentColor" /></span>
                <span>{ru.start}</span>
                <ChevronRight className="button-arrow" size={17} />
              </button>
              <div className="menu-secondary-actions">
                <button className="secondary-button" onClick={() => setMenuPanel('arsenal')}>
                  <WandSparkles size={14} /> Маги и руны
                </button>
                <button className="secondary-button" onClick={() => setMenuPanel('shop')}>
                  <Sparkles size={14} /> Лавка Хранителя
                </button>
                <button className="secondary-button" onClick={() => setMenuPanel('codex')}>
                  <CircleHelp size={14} /> Кодекс
                </button>
                <button className="secondary-button" onClick={() => setMenuPanel('settings')}>
                  <Activity size={14} /> Настройки
                </button>
                <button className="secondary-button" onClick={() => setMenuPanel('achievements')}>
                  <Trophy size={14} /> Достижения
                </button>
              </div>
              <p className="intro-footnote"><Moon size={12} /> ОДНА ИСКРА МОЖЕТ ИЗМЕНИТЬ ХОД ВЕЧНОСТИ</p>
            </section>
          )}

          {phase === 'menu' && menuPanel === 'arsenal' && (
            <section className="modal-backdrop meta-backdrop arsenal-backdrop">
              <div className="modal-card meta-library-card arsenal-card">
                <div className="modal-emblem"><WandSparkles size={22} /></div>
                <p className="eyebrow">АРХИВ ПЯТИ ПУТЕЙ ЭФИРА</p>
                <h2>Классы и руны</h2>
                <p className="modal-copy">Выбери школу магии и собери формулу для двух активных заклинаний. В каждом слоте помещается до {RUNE_SLOT_LIMIT} рун.</p>
                <div className="class-select-grid">
                  {MAGE_CLASSES.map((mage) => (
                    <button
                      key={mage.id}
                      type="button"
                      className={'class-choice' + (snapshot.combat.classId === mage.id ? ' class-choice-selected' : '')}
                      aria-pressed={snapshot.combat.classId === mage.id}
                      onClick={() => selectMageClass(mage.id)}
                    >
                      <span className={'class-element class-element-' + mage.element}>{mage.element.toUpperCase()}</span>
                      <strong>{mage.name}</strong>
                      <small>{mage.role}</small>
                      <span className="class-description">{mage.description}</span>
                      <span className="class-stats">УРОН ×{mage.damageMultiplier.toFixed(2)} · ПЕРЕЗАРЯДКА ×{mage.cooldownMultiplier.toFixed(2)}</span>
                    </button>
                  ))}
                </div>
                <div className="rune-loadout-grid">
                  {([
                    { slot: 'bolt' as const, title: 'ЛКМ / SPACE · ЭФИРНЫЙ СНАРЯД', selected: snapshot.combat.boltRunes },
                    { slot: 'nova' as const, title: 'ПКМ / E · ЭФИРНЫЙ ИМПУЛЬС', selected: snapshot.combat.novaRunes },
                  ]).map(({ slot, title, selected }) => (
                    <section className="rune-slot-panel" key={slot}>
                      <div className="rune-slot-heading">
                        <strong>{title}</strong>
                        <span>{selected.length} / {RUNE_SLOT_LIMIT}</span>
                      </div>
                      <div className="rune-slot-selected">
                        {selected.length === 0 ? 'Пусто · выбери руны ниже' : selected.map((id) => RUNE_CATALOG.find((rune) => rune.id === id)?.name ?? id).join(' · ')}
                      </div>
                      <div className="rune-choice-grid">
                        {RUNE_CATALOG.map((rune) => {
                          const equipped = selected.includes(rune.id);
                          const hasTransmutation = selected.some((id) =>
                            id !== rune.id && Boolean(RUNE_CATALOG.find((entry) => entry.id === id)?.effects.elementOverride)
                          );
                          const replacesTransmutation = Boolean(rune.effects.elementOverride) && hasTransmutation;
                          return (
                            <button
                              key={rune.id}
                              type="button"
                              className={'rune-choice' + (equipped ? ' rune-choice-equipped' : '')}
                              aria-pressed={equipped}
                              disabled={
                                (!equipped && selected.length >= RUNE_SLOT_LIMIT && !replacesTransmutation) ||
                                Boolean(rune.supportedSlots && !rune.supportedSlots.includes(slot))
                              }
                              onClick={() => toggleRune(slot, rune.id)}
                            >
                              <strong>{rune.name}</strong>
                              <span>{rune.description}</span>
                              <small>{equipped ? 'УСТАНОВЛЕНА · НАЖМИ, ЧТОБЫ СНЯТЬ' : 'УСТАНОВИТЬ В СЛОТ'}</small>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
                <button className="text-button" onClick={() => setMenuPanel(null)}>Вернуться в главное меню</button>
              </div>
            </section>
          )}

          {phase === 'menu' && menuPanel === 'shop' && (
            <section className="modal-backdrop meta-backdrop">
              <div className="modal-card meta-library-card">
                <div className="modal-emblem"><Sparkles size={22} /></div>
                <p className="eyebrow">ПОСТОЯННАЯ ПРОГРЕССИЯ</p>
                <h2>Лавка Хранителя</h2>
                <p className="modal-copy">Печати сохраняются между забегами. Купленные улучшения усиливают мага с самого начала следующего испытания.</p>
                <div className="meta-balance"><span>ТВОИ ПЕЧАТИ ЭФИРА</span><strong>{snapshot.meta.sigils}</strong></div>
                <div className="meta-stat-grid">
                  <div><span>ЗАВЕРШЕНО ЗАБЕГОВ</span><strong>{snapshot.meta.completedRuns}</strong></div>
                  <div><span>РАССЕЯНО СУЩНОСТЕЙ</span><strong>{snapshot.meta.totalKills}</strong></div>
                  <div><span>ЛУЧШИЙ РЕЗУЛЬТАТ</span><strong>{snapshot.meta.bestScore.toLocaleString('ru-RU')}</strong></div>
                </div>
                <div className="meta-upgrade-grid">
                  {snapshot.meta.upgrades.map((upgrade) => (
                    <article className="meta-upgrade-tile" key={upgrade.id}>
                      <span className="upgrade-index">ПОСТОЯННОЕ УСИЛЕНИЕ</span>
                      <strong>{upgrade.title}</strong>
                      <span className="upgrade-description">{upgrade.description}</span>
                      <span className="meta-rank">Ранг {upgrade.rank} / {upgrade.maxRank}</span>
                      <button
                        className="upgrade-purchase"
                        disabled={upgrade.nextCost === null || snapshot.meta.sigils < upgrade.nextCost}
                        onClick={() => purchaseMetaUpgrade(upgrade.id)}
                      >
                        {upgrade.nextCost === null ? 'Максимальный ранг' : 'Улучшить · ' + upgrade.nextCost + ' печ.'}
                      </button>
                    </article>
                  ))}
                </div>
                <button className="text-button" onClick={() => setMenuPanel(null)}>Вернуться в главное меню</button>
              </div>
            </section>
          )}

          {phase === 'menu' && menuPanel === 'codex' && (
            <section className="modal-backdrop meta-backdrop">
              <div className="modal-card meta-library-card">
                <div className="modal-emblem"><CircleHelp size={22} /></div>
                <p className="eyebrow">АРХИВ ЭФИРНОГО РАЗЛОМА</p>
                <h2>Кодекс</h2>
                <p className="modal-copy">Новые записи открываются при знакомстве с заклинаниями и встрече с неизвестными сущностями.</p>
                <div className="codex-grid">
                  {snapshot.meta.codex.map((entry) => (
                    <article className={'codex-entry' + (entry.discovered ? ' codex-discovered' : '')} key={entry.id}>
                      <span className="upgrade-index">{entry.category === 'spell' ? 'ЗАКЛИНАНИЕ' : 'СУЩНОСТЬ'}</span>
                      <strong>{entry.title}</strong>
                      <span className="upgrade-description">{entry.description}</span>
                    </article>
                  ))}
                </div>
                <button className="text-button" onClick={() => setMenuPanel(null)}>Вернуться в главное меню</button>
              </div>
            </section>
          )}

          {phase === 'menu' && menuPanel === 'achievements' && (
            <section className="modal-backdrop meta-backdrop">
              <div className="modal-card meta-library-card">
                <div className="modal-emblem"><Trophy size={22} /></div>
                <p className="eyebrow">ХРОНИКИ ХРАНИТЕЛЯ</p>
                <h2>Достижения</h2>
                <p className="modal-copy">Выполняй долгосрочные цели. Каждое достижение открывается только один раз и приносит печати эфира.</p>
                <div className="meta-stat-grid">
                  <div><span>ЗАБЕГОВ</span><strong>{snapshot.meta.completedRuns}</strong></div>
                  <div><span>ПОБЕЖДЕНО</span><strong>{snapshot.meta.totalKills}</strong></div>
                  <div><span>ЛУЧШАЯ ВОЛНА</span><strong>{snapshot.meta.bestWave}</strong></div>
                </div>
                <div className="achievement-grid">
                  {snapshot.meta.achievements.map((achievement) => (
                    <article className={'achievement-card' + (achievement.unlocked ? ' achievement-unlocked' : '')} key={achievement.id}>
                      <div className="achievement-heading">
                        <Trophy size={16} />
                        <span>{achievement.unlocked ? 'ОТКРЫТО' : 'ЗАКРЫТО'}</span>
                      </div>
                      <strong>{achievement.title}</strong>
                      <p>{achievement.description}</p>
                      <div className="achievement-progress-row">
                        <span>ПРОГРЕСС</span>
                        <b>{achievement.progress} / {achievement.target}</b>
                      </div>
                      <div className="achievement-progress-track">
                        <span style={{ width: ((achievement.progress / achievement.target) * 100) + '%' }} />
                      </div>
                      <small>НАГРАДА · +{achievement.reward} ПЕЧАТЕЙ</small>
                    </article>
                  ))}
                </div>
                <button className="text-button" onClick={() => setMenuPanel(null)}>Вернуться в главное меню</button>
              </div>
            </section>
          )}

          {(phase === 'menu' || phase === 'paused') && menuPanel === 'settings' && (
            <section className="modal-backdrop meta-backdrop">
              <div className="modal-card meta-library-card settings-card">
                <div className="modal-emblem"><Activity size={22} /></div>
                <p className="eyebrow">ПАРАМЕТРЫ СИСТЕМЫ</p>
                <h2>Настройки</h2>
                <p className="modal-copy">Выбери баланс между качеством картинки и производительностью. Изменения применяются сразу и сохраняются автоматически.</p>
                <div className="settings-section">
                  <div className="settings-heading">
                    <strong>Качество графики</strong>
                    <span>ТЕКУЩЕЕ: {quality === 'low' ? 'НИЗКОЕ' : quality === 'high' ? 'ВЫСОКОЕ' : 'СРЕДНЕЕ'}</span>
                  </div>
                  <div className="quality-options">
                    <button className={'quality-option' + (quality === 'low' ? ' quality-selected' : '')} aria-pressed={quality === 'low'} onClick={() => changeQuality('low')}>
                      <strong>Низкое</strong><span>Максимальная плавность</span>
                    </button>
                    <button className={'quality-option' + (quality === 'medium' ? ' quality-selected' : '')} aria-pressed={quality === 'medium'} onClick={() => changeQuality('medium')}>
                      <strong>Среднее</strong><span>Сбалансированный режим</span>
                    </button>
                    <button className={'quality-option' + (quality === 'high' ? ' quality-selected' : '')} aria-pressed={quality === 'high'} onClick={() => changeQuality('high')}>
                      <strong>Высокое</strong><span>Свечение и эффекты</span>
                    </button>
                  </div>
                  <p className="settings-footnote">На низком качестве ограничивается плотность частиц. На высоком включается дополнительное свечение, если устройство его поддерживает.</p>
                </div>
                <div className="settings-section">
                  <div className="settings-heading">
                    <strong>Звук</strong>
                    <span>{soundEnabled ? 'ВКЛЮЧЁН' : 'ВЫКЛЮЧЕН'}</span>
                  </div>
                  <button className="upgrade-purchase settings-sound-toggle" onClick={() => changeSoundEnabled(!soundEnabled)}>
                    {soundEnabled ? 'Выключить звуковые эффекты' : 'Включить звуковые эффекты'}
                  </button>
                  <label className="volume-control">
                    <span><strong>Громкость эффектов</strong><b>{Math.round(volume * 100)}%</b></span>
                    <input
                      className="volume-range"
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={volume}
                      aria-label="Громкость звуковых эффектов"
                      onChange={(event) => changeVolume(Number(event.currentTarget.value))}
                    />
                  </label>
                </div>
                {window.aetherfallDesktop && (
                  <div className="settings-section">
                    <div className="settings-heading">
                      <strong>Окно и разрешение</strong>
                      <span>{desktopFullscreen ? 'ПОЛНЫЙ ЭКРАН' : 'ОКОННЫЙ РЕЖИМ'}</span>
                    </div>
                    <div className="desktop-resolution-options">
                      {(['1280x720', '1600x900', '1920x1080', '2560x1440', 'native'] as const).map((resolution) => (
                        <button
                          key={resolution}
                          className={'quality-option' + (desktopResolution === resolution ? ' quality-selected' : '')}
                          aria-pressed={desktopResolution === resolution}
                          onClick={() => {
                            setDesktopResolution(resolution);
                            void window.aetherfallDesktop?.setResolution(resolution);
                          }}
                        >
                          <strong>{resolution === 'native' ? 'Native' : resolution.replace('x', ' × ')}</strong>
                          <span>{resolution === 'native' ? 'Размер экрана' : 'Разрешение окна'}</span>
                        </button>
                      ))}
                    </div>
                    <p className="settings-footnote">F11 переключает полный экран. Esc управляет паузой, Alt+F4 закрывает приложение.</p>
                  </div>
                )}
                <button className="text-button" onClick={() => setMenuPanel(null)}>{phase === 'paused' ? 'Вернуться к паузе' : 'Вернуться в главное меню'}</button>
              </div>
            </section>
          )}

          {phase === 'playing' && (
            <div className="bottom-hints skill-bar">
              <div className="hint-pill">
                <span className="keycap">W</span><span className="keycap">A</span><span className="keycap">S</span><span className="keycap">D</span>
                <span className="hint-label">{ru.move}</span>
              </div>
              <div className="hint-pill">
                <span className="mouse-key">ЛКМ</span>
                <span className="keycap wide-key">SPACE</span>
                <span className="hint-label">{ru.cast}</span>
              </div>
              <div className="hint-pill">
                <span className="mouse-key">ПКМ</span>
                <span className="keycap">E</span>
                <span className="hint-label">Эфирный импульс</span>
              </div>
              <div className="hint-pill">
                <span className="keycap wide-key">SHIFT</span>
                <span className="hint-label">{ru.dash}</span>
              </div>
              {snapshot.combat.classId === 'chronomancer' && (
                <div className="hint-pill">
                  <span className="keycap">Q</span>
                  <span className="hint-label">Перемотка · {snapshot.combat.chronoCooldown > 0 ? snapshot.combat.chronoCooldown.toFixed(1) + 'с' : 'готово'}</span>
                </div>
              )}
              {snapshot.combat.classId === 'pyromancer' && (
                <div className="hint-pill">
                  <span className="keycap">ЖАР</span>
                  <span className="hint-label">{Math.round(snapshot.combat.heat)}%</span>
                </div>
              )}
              <div className="hint-pill pause-hint">
                <span className="keycap">ESC</span>
                <span className="hint-label">{ru.pauseHint}</span>
              </div>
            </div>
          )}

          {phase === 'upgrade' && (
            <section className="modal-backdrop upgrade-backdrop">
              <div className="modal-card upgrade-card">
                <div className="modal-emblem"><Sparkles size={22} /></div>
                <p className="eyebrow">НОВАЯ СТУПЕНЬ СИЛЫ · УРОВЕНЬ {snapshot.level}</p>
                <h2>Выбери усиление</h2>
                <p className="modal-copy">Время остановлено. Выбери одну способность — она останется с тобой до конца этого забега.</p>
                <div className="upgrade-grid">
                  {snapshot.upgradeChoices.map((choice, index) => (
                    <button
                      key={choice.id}
                      className="upgrade-choice"
                      onClick={() => chooseUpgrade(choice.id)}
                    >
                      <span className="upgrade-index">УСИЛЕНИЕ 0{index + 1}</span>
                      <strong>{choice.name}</strong>
                      <span className="upgrade-description">{choice.description}</span>
                      <span className="upgrade-select">Выбрать усиление <ChevronRight size={14} /></span>
                    </button>
                  ))}
                </div>
                <p className="upgrade-note">Пауза активна · Противники и таймеры не двигаются</p>
              </div>
            </section>
          )}

          {phase === 'paused' && menuPanel !== 'settings' && (
            <section className="modal-backdrop">
              <div className="modal-card">
                <div className="modal-emblem"><Moon size={22} /></div>
                <p className="eyebrow">ВРЕМЯ ЗАМЕРЛО</p>
                <h2>{ru.pause}</h2>
                <p className="modal-copy">Разлом ждёт твоего возвращения.</p>
                <button className="primary-button modal-primary" onClick={togglePause}>
                  <span className="button-icon"><Play size={15} fill="currentColor" /></span>
                  <span>{ru.resume}</span>
                  <ChevronRight className="button-arrow" size={17} />
                </button>
                <button className="text-button" onClick={() => setMenuPanel('settings')}><Activity size={14} /> Настройки</button>
                <button className="text-button" onClick={restartGame}><RotateCcw size={14} /> Начать забег заново</button>
              </div>
            </section>
          )}

          {phase === 'game-over' && (
            <section className="modal-backdrop">
              <div className="modal-card defeat-card">
                <div className="modal-emblem defeat-emblem"><Activity size={23} /></div>
                <p className="eyebrow">ПУТЬ ПРЕРВАН</p>
                <h2>{ru.gameOver}</h2>
                <p className="modal-copy">Но каждый осколок помнит свет, который ты принёс.</p>
                <div className="run-result">
                  <div><span>ОСКОЛКИ</span><strong>{snapshot.score.toLocaleString('ru-RU')}</strong></div>
                  <div><span>СУЩНОСТИ</span><strong>{snapshot.kills}</strong></div>
                  <div><span>ВОЛНА</span><strong>{snapshot.wave}</strong></div>
                  <div><span>УРОВЕНЬ</span><strong>{snapshot.level}</strong></div>
                  <div><span>РЕКОРД</span><strong>{snapshot.bestScore.toLocaleString('ru-RU')}</strong></div>
                  <div><span>НАГРАДА ЗА ЗАБЕГ</span><strong>+{snapshot.runReward}</strong></div>
                  <div><span>ВСЕГО ПЕЧАТЕЙ</span><strong>{snapshot.meta.sigils}</strong></div>
                </div>
                <button className="primary-button modal-primary" onClick={restartGame}>
                  <span className="button-icon"><RotateCcw size={15} /></span>
                  <span>{ru.restart}</span>
                  <ChevronRight className="button-arrow" size={17} />
                </button>
                <button className="text-button" onClick={returnToMenu}>Вернуться в главное меню</button>
              </div>
            </section>
          )}

          {signal && (phase === 'playing' || (phase === 'menu' && menuPanel !== null)) && (
            <div className={'toast toast-' + signal.tone} role="status">
              <span className="toast-dot" />
              {signal.text}
            </div>
          )}

          <footer className="footer-note">
            <span><CircleHelp size={13} /> {ru.objective}</span>
            <span className="build-tag"><Keyboard size={13} /> AETHERFALL · WINDOWS / WEB</span>
          </footer>
        </>
      )}
    </main>
  );
}

export default App;