import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { AudioManager } from './audio/AudioManager.js';
import type { GamePhase, SignalListener, SnapshotListener } from './types';
import { GameLoop } from './runtime/GameLoop.js';
import { PauseManager } from './runtime/PauseManager.js';
import { GameStateMachine } from './runtime/GameStateMachine.js';
import { AnimationController } from './animation/AnimationController.js';
import type { WizardRig } from './animation/AnimationController.js';
import { InputSystem } from './systems/InputSystem.js';
import { CollisionSystem } from './systems/CollisionSystem.js';
import { MovementSystem } from './systems/MovementSystem.js';
import { DamageSystem } from './systems/DamageSystem.js';
import { EnemyAISystem, ENEMY_AI_PHASE } from './systems/EnemyAISystem.js';
import type { EnemyAIState } from './systems/EnemyAISystem.js';
import { ENEMY_ARCHETYPES } from './enemies/EnemyCatalog.js';
import type { EnemyArchetype } from './enemies/EnemyCatalog.js';
import { ETHER_BOLT, AETHER_NOVA } from './spells/SpellCatalog.js';
import { UPGRADE_CATALOG } from './progression/UpgradeCatalog.js';
import type { UpgradeId } from './progression/UpgradeCatalog.js';
import { RunProgressionSystem } from './progression/RunProgressionSystem.js';
import { MetaProgressionStore } from './progression/MetaProgressionStore.js';
import type { MetaUpgradeId, QualityLevel } from './types';
import { ArenaBuilder } from './world/ArenaBuilder.js';
import type { ArenaEnvironment } from './world/ArenaBuilder.js';
import { WizardBuilder } from './character/WizardBuilder.js';
import type { WizardVisual } from './character/WizardBuilder.js';
import { ModelLibrary } from './models/ModelLibrary.js';
import type { ModelInstance } from './models/ModelLibrary.js';
import { ARENA_OBSTACLES, ARENA_RADIUS, ENEMY_COLLIDER_RADIUS, PLAYER_COLLIDER_RADIUS } from './arena/arenaConfig';

interface Enemy {
  group: THREE.Group;
  core: THREE.Mesh;
  warning: THREE.Mesh;
  archetype: Readonly<EnemyArchetype>;
  ai: EnemyAIState;
  health: number;
  phase: number;
}

interface Projectile {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  active: boolean;
  damage: number;
  radius: number;
  attackToken: object | null;
}

interface Particle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

export class GameEngine {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private readonly materials = new Set<THREE.Material>();
  private readonly input = new InputSystem();
  private readonly collisionSystem = new CollisionSystem(ARENA_RADIUS, ARENA_OBSTACLES);
  private readonly movementSystem = new MovementSystem(this.collisionSystem);
  private readonly movementResult = { x: 0, z: 0 };
  private readonly spawnResult = { x: 0, z: 0 };
  private readonly projectilePrevious = new THREE.Vector3();
  private readonly propHitPosition = new THREE.Vector3();
  private readonly damageSystem = new DamageSystem();
  private readonly enemyAI = new EnemyAISystem();
  private readonly enemies: Enemy[] = [];
  private readonly projectiles: Projectile[] = [];
  private readonly particles: Particle[] = [];
  private worldEnvironment: ArenaEnvironment | null = null;
  private wizardVisual: WizardVisual | null = null;
  private loadedWizardModel: ModelInstance | null = null;
  private readonly wizardBuilder = new WizardBuilder();
  private readonly modelLibrary = new ModelLibrary();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly aimPoint = new THREE.Vector3(0, 0, 7);
  private readonly moveDirection = new THREE.Vector3();
  private readonly dashDirection = new THREE.Vector3();
  private readonly cameraLookAt = new THREE.Vector3();
  private readonly tempVector = new THREE.Vector3();
  private readonly onSnapshot: SnapshotListener;
  private readonly onSignal: SignalListener;
  private readonly gameLoop: GameLoop;
  private readonly pauseManager: PauseManager;
  private readonly stateMachine = new GameStateMachine('menu');
  private readonly player: THREE.Group;
  private readonly animationController: AnimationController;
  private readonly enemyMaterialA: THREE.MeshStandardMaterial;
  private readonly enemyMaterialB: THREE.MeshStandardMaterial;
  private readonly enemyGlowMaterial: THREE.MeshBasicMaterial;
  private readonly warningMaterial: THREE.MeshBasicMaterial;
  private readonly projectileMaterial: THREE.MeshBasicMaterial;
  private readonly particleMaterial: THREE.MeshBasicMaterial;
  private readonly novaMaterial: THREE.MeshBasicMaterial;
  private readonly novaMesh: THREE.Mesh;
  private readonly playerCore: THREE.Mesh;
  private readonly playerCoreMaterial: THREE.MeshStandardMaterial;
  private readonly relicGeometry: THREE.OctahedronGeometry;
  private readonly floorRingGeometry: THREE.TorusGeometry;
  private readonly enemyGeometry: THREE.OctahedronGeometry;
  private readonly warningGeometry: THREE.RingGeometry;
  private readonly projectileGeometry: THREE.SphereGeometry;
  private readonly particleGeometry: THREE.SphereGeometry;
  private phase: GamePhase = 'menu';
  private health = 100;
  private maxHealth = 100;
  private mana = 100;
  private maxMana = 100;
  private manaRegeneration = 9.5;
  private movementSpeed = 6.4;
  private boltDamageBonus = 0;
  private novaDamageBonus = 0;
  private novaRadiusBonus = 0;
  private cooldownMultiplier = 1;
  private readonly progression = new RunProgressionSystem(UPGRADE_CATALOG);
  private readonly metaProgression = new MetaProgressionStore();
  private readonly audioManager = new AudioManager();
  private quality: QualityLevel = 'medium';
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private score = 0;
  private bestScore = 0;
  private runKills = 0;
  private runBossKills = 0;
  private runReward = 0;
  private runRewardClaimed = false;
  private wave = 0;
  private waveDelay = -1;
  private castCooldown = 0;
  private dashCooldown = 0;
  private dashTime = 0;
  private invulnerability = 0;
  private specialCooldown = 0;
  private novaLife = 0;
  private gameTime = 0;
  private lastSnapshotAt = 0;
  private lastSnapshotPhase: GamePhase = 'menu';
  private disposed = false;
  private contextLost = false;
  private menuVisualTime = 0;
  private lastMenuFrameAt = 0;

  constructor(
    private readonly host: HTMLElement,
    onSnapshot: SnapshotListener,
    onSignal: SignalListener,
  ) {
    this.onSnapshot = onSnapshot;
    this.onSignal = onSignal;
    const savedProfile = this.metaProgression.getSnapshot();
    this.bestScore = savedProfile.bestScore;
    this.quality = savedProfile.settings.quality;
    this.audioManager.setEnabled(savedProfile.settings.soundEnabled);
    this.audioManager.setVolume(savedProfile.settings.volume);
    this.applyMetaBonuses();

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.pixelRatioForQuality());
    this.renderer.setSize(host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.domElement.className = 'world-renderer';
    this.renderer.domElement.setAttribute('aria-label', 'Трёхмерная арена Aetherfall');
    host.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x070a13);
    this.scene.fog = new THREE.FogExp2(0x080d19, 0.026);

    this.relicGeometry = this.trackGeometry(new THREE.OctahedronGeometry(0.48, 0));
    this.floorRingGeometry = this.trackGeometry(new THREE.TorusGeometry(1, 0.025, 8, 72));
    this.enemyGeometry = this.trackGeometry(new THREE.OctahedronGeometry(0.72, 0));
    this.warningGeometry = this.trackGeometry(new THREE.RingGeometry(0.92, 1, 64));
    this.projectileGeometry = this.trackGeometry(new THREE.SphereGeometry(0.17, 10, 10));
    this.particleGeometry = this.trackGeometry(new THREE.SphereGeometry(0.055, 6, 6));

    this.enemyMaterialA = this.makeStandard({
      color: 0x48244f,
      roughness: 0.25,
      metalness: 0.25,
      emissive: 0x8c2c9c,
      emissiveIntensity: 1.1,
    });
    this.enemyMaterialB = this.makeStandard({
      color: 0x253d60,
      roughness: 0.25,
      metalness: 0.3,
      emissive: 0x267cbb,
      emissiveIntensity: 1.15,
    });
    this.enemyGlowMaterial = this.makeBasic({ color: 0xff9bdb, transparent: true, opacity: 0.8 });
    this.warningMaterial = this.makeBasic({ color: 0xff5b83, transparent: true, opacity: 0.78, side: THREE.DoubleSide });
    this.projectileMaterial = this.makeBasic({ color: 0x8af6ff, transparent: true, opacity: 0.96 });
    this.particleMaterial = this.makeBasic({ color: 0x8af6ff, transparent: true, opacity: 0.9 });
    this.createWorld();
    const wizardRig = this.createPlayer();
    this.player = wizardRig.root;
    this.animationController = new AnimationController(wizardRig);
    this.scene.add(this.player);
    const focusMesh = this.player.getObjectByName('wizard-floating-focus-crystal');
    if (!(focusMesh instanceof THREE.Mesh) || !(focusMesh.material instanceof THREE.MeshStandardMaterial)) {
      throw new Error('Процедурная модель мага не содержит корректный эфирный фокус.');
    }
    this.playerCore = focusMesh;
    this.playerCoreMaterial = focusMesh.material;
    void this.loadOptionalWizardModel();
    this.createPools();
    const novaGeometry = this.trackGeometry(new THREE.RingGeometry(0.65, 0.82, 64));
    this.novaMaterial = this.makeBasic({
      color: 0x7cf5ff,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
    });
    this.novaMesh = new THREE.Mesh(novaGeometry, this.novaMaterial);
    this.novaMesh.rotation.x = -Math.PI / 2;
    this.novaMesh.position.y = 0.075;
    this.novaMesh.visible = false;
    this.scene.add(this.novaMesh);
    this.configureShadowQuality();

    this.camera.position.set(0, 25, 27);
    this.camera.lookAt(0, 0, 0);
    this.resize();
    this.configurePostProcessing();
    window.addEventListener('resize', this.resize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);

    this.gameLoop = new GameLoop(
      (delta) => {
        if (this.phase === 'playing') {
          this.update(delta);
        } else if (this.phase === 'game-over') {
          // Keep the terminal pose moving while the actual simulation remains frozen.
          this.animationController.update(delta, this.gameTime);
        }
      },
      () => this.renderFrame(),
    );
    this.gameLoop.setPaused(true);
    this.pauseManager = new PauseManager((paused) => this.gameLoop.setPaused(paused), true);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.emitSnapshot(true);
    this.gameLoop.start();
  }

  start(): void {
    if (this.phase !== 'menu') return;
    this.transitionPhase('playing');
    this.spawnWave();
    this.emitSnapshot(true);
    this.playTone(440, 0.2, 'sine');
  }

  togglePause(): void {
    if (this.phase === 'playing') {
      this.transitionPhase('paused');
      this.input.clear();
      this.emitSnapshot(true);
      this.playTone(260, 0.09, 'sine');
      return;
    }
    if (this.phase === 'paused') {
      this.transitionPhase('playing');
      this.emitSnapshot(true);
      this.playTone(390, 0.1, 'sine');
    }
  }

  private resetRunState(): void {
    this.worldEnvironment?.resetProps();
    for (const enemy of this.enemies) {
      this.scene.remove(enemy.group);
      this.scene.remove(enemy.warning);
      this.enemyAI.defeat(enemy.ai);
    }
    this.enemies.length = 0;
    for (const projectile of this.projectiles) {
      projectile.active = false;
      projectile.attackToken = null;
      projectile.mesh.visible = false;
      projectile.velocity.set(0, 0, 0);
    }
    for (const particle of this.particles) {
      particle.active = false;
      particle.mesh.visible = false;
      particle.velocity.set(0, 0, 0);
    }

    this.player.position.set(0, 0, 0);
    this.player.rotation.set(0, 0, 0);
    this.animationController.reset();
    this.loadedWizardModel?.play('idle', 0);
    this.maxHealth = 100;
    this.maxMana = 100;
    this.manaRegeneration = 9.5;
    this.movementSpeed = 6.4;
    this.boltDamageBonus = 0;
    this.novaDamageBonus = 0;
    this.novaRadiusBonus = 0;
    this.cooldownMultiplier = 1;
    this.progression.reset();
    this.applyMetaBonuses();

    this.runKills = 0;
    this.runBossKills = 0;
    this.runReward = 0;
    this.runRewardClaimed = false;
    this.health = this.maxHealth;
    this.mana = this.maxMana;
    this.score = 0;
    this.wave = 0;
    this.waveDelay = -1;
    this.castCooldown = 0;
    this.dashCooldown = 0;
    this.specialCooldown = 0;
    this.novaLife = 0;
    this.novaMesh.visible = false;
    this.dashTime = 0;
    this.invulnerability = 0;
    this.gameTime = 0;
    this.aimPoint.set(0, 0, 7);
    this.playerCore.rotation.set(0, 0, 0);
    this.camera.position.set(0, 25, 27);
    this.camera.lookAt(0, 0, 0);
    this.input.clear();
  }

  restart(): void {
    if (this.disposed) return;
    this.resetRunState();
    this.transitionPhase('playing');
    this.spawnWave();
    this.emitSnapshot(true);
    this.playTone(440, 0.18, 'triangle');
  }

  returnToMenu(): void {
    if (this.disposed || this.phase !== 'game-over') return;
    this.resetRunState();
    this.transitionPhase('menu');
    this.emitSnapshot(true);
  }

  private openUpgradePhase(): void {
    if (this.phase !== 'playing') return;
    this.input.clear();
    this.transitionPhase('upgrade');
    this.onSignal({
      type: 'toast',
      text: 'Новый уровень! Выбери одно усиление.',
      tone: 'success',
    });
    this.emitSnapshot(true);
  }

  chooseUpgrade(upgradeId: UpgradeId): void {
    if (this.phase !== 'upgrade') return;
    const chosen = this.progression.choose(upgradeId);
    if (!chosen) return;

    switch (chosen.id) {
      case 'vitality':
        this.maxHealth += 25;
        this.health = Math.min(this.maxHealth, this.health + 25);
        break;
      case 'aether-reservoir':
        this.maxMana += 20;
        this.mana = Math.min(this.maxMana, this.mana + 20);
        break;
      case 'flow':
        this.manaRegeneration += 1.5;
        break;
      case 'spell-power':
        this.boltDamageBonus += 8;
        break;
      case 'nova-core':
        this.novaDamageBonus += 10;
        this.novaRadiusBonus += 0.45;
        break;
      case 'swift-casting':
        this.cooldownMultiplier = Math.max(0.72, this.cooldownMultiplier - 0.07);
        break;
      case 'fleetfoot':
        this.movementSpeed += 0.45;
        break;
      case 'arcane-bounty':
        break;
    }

    this.onSignal({
      type: 'toast',
      text: 'Усиление получено: ' + chosen.name,
      tone: 'success',
    });
    if (this.progression.pendingLevelUps === 0) {
      this.input.clear();
      this.transitionPhase('playing');
    }
    this.emitSnapshot(true);
    this.playTone(680, 0.16, 'triangle');
  }

  purchaseMetaUpgrade(upgradeId: MetaUpgradeId): void {
    if (this.phase !== 'menu') return;
    const result = this.metaProgression.purchaseUpgrade(upgradeId);
    if (!result.ok) {
      const message = result.reason === 'insufficient'
        ? 'Недостаточно печатей эфира.'
        : result.reason === 'maxed'
          ? 'Это улучшение уже достигло максимального ранга.'
          : 'Такого улучшения нет в каталоге.';
      this.onSignal({ type: 'toast', text: message, tone: 'danger' });
      return;
    }
    this.applyMetaBonuses();
    this.onSignal({ type: 'toast', text: 'Постоянное улучшение приобретено.', tone: 'success' });
    this.emitSnapshot(true);
  }

  setSoundEnabled(enabled: boolean): void {
    this.audioManager.setEnabled(enabled);
    this.metaProgression.setSoundEnabled(enabled);
    this.emitSnapshot(true);
  }

  setVolume(volume: number): void {
    if (!Number.isFinite(volume)) return;
    this.audioManager.setVolume(volume);
    this.metaProgression.setVolume(volume);
    this.emitSnapshot(true);
  }

  setQuality(quality: QualityLevel): void {
    if (quality !== 'low' && quality !== 'medium' && quality !== 'high') return;
    if (this.quality === quality) return;
    this.quality = quality;
    this.metaProgression.setQuality(quality);
    this.renderer.setPixelRatio(this.pixelRatioForQuality());
    this.worldEnvironment?.setQuality(quality);
    this.configureShadowQuality();
    this.resize();
    this.configurePostProcessing();
    this.emitSnapshot(true);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.gameLoop.stop();
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.disposePostProcessing();
    this.audioManager.dispose();
    this.modelLibrary.dispose();
    this.loadedWizardModel = null;
    this.wizardVisual?.dispose();
    this.wizardVisual = null;
    this.worldEnvironment?.dispose();
    this.worldEnvironment = null;
    this.scene.clear();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.geometries.clear();
    this.materials.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.input.clear();
  }

  private transitionPhase(nextPhase: GamePhase): void {
    this.phase = this.stateMachine.transition(nextPhase);
    this.pauseManager.setPaused(this.phase === 'menu' || this.phase === 'paused' || this.phase === 'upgrade');
  }

  private update(delta: number): void {
    this.gameTime += delta;
    this.castCooldown = Math.max(0, this.castCooldown - delta);
    this.dashCooldown = Math.max(0, this.dashCooldown - delta);
    this.specialCooldown = Math.max(0, this.specialCooldown - delta);
    this.dashTime = Math.max(0, this.dashTime - delta);
    this.invulnerability = Math.max(0, this.invulnerability - delta);
    this.mana = Math.min(this.maxMana, this.mana + delta * this.manaRegeneration);

    this.updatePlayer(delta);
    this.updateEnemies(delta);
    this.updateProjectiles(delta);
    this.updateNova(delta);
    this.updateParticles(delta);
    this.worldEnvironment?.update(this.gameTime, delta);
    this.wizardVisual?.update(delta, this.gameTime);
    this.loadedWizardModel?.update(delta);
    this.updateCamera(delta);
    this.updateWaveTimer(delta);
    this.animationController.update(delta, this.gameTime);
    this.emitSnapshot();
  }

  private updatePlayer(delta: number): void {
    this.input.readMovement(this.moveDirection);
    this.animationController.setLocomotion(this.moveDirection.lengthSq() > 0.001);
    this.loadedWizardModel?.play(this.moveDirection.lengthSq() > 0.001 ? 'run' : 'idle');

    if (this.input.consumeDashRequest() && this.dashCooldown <= 0) {
      this.dashDirection.copy(this.moveDirection);
      if (this.dashDirection.lengthSq() < 0.01) {
        this.dashDirection.subVectors(this.aimPoint, this.player.position).setY(0);
        if (this.dashDirection.lengthSq() < 0.01) this.dashDirection.set(0, 0, -1);
        this.dashDirection.normalize();
      }
      this.dashTime = 0.19;
      this.dashCooldown = 1.05;
      this.invulnerability = 0.33;
      this.animationController.trigger('dash');
      this.loadedWizardModel?.play('run');
      this.spawnBurst(this.player.position, 10);
      this.playTone(680, 0.11, 'triangle');
    }

    let movementX = 0;
    let movementZ = 0;
    if (this.dashTime > 0) {
      movementX = this.dashDirection.x * delta * 18;
      movementZ = this.dashDirection.z * delta * 18;
    } else if (this.moveDirection.lengthSq() > 0) {
      movementX = this.moveDirection.x * delta * this.movementSpeed;
      movementZ = this.moveDirection.z * delta * this.movementSpeed;
    }

    this.movementSystem.moveCircle(
      this.player.position.x,
      this.player.position.z,
      movementX,
      movementZ,
      PLAYER_COLLIDER_RADIUS,
      this.movementResult,
    );
    this.player.position.x = this.movementResult.x;
    this.player.position.z = this.movementResult.z;

    this.player.position.y = Math.sin(this.gameTime * 2.3) * 0.055;
    const lookX = this.aimPoint.x - this.player.position.x;
    const lookZ = this.aimPoint.z - this.player.position.z;
    this.player.rotation.y = Math.atan2(lookX, lookZ);
    this.playerCore.rotation.y += delta * 1.9;
    this.playerCore.rotation.x = Math.sin(this.gameTime * 2.1) * 0.14;
    const glow = this.invulnerability > 0 ? 3.8 : 2.3;
    this.playerCoreMaterial.emissiveIntensity = THREE.MathUtils.lerp(
      this.playerCoreMaterial.emissiveIntensity,
      glow,
      delta * 9,
    );
  }

  private updateEnemies(delta: number): void {
    for (const enemy of this.enemies) {
      const dx = this.player.position.x - enemy.group.position.x;
      const dz = this.player.position.z - enemy.group.position.z;
      const distance = Math.sqrt(dx * dx + dz * dz);

      enemy.group.position.y = 0.12 + Math.sin(this.gameTime * 2.5 + enemy.phase) * 0.12;
      enemy.core.rotation.x += delta * 0.7;
      enemy.core.rotation.y += delta * (enemy.archetype.id === 'warden' ? 0.65 : 1.2);

      const event = this.enemyAI.update(enemy.ai, delta, distance);
      if (event === ENEMY_AI_PHASE.WINDUP) {
        // Lock the warning to the player's position at the start of the windup.
        // The visual ring and the later hit check share this exact center/radius.
        enemy.ai.attackTargetX = this.player.position.x;
        enemy.ai.attackTargetZ = this.player.position.z;
        enemy.ai.hasAttackTarget = true;
        enemy.warning.position.set(
          enemy.ai.attackTargetX,
          0.045,
          enemy.ai.attackTargetZ,
        );
        enemy.warning.scale.setScalar(enemy.ai.attackRadius);
        enemy.warning.visible = true;
      } else if (event === ENEMY_AI_PHASE.STRIKE) {
        if (enemy.ai.hasAttackTarget) {
          const targetDx = this.player.position.x - enemy.ai.attackTargetX;
          const targetDz = this.player.position.z - enemy.ai.attackTargetZ;
          const attackRadiusSq = enemy.ai.attackRadius * enemy.ai.attackRadius;
          if (
            targetDx * targetDx + targetDz * targetDz <= attackRadiusSq &&
            this.invulnerability <= 0
          ) {
            this.damagePlayer(enemy.ai.attackDamage);
          }
        }
        this.playTone(enemy.archetype.id === 'warden' ? 95 : 150, 0.16, 'sawtooth');
      } else if (event === ENEMY_AI_PHASE.RECOVER || event === ENEMY_AI_PHASE.APPROACH) {
        enemy.warning.visible = false;
      }

      if (enemy.ai.phase === ENEMY_AI_PHASE.APPROACH && distance > enemy.archetype.preferredDistance) {
        const inverse = distance > 0.001 ? 1 / distance : 0;
        this.movementSystem.moveCircle(
          enemy.group.position.x,
          enemy.group.position.z,
          dx * inverse * enemy.archetype.speed * delta,
          dz * inverse * enemy.archetype.speed * delta,
          enemy.archetype.colliderRadius,
          this.movementResult,
        );
        enemy.group.position.x = this.movementResult.x;
        enemy.group.position.z = this.movementResult.z;
      }
    }
  }

  private updateProjectiles(delta: number): void {
    for (const projectile of this.projectiles) {
      if (!projectile.active) continue;
      projectile.life -= delta;
      this.projectilePrevious.copy(projectile.mesh.position);
      projectile.mesh.position.addScaledVector(projectile.velocity, delta);
      projectile.mesh.rotation.x += delta * 5;
      projectile.mesh.rotation.y += delta * 7;

      if (projectile.life <= 0) {
        projectile.active = false;
        projectile.attackToken = null;
        projectile.mesh.visible = false;
        continue;
      }

      if (this.collisionSystem.segmentHitsAnyObstacle(
        this.projectilePrevious.x,
        this.projectilePrevious.z,
        projectile.mesh.position.x,
        projectile.mesh.position.z,
        projectile.radius,
      )) {
        projectile.active = false;
        projectile.attackToken = null;
        projectile.mesh.visible = false;
        continue;
      }

      if (this.worldEnvironment?.hitProp(
        this.projectilePrevious.x,
        this.projectilePrevious.z,
        projectile.mesh.position.x,
        projectile.mesh.position.z,
        projectile.radius,
        this.propHitPosition,
      )) {
        projectile.active = false;
        projectile.attackToken = null;
        projectile.mesh.visible = false;
        this.spawnBurst(this.propHitPosition, 16);
        this.score += 12;
        if (this.score > this.bestScore) {
          this.bestScore = this.score;
          this.writeBestScore();
        }
        this.mana = Math.min(this.maxMana, this.mana + 3);
        this.playTone(820, 0.07, 'triangle');
        this.emitSnapshot();
        continue;
      }

      for (let index = this.enemies.length - 1; index >= 0; index -= 1) {
        const enemy = this.enemies[index];
        if (!enemy) continue;
        const hit = this.collisionSystem.segmentIntersectsCircle(
          this.projectilePrevious.x,
          this.projectilePrevious.z,
          projectile.mesh.position.x,
          projectile.mesh.position.z,
          enemy.group.position.x,
          enemy.group.position.z,
          ENEMY_COLLIDER_RADIUS + projectile.radius,
        );
        if (!hit) continue;

        const hitApplied = projectile.attackToken !== null &&
          this.damageSystem.apply(enemy, projectile.damage, projectile.attackToken);
        projectile.active = false;
        projectile.attackToken = null;
        projectile.mesh.visible = false;
        if (hitApplied) {
          this.spawnBurst(enemy.group.position, 8);
          this.playTone(300, 0.055, 'sine');
          if (enemy.health <= 0) this.defeatEnemy(index);
        }
        break;
      }
    }
  }

  private updateParticles(delta: number): void {
    for (const particle of this.particles) {
      if (!particle.active) continue;
      particle.life -= delta;
      if (particle.life <= 0) {
        particle.active = false;
        particle.mesh.visible = false;
        continue;
      }
      particle.velocity.y -= delta * 2.1;
      particle.mesh.position.addScaledVector(particle.velocity, delta);
      particle.mesh.scale.setScalar(Math.max(0.025, particle.life / particle.maxLife) * 0.9);
    }
  }

  private updateCamera(delta: number): void {
    const targetX = this.player.position.x * 0.34;
    const targetZ = 25.8 + this.player.position.z * 0.34;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetX, 2.8, delta);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetZ, 2.8, delta);
    this.cameraLookAt.set(this.player.position.x * 0.24, 0, this.player.position.z * 0.24);
    this.camera.lookAt(this.cameraLookAt);
  }

  private updateWaveTimer(delta: number): void {
    if (this.enemies.length > 0 || this.phase !== 'playing') return;
    if (this.waveDelay < 0) {
      this.waveDelay = 2.4;
      this.onSignal({ type: 'toast', text: 'Волна отражена. Разлом собирает новую тень…', tone: 'success' });
    }
    this.waveDelay -= delta;
    if (this.waveDelay <= 0) this.spawnWave();
  }

  private spawnWave(): void {
    this.wave += 1;
    const isBossWave = this.wave % 5 === 0;
    const count = isBossWave ? Math.min(1 + Math.floor(this.wave / 5), 4) : Math.min(2 + this.wave, 8);
    let spawnedBoss = false;

    for (let index = 0; index < count; index += 1) {
      const archetype = isBossWave && !spawnedBoss
        ? ENEMY_ARCHETYPES.warden
        : this.wave >= 2 && (index + this.wave) % 3 === 0
          ? ENEMY_ARCHETYPES.brute
          : ENEMY_ARCHETYPES.stalker;
      if (archetype.id === 'warden') spawnedBoss = true;

      let spawnFound = false;
      for (let attempt = 0; attempt < 8 && !spawnFound; attempt += 1) {
        const angle = (Math.PI * 2 * (index + attempt * 0.23)) / count + Math.random() * 0.32;
        const radius = 11.5 + Math.random() * 3.2;
        const desiredX = Math.cos(angle) * radius;
        const desiredZ = Math.sin(angle) * radius;
        spawnFound = this.movementSystem.findSafePosition(
          desiredX,
          desiredZ,
          archetype.colliderRadius,
          this.spawnResult,
        );
      }
      if (!spawnFound) continue;
      this.metaProgression.unlockCodexEntry(archetype.id);

      const group = new THREE.Group();
      const core = new THREE.Mesh(
        this.enemyGeometry,
        archetype.id === 'warden' || archetype.id === 'brute'
          ? this.enemyMaterialB
          : this.enemyMaterialA,
      );
      core.scale.set(1, archetype.id === 'warden' ? 1.6 : 1.18, 1);
      const shell = new THREE.Mesh(this.relicGeometry, this.enemyGlowMaterial);
      shell.scale.setScalar(archetype.id === 'warden' ? 0.7 : 0.48);
      shell.rotation.set(0.4, 0.2, 0.3);
      group.add(core, shell);
      this.decorateEnemyCore(core, archetype);
      group.scale.setScalar(archetype.modelScale);
      this.applyShadowFlags(group);

      const warning = new THREE.Mesh(this.warningGeometry, this.warningMaterial);
      warning.rotation.x = -Math.PI / 2;
      warning.position.y = 0.045;
      warning.visible = false;

      group.position.set(this.spawnResult.x, 0, this.spawnResult.z);
      this.scene.add(group);
      this.scene.add(warning);

      const waveHealthBonus = archetype.id === 'warden' ? 0 : Math.max(0, this.wave - 1) * 9;
      this.enemies.push({
        group,
        core,
        warning,
        archetype,
        ai: this.enemyAI.createState(archetype, 0.7 + Math.random() * 1.0),
        health: archetype.health + waveHealthBonus,
        phase: Math.random() * Math.PI * 2,
      });
    }

    this.onSignal({
      type: 'toast',
      text: isBossWave
        ? 'Разлом пробуждает стража. Следи за большим предупреждением!'
        : 'Волна ' + this.wave + ' — сущности чувствуют твоё присутствие.',
      tone: isBossWave ? 'danger' : 'info',
    });
    this.emitSnapshot(true);
    this.playTone(isBossWave ? 180 : 520, isBossWave ? 0.42 : 0.2, 'triangle');
  }

  private decorateEnemyCore(
    core: THREE.Mesh,
    archetype: Readonly<EnemyArchetype>,
  ): void {
    const waistRing = new THREE.Mesh(
      this.floorRingGeometry,
      archetype.id === 'stalker' ? this.enemyGlowMaterial : this.projectileMaterial,
    );
    waistRing.rotation.x = Math.PI / 2;
    waistRing.position.y = -0.22;
    waistRing.scale.setScalar(archetype.id === 'warden' ? 1.34 : archetype.id === 'brute' ? 0.96 : 0.72);
    core.add(waistRing);

    if (archetype.id === 'stalker') {
      for (let index = 0; index < 3; index += 1) {
        const angle = (Math.PI * 2 * index) / 3;
        const shard = new THREE.Mesh(this.relicGeometry, this.enemyGlowMaterial);
        shard.scale.set(0.2, 0.42, 0.2);
        shard.position.set(Math.cos(angle) * 0.78, Math.sin(angle * 2) * 0.16, Math.sin(angle) * 0.78);
        shard.rotation.set(0.35 + index * 0.2, angle, -0.24);
        core.add(shard);
      }

      const eye = new THREE.Mesh(this.projectileGeometry, this.enemyGlowMaterial);
      eye.scale.setScalar(0.34);
      eye.position.set(0, 0.08, 0.76);
      core.add(eye);
      return;
    }

    if (archetype.id === 'brute') {
      for (const side of [-1, 1]) {
        const shoulder = new THREE.Mesh(this.relicGeometry, this.enemyMaterialB);
        shoulder.scale.set(0.42, 0.7, 0.36);
        shoulder.position.set(side * 0.72, 0.36, 0);
        shoulder.rotation.z = side * -0.28;
        core.add(shoulder);

        const horn = new THREE.Mesh(this.relicGeometry, this.projectileMaterial);
        horn.scale.set(0.17, 0.5, 0.17);
        horn.position.set(side * 0.58, 0.82, 0.08);
        horn.rotation.z = side * -0.48;
        core.add(horn);
      }
      return;
    }

    const crownRing = new THREE.Mesh(this.floorRingGeometry, this.enemyGlowMaterial);
    crownRing.position.y = 0.92;
    crownRing.scale.setScalar(1.05);
    core.add(crownRing);

    const verticalHalo = new THREE.Mesh(this.floorRingGeometry, this.projectileMaterial);
    verticalHalo.position.set(0, 0.18, 0);
    verticalHalo.scale.setScalar(1.18);
    core.add(verticalHalo);

    for (let index = 0; index < 6; index += 1) {
      const angle = (Math.PI * 2 * index) / 6;
      const crownShard = new THREE.Mesh(
        this.relicGeometry,
        index % 2 === 0 ? this.enemyGlowMaterial : this.projectileMaterial,
      );
      crownShard.scale.set(0.24, 0.62, 0.24);
      crownShard.position.set(Math.cos(angle) * 0.72, 1.08, Math.sin(angle) * 0.72);
      crownShard.rotation.set(0.2, angle, -0.32);
      core.add(crownShard);
    }

    const crownTip = new THREE.Mesh(this.relicGeometry, this.enemyGlowMaterial);
    crownTip.scale.set(0.28, 0.82, 0.28);
    crownTip.position.y = 1.62;
    core.add(crownTip);
  }

  private defeatEnemy(index: number): void {
    const enemy = this.enemies[index];
    if (!enemy) return;
    this.spawnBurst(enemy.group.position, 18);
    this.enemyAI.defeat(enemy.ai);
    this.scene.remove(enemy.group);
    this.scene.remove(enemy.warning);
    this.enemies.splice(index, 1);
    this.runKills += 1;
    if (enemy.archetype.id === 'warden') this.runBossKills += 1;
    this.score += 35;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.writeBestScore();
    }
    this.mana = Math.min(this.maxMana, this.mana + 7);
    this.progression.gainExperience(enemy.archetype.experienceReward);
    if (this.progression.pendingLevelUps > 0) this.openUpgradePhase();
    this.onSignal({ type: 'toast', text: 'Эфирная сущность рассеяна · +35 осколков', tone: 'success' });
    this.playTone(740, 0.13, 'sine');
    this.emitSnapshot(true);
  }

  private damagePlayer(amount: number): void {
    if (this.invulnerability > 0 || this.phase !== 'playing') return;
    this.health = Math.max(0, this.health - amount);
    this.invulnerability = 0.38;
    this.animationController.trigger('hurt');
    this.loadedWizardModel?.play('hit');
    this.onSignal({ type: 'toast', text: 'Эхо разлома коснулось тебя: −' + amount, tone: 'danger' });
    this.playTone(110, 0.2, 'triangle');
    if (this.health <= 0) {
      this.animationController.trigger('death');
      this.loadedWizardModel?.play('death');
      this.transitionPhase('game-over');
      this.input.clear();
      if (!this.runRewardClaimed) {
        const reward = this.metaProgression.recordRun({
          score: this.score,
          kills: this.runKills,
          bossKills: this.runBossKills,
          wave: this.wave,
        });
        this.runReward = reward;
        this.runRewardClaimed = true;
        this.bestScore = this.metaProgression.getSnapshot().bestScore;
        this.onSignal({
          type: 'toast',
          text: 'Забег завершён · получено ' + reward + ' печатей эфира.',
          tone: 'success',
        });
      }
      this.onSignal({ type: 'toast', text: 'Свет мага угас. Разлом остался открытым.', tone: 'danger' });
    }
    this.emitSnapshot(true);
  }

  private cast(): void {
    if (this.phase !== 'playing' || this.castCooldown > 0 || this.mana < ETHER_BOLT.manaCost) return;
    const direction = this.tempVector.subVectors(this.aimPoint, this.player.position).setY(0);
    if (direction.lengthSq() < 0.01) direction.set(0, 0, -1);
    direction.normalize();

    const projectile = this.projectiles.find((entry) => !entry.active);
    if (!projectile) return;
    projectile.active = true;
    projectile.life = ETHER_BOLT.lifetimeSeconds;
    projectile.damage = ETHER_BOLT.damage + this.boltDamageBonus;
    projectile.radius = ETHER_BOLT.radius;
    projectile.attackToken = this.damageSystem.createAttackToken();
    projectile.velocity.copy(direction).multiplyScalar(ETHER_BOLT.speed);
    projectile.mesh.position.set(
      this.player.position.x + direction.x * 0.82,
      1.12,
      this.player.position.z + direction.z * 0.82,
    );
    projectile.mesh.visible = true;
    projectile.mesh.scale.setScalar(1);
    this.mana -= ETHER_BOLT.manaCost;
    this.castCooldown = ETHER_BOLT.cooldownSeconds * this.cooldownMultiplier;
    this.animationController.trigger('cast');
    this.loadedWizardModel?.play('cast');
    this.playTone(580, 0.11, 'sine');
    this.emitSnapshot();
  }

  private castNova(): void {
    if (
      this.phase !== 'playing' ||
      this.specialCooldown > 0 ||
      this.mana < AETHER_NOVA.manaCost
    ) return;

    this.mana -= AETHER_NOVA.manaCost;
    this.specialCooldown = AETHER_NOVA.cooldownSeconds * this.cooldownMultiplier;
    this.novaLife = AETHER_NOVA.effectDurationSeconds;
    this.novaMesh.position.set(this.player.position.x, 0.075, this.player.position.z);
    this.novaMesh.scale.setScalar(0.35);
    this.novaMaterial.opacity = 0.84;
    this.novaMesh.visible = true;

    const attackToken = this.damageSystem.createAttackToken();
    const novaRadius = AETHER_NOVA.radius + this.novaRadiusBonus;
    const radiusSq = novaRadius * novaRadius;
    for (let index = this.enemies.length - 1; index >= 0; index -= 1) {
      const enemy = this.enemies[index];
      if (!enemy) continue;
      const dx = enemy.group.position.x - this.player.position.x;
      const dz = enemy.group.position.z - this.player.position.z;
      if (dx * dx + dz * dz > radiusSq) continue;
      if (!this.damageSystem.apply(enemy, AETHER_NOVA.damage + this.novaDamageBonus, attackToken)) continue;
      this.spawnBurst(enemy.group.position, 14);
      if (enemy.health <= 0) this.defeatEnemy(index);
    }

    this.animationController.trigger('cast');
    this.loadedWizardModel?.play('cast');
    this.playTone(260, 0.28, 'sawtooth');
    this.onSignal({
      type: 'toast',
      text: 'Эфирный импульс рассеял ближайшие тени.',
      tone: 'success',
    });
    this.emitSnapshot(true);
  }

  private updateNova(delta: number): void {
    if (this.novaLife <= 0) return;
    this.novaLife = Math.max(0, this.novaLife - delta);
    const progress = 1 - this.novaLife / AETHER_NOVA.effectDurationSeconds;
    const targetScale = (AETHER_NOVA.radius + this.novaRadiusBonus) / 0.82;
    this.novaMesh.scale.setScalar(THREE.MathUtils.lerp(0.35, targetScale, progress));
    this.novaMaterial.opacity = 0.84 * (1 - progress);
    if (this.novaLife <= 0) this.novaMesh.visible = false;
  }

  private spawnBurst(position: THREE.Vector3, amount: number): void {
    const qualityScale = this.quality === 'low' ? 0.45 : this.quality === 'medium' ? 0.75 : 1;
    const targetAmount = Math.max(1, Math.floor(amount * qualityScale));
    let created = 0;
    for (const particle of this.particles) {
      if (particle.active) continue;
      particle.active = true;
      particle.life = 0.42 + Math.random() * 0.38;
      particle.maxLife = particle.life;
      particle.mesh.visible = true;
      particle.mesh.position.set(
        position.x + (Math.random() - 0.5) * 0.36,
        Math.max(0.25, position.y + 0.8),
        position.z + (Math.random() - 0.5) * 0.36,
      );
      particle.velocity.set(
        (Math.random() - 0.5) * 7.5,
        2 + Math.random() * 5,
        (Math.random() - 0.5) * 7.5,
      );
      particle.mesh.scale.setScalar(0.85);
      created += 1;
      if (created >= targetAmount) break;
    }
  }

  private createPools(): void {
    for (let index = 0; index < 24; index += 1) {
      const mesh = new THREE.Mesh(this.projectileGeometry, this.projectileMaterial);
      mesh.visible = false;
      this.scene.add(mesh);
      this.projectiles.push({ mesh, velocity: new THREE.Vector3(), life: 0, active: false, damage: ETHER_BOLT.damage, radius: ETHER_BOLT.radius, attackToken: null });
    }
    for (let index = 0; index < 72; index += 1) {
      const mesh = new THREE.Mesh(this.particleGeometry, this.particleMaterial);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        active: false,
      });
    }
  }

  private createWorld(): void {
    this.worldEnvironment = new ArenaBuilder().build(this.scene);
  }

  private createPlayer(): WizardRig {
    this.wizardVisual = this.wizardBuilder.build();
    return this.wizardVisual.rig;
  }

  private async loadOptionalWizardModel(): Promise<void> {
    const modelUrl = new URL(`${import.meta.env.BASE_URL}models/wizard.glb`, window.location.href).toString();
    try {
      const instance = await this.modelLibrary.load(modelUrl, 2.8);
      if (this.disposed) {
        instance.dispose();
        return;
      }

      const staff = this.wizardVisual?.rig.staff;
      if (!staff || !instance.attachToSocket('RightHand', staff)) {
        instance.dispose();
        return;
      }

      staff.position.set(0.02, -0.12, 0.06);
      staff.rotation.set(0, 0, 0);
      this.player.add(instance.root);
      if (this.wizardVisual) this.wizardVisual.proceduralRoot.visible = false;
      this.loadedWizardModel = instance;
      instance.play('idle', 0);
    } catch {
      // The bundled procedural wizard remains the complete offline fallback.
    }
  }

  private makeStandard(parameters: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    const material = new THREE.MeshStandardMaterial(parameters);
    this.materials.add(material);
    return material;
  }

  private makeBasic(parameters: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial {
    const material = new THREE.MeshBasicMaterial(parameters);
    this.materials.add(material);
    return material;
  }

  private trackGeometry<T extends THREE.BufferGeometry>(geometry: T): T {
    this.geometries.add(geometry);
    return geometry;
  }

  private pixelRatioForQuality(): number {
    const cap = this.quality === 'low' ? 1 : this.quality === 'medium' ? 1.5 : 1.75;
    return Math.min(window.devicePixelRatio || 1, cap);
  }

  private applyShadowFlags(root: THREE.Object3D): void {
    const enabled = this.quality !== 'low';
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.castShadow = enabled;
      object.receiveShadow = enabled;
    });
  }

  private configureShadowQuality(): void {
    const enabled = this.quality !== 'low';
    const mapSize = this.quality === 'high' ? 2048 : 1024;
    this.renderer.shadowMap.enabled = enabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = enabled;

    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = enabled;
        object.receiveShadow = enabled;
      }
      if (object instanceof THREE.DirectionalLight && object.castShadow) {
        object.shadow.mapSize.set(mapSize, mapSize);
        object.shadow.camera.updateProjectionMatrix();
      }
    });
  }

  private configurePostProcessing(): void {
    this.disposePostProcessing();
    if (this.quality !== 'high') return;

    try {
      const width = Math.max(1, this.host.clientWidth || window.innerWidth);
      const height = Math.max(1, this.host.clientHeight || window.innerHeight);
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.5, 0.42, 0.82);
      composer.addPass(bloom);
      composer.setSize(width, height);
      this.composer = composer;
      this.bloomPass = bloom;
    } catch {
      this.disposePostProcessing();
      this.quality = 'medium';
      this.metaProgression.setQuality('medium');
      this.worldEnvironment?.setQuality('medium');
      this.renderer.setPixelRatio(this.pixelRatioForQuality());
      this.configureShadowQuality();
      this.resize();
    }
  }

  private handleContextLost = (event: Event): void => {
    event.preventDefault();
    if (this.contextLost || this.disposed) return;
    this.contextLost = true;
    this.input.clear();
    this.pauseManager.setPaused(true);
    this.onSignal({
      type: 'toast',
      text: 'Графический контекст потерян. Забег приостановлен.',
      tone: 'danger',
    });
  };

  private handleContextRestored = (): void => {
    if (!this.contextLost || this.disposed) return;
    this.contextLost = false;
    this.renderer.resetState();
    this.configureShadowQuality();
    this.configurePostProcessing();
    this.pauseManager.setPaused(this.phase !== 'playing');
    this.onSignal({
      type: 'toast',
      text: 'Графический контекст восстановлен.',
      tone: 'success',
    });
    this.emitSnapshot(true);
  };

  private disposePostProcessing(): void {
    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.bloomPass = null;
    this.composer = null;
  }

  private renderFrame(): void {
    if (this.contextLost) return;

    if (this.phase === 'menu') {
      const now = performance.now() / 1000;
      const rawDelta = this.lastMenuFrameAt > 0 ? now - this.lastMenuFrameAt : 0;
      const delta = Math.min(0.05, Math.max(0, rawDelta));
      this.lastMenuFrameAt = now;
      this.menuVisualTime += delta;
      this.worldEnvironment?.update(this.menuVisualTime, delta);
      this.wizardVisual?.update(delta, this.menuVisualTime);
      this.animationController.update(delta, this.menuVisualTime);
      this.loadedWizardModel?.update(delta);
      this.camera.position.x = Math.sin(this.menuVisualTime * 0.13) * 0.42;
      this.camera.position.y = 25 + Math.sin(this.menuVisualTime * 0.17) * 0.18;
      this.cameraLookAt.set(0, 0, 0);
      this.camera.lookAt(this.cameraLookAt);
    } else {
      this.lastMenuFrameAt = 0;
    }

    if (!this.composer) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    try {
      this.composer.render();
    } catch {
      // Shader or render-target failures can surface only on the first frame.
      // Drop the optional post-processing path and keep the base scene playable.
      this.disposePostProcessing();
      this.quality = 'medium';
      this.metaProgression.setQuality('medium');
      this.worldEnvironment?.setQuality('medium');
      this.renderer.setPixelRatio(this.pixelRatioForQuality());
      this.configureShadowQuality();
      this.resize();
      this.renderer.render(this.scene, this.camera);
      this.emitSnapshot(true);
    }
  }

  private readonly resize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.host.clientWidth || window.innerWidth);
    const height = Math.max(1, this.host.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(this.pixelRatioForQuality());
    this.composer?.setSize(width, height);
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    const bounds = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
    this.raycaster.ray.intersectPlane(this.groundPlane, this.aimPoint);
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (this.phase !== 'playing') return;
    if (event.button === 2) {
      event.preventDefault();
      this.castNova();
      return;
    }
    if (event.button !== 0) return;
    this.handlePointerMove(event);
    this.cast();
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'Escape') {
      event.preventDefault();
      this.togglePause();
      return;
    }
    if (event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) this.cast();
      return;
    }
    if (event.code === 'KeyE') {
      event.preventDefault();
      if (!event.repeat) this.castNova();
      return;
    }
    if (this.phase !== 'playing') return;
    this.input.keyDown(event.code, event.repeat);
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.input.keyUp(event.code);
  };

  private readonly handleBlur = (): void => {
    this.input.clear();
  };

  private emitSnapshot(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastSnapshotAt < 100) return;
    if (!force && this.lastSnapshotPhase !== this.phase && this.phase !== 'playing') return;
    this.lastSnapshotAt = now;
    this.lastSnapshotPhase = this.phase;
    this.onSnapshot({
      phase: this.phase,
      health: this.health,
      maxHealth: this.maxHealth,
      mana: this.mana,
      maxMana: this.maxMana,
      score: this.score,
      kills: this.runKills,
      runReward: this.runReward,
      bestScore: this.bestScore,
      wave: this.wave,
      enemies: this.enemies.length,
      ...this.progression.getSnapshot(),
      meta: this.metaProgression.getSnapshot(),
    });
  }

  private applyMetaBonuses(): void {
    const bonuses = this.metaProgression.getStartingBonuses();
    this.maxHealth = 100 + bonuses.maxHealth;
    this.maxMana = 100 + bonuses.maxMana;
    this.boltDamageBonus = bonuses.boltDamage;
    this.health = this.maxHealth;
    this.mana = this.maxMana;
  }

  private writeBestScore(): void {
    this.metaProgression.setBestScore(this.bestScore);
  }

  private playTone(frequency: number, duration: number, wave: OscillatorType): void {
    this.audioManager.playTone(frequency, duration, wave);
  }}