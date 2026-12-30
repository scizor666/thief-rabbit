export type Difficulty = 'normal' | 'hard';

export interface Tuning {
  foxPatrol: number; foxChase: number; sight: number; halfAngle: number;
  /** Seconds the rabbit must stay in view before the fox is sure. */
  spotTime: number; hearing: number; pullTime: number; foxHp: number;
  /** After a bonk she cannot be hurt again for this long. */
  bonkGuard: number; stun: number; searchTime: number;
}

export const TUNING: Record<Difficulty, Tuning> = {
  normal: { foxPatrol: 2.4, foxChase: 4.9, sight: 12, halfAngle: 0.62, spotTime: 0.7, hearing: 24, pullTime: 1.2, foxHp: 30, bonkGuard: 1.8, stun: 1.0, searchTime: 3 },
  hard: { foxPatrol: 3.9, foxChase: 6.9, sight: 19, halfAngle: 0.8, spotTime: 0.3, hearing: 60, pullTime: 1.8, foxHp: 45, bonkGuard: 2.4, stun: 0.6, searchTime: 6 },
};

export const HALF = 40;            // the lawn runs from -HALF to HALF
export const RABBIT_SPEED = 5.6;
export const DASH_SPEED = 10.5;
export const DASH_TIME = 2;
export const BOOSTS = 5;
export const HEARTS = 3;
export const NEED = 2;
export const CARROTS = 5;
export const GRAVITY = 22;
export const JUMP_V = 10.2;      // high enough to land on top of the fox's head
export const RABBIT_R = 0.45;
export const FOX_R = 0.6;
export const FOX_TOP = 1.8;        // top of her head: a falling rabbit lands here
export const FOX_BONK = 1.35;      // lower than this he bumps into her instead
export const STAND = 0.98;         // how far from a carrot he stands while pulling
/** Models never get closer to a carrot than this. */
export const RABBIT_CARROT = 0.8;
export const FOX_CARROT = 1.1;
export const SAFE_TIME = 3;        // protection after being caught
