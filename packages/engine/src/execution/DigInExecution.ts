import { TileRef } from "@openfront/engine-api/game/GameMap";
import {
  zInt,
  zPlayerRef,
  zTile,
} from "@openfront/engine-lib/snapshot/SnapshotType";
import { z } from "zod";
import { Execution, Game, Player } from "../game/Game";
import { execSnapshotType } from "../snapshot/ExecutionSnapshot";
import type {
  ExecRecord,
  SnapshotReader,
  SnapshotWriter,
} from "../snapshot/SnapshotContext";

/**
 * Digging in, the defensive mirror of a blitz: part of the player's troops
 * leave to hold the ground around one of their tiles for a while, which makes
 * it costly to attack (see AttackExecution). They die with the land they
 * hold, and the survivors return when the time is up.
 */
export class DigInExecution implements Execution {
  private active = true;
  private mg: Game;
  /** Troops sent, and those still alive. */
  private sent = 0;
  private garrison = 0;
  /** Tiles held in the area at the start. */
  private startTiles = 0;
  private endsAt = 0;

  constructor(
    private player: Player,
    private tile: TileRef,
  ) {}

  init(mg: Game, ticks: number): void {
    this.mg = mg;
    if (!this.canDigIn()) {
      this.active = false;
      return;
    }
    this.sent = this.player.removeTroops(
      this.player.troops() * mg.config().digInTroopShare(),
    );
    if (this.sent === 0) {
      this.active = false;
      return;
    }
    this.garrison = this.sent;
    this.startTiles = this.tilesHeld();
    this.endsAt = ticks + mg.config().digInDuration();
    this.player.setDigInTile(this.tile);
  }

  private canDigIn(): boolean {
    return (
      this.mg.config().blitzkrieg() &&
      this.player.isAlive() &&
      this.player.digInTile() === null &&
      this.mg.isValidRef(this.tile) &&
      this.mg.owner(this.tile) === this.player
    );
  }

  tick(ticks: number): void {
    // The garrison never grows back when land is retaken.
    this.garrison = Math.min(
      this.garrison,
      Math.floor((this.sent * this.tilesHeld()) / this.startTiles),
    );
    if (this.player.isAlive() && this.garrison > 0 && ticks < this.endsAt) {
      return;
    }
    if (this.player.isAlive()) this.player.addTroops(this.garrison);
    this.player.setDigInTile(null);
    this.active = false;
  }

  /** The player's tiles within range of the centre. */
  private tilesHeld(): number {
    const map = this.mg.map();
    const range = this.mg.config().digInRange();
    const owner = this.player.smallID();
    const cx = map.x(this.tile);
    const cy = map.y(this.tile);
    let held = 0;
    for (let dy = -range; dy <= range; dy++) {
      for (let dx = -range; dx <= range; dx++) {
        if (
          dx * dx + dy * dy <= range * range &&
          map.isValidCoord(cx + dx, cy + dy) &&
          map.ownerID(map.ref(cx + dx, cy + dy)) === owner
        ) {
          held++;
        }
      }
    }
    return held;
  }

  isActive(): boolean {
    return this.active;
  }

  activeDuringSpawnPhase(): boolean {
    return false;
  }

  snapshot(w: SnapshotWriter): ExecRecord {
    return DigInExecutionSnapshot.write({
      active: this.active,
      initialized: this.mg !== undefined,
      player: w.player(this.player),
      tile: this.tile,
      sent: this.sent,
      garrison: this.garrison,
      startTiles: this.startTiles,
      endsAt: this.endsAt,
    });
  }

  restoreSnapshot(s: DigInState, r: SnapshotReader): void {
    this.active = s.active;
    if (s.initialized) this.mg = r.game;
    this.player = r.player(s.player);
    this.tile = s.tile;
    this.sent = s.sent;
    this.garrison = s.garrison;
    this.startTiles = s.startTiles;
    this.endsAt = s.endsAt;
  }
}

const DigInStateSchema = z.object({
  active: z.boolean(),
  initialized: z.boolean(),
  player: zPlayerRef(),
  tile: zTile(),
  sent: zInt(),
  garrison: zInt(),
  startTiles: zInt(),
  endsAt: zInt(),
});
type DigInState = z.infer<typeof DigInStateSchema>;

export const DigInExecutionSnapshot = execSnapshotType({
  name: "DigIn",
  version: 1,
  schema: DigInStateSchema,
  cls: () => DigInExecution,
});
