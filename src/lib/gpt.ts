import OpenAI from 'openai';
import { z } from 'zod';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export const PersonalityAnalysisSchema = z.object({
  type: z.string().describe('MBTI-style personality type (e.g., ENFP, INTJ)'),
  traits: z.object({
    openness: z.number().min(0).max(100),
    conscientiousness: z.number().min(0).max(100),
    extraversion: z.number().min(0).max(100),
    agreeableness: z.number().min(0).max(100),
    neuroticism: z.number().min(0).max(100),
  }),
  interests: z.array(z.string()).describe('Inferred interests from responses'),
  communicationStyle: z.string().describe('How this person prefers to communicate'),
  idealPenpalTraits: z.array(z.string()).describe('Traits that would make a good penpal match'),
  summary: z.string().describe('Brief personality summary'),
});

export type PersonalityAnalysis = z.infer<typeof PersonalityAnalysisSchema>;

export async function analyzePersonality(
  responses: Array<{ question: string; answer: string }>
): Promise<PersonalityAnalysis> {
  const prompt = `Analyze the following personality test responses and provide a comprehensive personality analysis.

Responses:
${responses.map((r, i) => `${i + 1}. Q: ${r.question}\n   A: ${r.answer}`).join('\n\n')}

Provide your analysis in the specified JSON format.`;

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o',
    messages: [
      {
        role: 'system',
        content: `You are a personality psychologist. Analyze responses and return valid JSON matching this exact schema:
{
  "type": "string (MBTI-style type like ENFP, INTJ, etc.)",
  "traits": {
    "openness": number (0-100),
    "conscientiousness": number (0-100),
    "extraversion": number (0-100),
    "agreeableness": number (0-100),
    "neuroticism": number (0-100)
  },
  "interests": ["string array of inferred interests"],
  "communicationStyle": "string describing communication preferences",
  "idealPenpalTraits": ["string array of traits for ideal penpal match"],
  "summary": "brief personality summary"
}`,
      },
      { role: 'user', content: prompt },
    ],
    response_format: { type: 'json_object' },
    temperature: 0.7,
  });

  const content = completion.choices[0]?.message?.content;
  if (!content) {
    throw new Error('No response from GPT');
  }

  return PersonalityAnalysisSchema.parse(JSON.parse(content));
}

export async function generateIntroduction(
  userName: string,
  personalityType: string,
  interests: string[],
  bio?: string
): Promise<string> {
  const completion = await openai.chat.completions.create({
    model: 'gpt-4o',
    messages: [
      {
        role: 'system',
        content: 'You are a friendly assistant that writes engaging personal introductions for penpal matching apps. Keep it brief, warm, and authentic.',
      },
      {
        role: 'user',
        content: `Write a short introduction for ${userName}.
Personality type: ${personalityType}
Interests: ${interests.join(', ')}
${bio ? `Bio: ${bio}` : ''}

Keep it under 100 words and make it engaging for potential penpals.`,
      },
    ],
    temperature: 0.8,
  });

  return completion.choices[0]?.message?.content || '';
}

export async function suggestConversationTopics(
  user1Interests: string[],
  user2Interests: string[],
  commonTraits: string[]
): Promise<string[]> {
  const completion = await openai.chat.completions.create({
    model: 'gpt-4o',
    messages: [
      {
        role: 'system',
        content: 'You are a conversation expert. Suggest engaging topics for two penpals getting to know each other.',
      },
      {
        role: 'user',
        content: `Suggest 5 conversation topics for two penpals.
Person 1 interests: ${user1Interests.join(', ')}
Person 2 interests: ${user2Interests.join(', ')}
Shared traits: ${commonTraits.join(', ')}

Return as a JSON array of strings.`,
      },
    ],
    response_format: { type: 'json_object' },
    temperature: 0.7,
  });

  const content = completion.choices[0]?.message?.content;
  if (!content) {
    return [];
  }

  const parsed = JSON.parse(content);
  return parsed.topics || parsed.suggestions || [];
}
