import type { NukeTelegraphData, PlayerState } from "../../types";
import { classifyOwner } from "./NukeTelegraphs";

/** A circle for each patch of ground a player is dug in on. */
export function extractDigIns(
  players: ReadonlyMap<number, PlayerState>,
  mapW: number,
  range: number,
  localPlayerID: number,
  relationMatrix: Uint8Array | undefined,
  relationSize: number,
): NukeTelegraphData[] {
  const out: NukeTelegraphData[] = [];
  for (const p of players.values()) {
    if (p.digInTile === null || !p.isAlive) continue;
    out.push({
      x: p.digInTile % mapW,
      y: Math.floor(p.digInTile / mapW),
      innerRadius: range,
      outerRadius: range,
      relation: classifyOwner(
        p.smallID,
        localPlayerID,
        relationMatrix,
        relationSize,
      ),
    });
  }
  return out;
}
