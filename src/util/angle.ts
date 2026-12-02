/** Kürzeste Drehung von einem Winkel zum anderen (−π … π). */
export function angleDelta(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}
