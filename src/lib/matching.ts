import { User } from '../db/schema';

export interface MatchScore {
  userId: string;
  score: number;
  reasons: string[];
}

export function calculateCompatibility(user1: User, user2: User): number {
  let score = 0;
  const maxScore = 100;

  if (user1.personalityScores && user2.personalityScores) {
    score += calculatePersonalityCompatibility(
      user1.personalityScores,
      user2.personalityScores
    ) * 0.4;
  }

  if (user1.interests && user2.interests) {
    const interestOverlap = calculateInterestOverlap(
      user1.interests,
      user2.interests
    );
    score += interestOverlap * 0.3;
  }

  if (user1.language === user2.language) {
    score += 10;
  }

  if (user1.country && user2.country && user1.country !== user2.country) {
    score += 10;
  }

  return Math.min(score, maxScore);
}

function calculatePersonalityCompatibility(
  scores1: Record<string, number>,
  scores2: Record<string, number>
): number {
  const traits = ['openness', 'conscientiousness', 'extraversion', 'agreeableness', 'neuroticism'];
  let totalDifference = 0;

  for (const trait of traits) {
    const s1 = scores1[trait] ?? 50;
    const s2 = scores2[trait] ?? 50;
    totalDifference += Math.abs(s1 - s2);
  }

  const avgDifference = totalDifference / traits.length;
  return Math.max(0, 40 - avgDifference * 0.4);
}

function calculateInterestOverlap(interests1: string[], interests2: string[]): number {
  if (!interests1.length || !interests2.length) return 0;

  const set1 = new Set(interests1.map(i => i.toLowerCase()));
  const set2 = new Set(interests2.map(i => i.toLowerCase()));

  let overlap = 0;
  for (const interest of set1) {
    if (set2.has(interest)) {
      overlap++;
    }
  }

  return Math.min(30, overlap * 10);
}

export function generateMatchReasons(user1: User, user2: User, score: number): string[] {
  const reasons: string[] = [];

  if (user1.interests && user2.interests) {
    const common = findCommonInterests(user1.interests, user2.interests);
    if (common.length > 0) {
      reasons.push(`Shared interests: ${common.slice(0, 3).join(', ')}`);
    }
  }

  if (user1.personalityType && user2.personalityType) {
    if (areComplementaryTypes(user1.personalityType, user2.personalityType)) {
      reasons.push('Complementary personality types');
    }
  }

  if (user1.language === user2.language) {
    reasons.push(`Both speak ${user1.language}`);
  }

  if (user1.country && user2.country && user1.country !== user2.country) {
    reasons.push(`Different countries: ${user1.country} & ${user2.country} - great for cultural exchange`);
  }

  if (score >= 70) {
    reasons.push('High compatibility score');
  }

  return reasons.length > 0 ? reasons : ['Potential for meaningful connection'];
}

function findCommonInterests(interests1: string[], interests2: string[]): string[] {
  const set2 = new Set(interests2.map(i => i.toLowerCase()));
  return interests1.filter(i => set2.has(i.toLowerCase()));
}

function areComplementaryTypes(type1: string, type2: string): boolean {
  const complementaryPairs = [
    ['ENFP', 'INTJ'], ['INTJ', 'ENFP'],
    ['INFJ', 'ENFP'], ['ENFP', 'INFJ'],
    ['ENTP', 'INFJ'], ['INFJ', 'ENTP'],
    ['INFP', 'ENFJ'], ['ENFJ', 'INFP'],
    ['INTP', 'ENTJ'], ['ENTJ', 'INTP'],
    ['ISFJ', 'ESFP'], ['ESFP', 'ISFJ'],
    ['ISFP', 'ESFJ'], ['ESFJ', 'ISFP'],
    ['ISTJ', 'ESTP'], ['ESTP', 'ISTJ'],
    ['ISTP', 'ESTJ'], ['ESTJ', 'ISTP'],
  ];

  return complementaryPairs.some(
    ([a, b]) => (a === type1 && b === type2) || (a === type2 && b === type1)
  );
}

export function rankMatches(user: User, candidates: User[]): MatchScore[] {
  return candidates
    .filter(c => c.id !== user.id)
    .map(candidate => {
      const score = calculateCompatibility(user, candidate);
      const reasons = generateMatchReasons(user, candidate, score);
      return {
        userId: candidate.id,
        score,
        reasons,
      };
    })
    .sort((a, b) => b.score - a.score);
}
