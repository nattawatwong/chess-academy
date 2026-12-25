export interface AiLevel {
  id: string;
  name: string;
  rank: string;
  elo: string;
  description: string;
  skill: number;
  limitStrength: boolean;
  uciElo?: number;
  depth?: number;
  movetime?: number;
  randomChance: number;
}

export const AI_LEVELS: AiLevel[] = [
  {
    id: 'novice',
    name: 'มือใหม่หัดเดิน',
    rank: 'ระดับ 1',
    elo: '~500',
    description: 'เดินหมากช้า ๆ พลาดบ่อย เหมาะกับคนที่เพิ่งรู้กติกา',
    skill: 0,
    limitStrength: false,
    depth: 1,
    movetime: 120,
    randomChance: 0.45,
  },
  {
    id: 'beginner',
    name: 'เริ่มต้น',
    rank: 'ระดับ 2',
    elo: '~800',
    description: 'รู้จักกินหมากและป้องกันตัวบ้าง แต่ยังเปิดช่องให้คุณโจมตี',
    skill: 2,
    limitStrength: false,
    depth: 2,
    movetime: 160,
    randomChance: 0.25,
  },
  {
    id: 'casual',
    name: 'พอเล่นเป็น',
    rank: 'ระดับ 3',
    elo: '~1100',
    description: 'มองเห็น tactic ง่าย ๆ และลงโทษความผิดพลาดเล็กน้อยได้',
    skill: 5,
    limitStrength: false,
    depth: 3,
    movetime: 260,
    randomChance: 0.08,
  },
  {
    id: 'intermediate',
    name: 'ปานกลาง',
    rank: 'ระดับ 4',
    elo: '~1500',
    description: 'คู่ซ้อมที่จริงจัง ต้องเล่นอย่างมีแผนจึงจะเอาชนะได้',
    skill: 9,
    limitStrength: false,
    depth: 6,
    movetime: 360,
    randomChance: 0,
  },
  {
    id: 'advanced',
    name: 'เก่ง',
    rank: 'ระดับ 5',
    elo: '~1900',
    description: 'แข็งแกร่งระดับนักเล่นสโมสร ลงโทษทุกความพลาดร้ายแรง',
    skill: 13,
    limitStrength: false,
    movetime: 520,
    randomChance: 0,
  },
  {
    id: 'expert',
    name: 'ขั้นสูง',
    rank: 'ระดับ 6',
    elo: '~2200',
    description: 'ฝีมือระดับปรมาจารย์ การเดินแม่นยำทุกช่วงเกม',
    skill: 20,
    limitStrength: true,
    uciElo: 2200,
    movetime: 720,
    randomChance: 0,
  },
  {
    id: 'master',
    name: 'มาสเตอร์',
    rank: 'ระดับ 7',
    elo: '~2700',
    description: 'สุดยอดคู่ซ้อม เอาชนะได้ยากมากแม้กับผู้เล่นระดับสูง',
    skill: 20,
    limitStrength: true,
    uciElo: 2700,
    movetime: 950,
    randomChance: 0,
  },
  {
    id: 'unlimited',
    name: 'ไม่จำกัด',
    rank: 'ระดับ 8',
    elo: 'เต็มพลัง',
    description: 'Stockfish 19 ที่ไม่ลดความแข็งแกร่งใด ๆ — แข็งแกร่งที่สุดเท่าที่เอนจินทำได้',
    skill: 20,
    limitStrength: false,
    movetime: 1300,
    randomChance: 0,
  },
];

export function getLevel(id: string): AiLevel {
  return AI_LEVELS.find((l) => l.id === id) ?? AI_LEVELS[2];
}
