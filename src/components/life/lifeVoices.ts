// One voice per character of "Sống ở Nhật" (pure data, unit-tested): a neural voice of the right gender,
// then pitch and tempo tuned to the person's age and temper, so no two people in town sound the same.

export interface CastVoice { female: boolean; age: number; voice: string; hz: number; rate: number; vi: string }

const F = { nanami: 'ja-JP-NanamiNeural', aoi: 'ja-JP-AoiNeural', mayu: 'ja-JP-MayuNeural', shiori: 'ja-JP-ShioriNeural' };
const M = { keita: 'ja-JP-KeitaNeural', daichi: 'ja-JP-DaichiNeural', naoki: 'ja-JP-NaokiNeural' };

export const CAST_VOICE: Record<string, CastVoice> = {
  tanaka: { female: false, age: 42, voice: M.naoki, hz: 0, rate: 0.97, vi: 'nam trung niên, điềm đạm' },
  kanri: { female: true, age: 63, voice: F.nanami, hz: -22, rate: 0.88, vi: 'nữ lớn tuổi, chậm rãi' },
  yamamoto: { female: false, age: 51, voice: M.daichi, hz: -14, rate: 0.98, vi: 'nam trung niên, trầm, dứt khoát' },
  sato: { female: true, age: 24, voice: F.aoi, hz: 0, rate: 1, vi: 'nữ trẻ, tươi tắn' },
  tenin: { female: true, age: 21, voice: F.mayu, hz: 10, rate: 1.04, vi: 'nữ trẻ, nhanh nhẹn' },
  tonari: { female: true, age: 74, voice: F.shiori, hz: -26, rate: 0.84, vi: 'bà cụ, giọng thấp và chậm' },
  shokuin: { female: false, age: 35, voice: M.naoki, hz: 12, rate: 1, vi: 'nam công chức, rõ ràng' },
  isha: { female: false, age: 56, voice: M.keita, hz: -18, rate: 0.9, vi: 'nam lớn tuổi, từ tốn' },
  ekiin: { female: false, age: 27, voice: M.keita, hz: 10, rate: 1.05, vi: 'nam trẻ, dõng dạc' },
  kyokuin: { female: true, age: 38, voice: F.shiori, hz: 0, rate: 0.97, vi: 'nữ trung niên, nhẹ nhàng' },
  tencho: { female: false, age: 47, voice: M.daichi, hz: 4, rate: 1.08, vi: 'nam trung niên, sang sảng' },
  miko: { female: true, age: 19, voice: F.aoi, hz: 18, rate: 0.92, vi: 'thiếu nữ, trong và nhẹ' },
  sensei: { female: true, age: 45, voice: F.nanami, hz: 0, rate: 0.93, vi: 'cô giáo, rõ từng chữ' },
  senpai: { female: false, age: 26, voice: M.keita, hz: 0, rate: 1, vi: 'nam trẻ, thân thiện' },
  shacho: { female: false, age: 67, voice: M.naoki, hz: -24, rate: 0.86, vi: 'nam lớn tuổi, trầm và chậm' },
  fukuten: { female: true, age: 26, voice: F.mayu, hz: -6, rate: 1, vi: 'nữ trẻ, lịch sự' },
  biyoshi: { female: false, age: 31, voice: M.daichi, hz: 16, rate: 1.03, vi: 'nam trẻ, vui vẻ' },
};

/** The player's own voice follows the avatar: gender, and a little higher / lower with body size. */
export function playerVoice(a: { female: boolean; cm?: number }): CastVoice {
  const tall = Math.max(-1, Math.min(1, ((a.cm ?? (a.female ? 156 : 168)) - (a.female ? 156 : 168)) / 20));
  return { female: a.female, age: 22, voice: a.female ? F.nanami : M.keita, hz: Math.round((a.female ? 8 : 6) - tall * 8), rate: 1, vi: 'bạn' };
}
export const voiceOf = (who: string, player?: { female: boolean; cm?: number }): CastVoice =>
  who === 'me' ? playerVoice(player ?? { female: false }) : CAST_VOICE[who] ?? playerVoice({ female: false });
