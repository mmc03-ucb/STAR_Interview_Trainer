import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

export type EvalMode = 'transcript' | 'full';

function buildPrompt(question: string, mode: EvalMode): string {
  if (mode === 'transcript') {
    return `
You are a precise transcription assistant. Listen to the provided audio/video recording carefully and transcribe every word spoken.

Return ONLY a JSON object with this single key:
- "transcript": the full, verbatim transcribed text

Do not add any commentary, evaluation, or extra keys.
`;
  }

  // mode === 'full'
  return `
You are an expert interview coach. I will provide you with a video/audio recording of a user answering the following behavioral interview question: "${question}".

Please do the following:
1. Provide a precise transcript of the audio.
2. Evaluate the response based on the STAR (Situation, Task, Action, Result) format. Point out which parts of STAR were covered well, and which parts were missing or weak.
3. Provide constructive, actionable feedback on how to improve the answer.

You must return your response in JSON format with exactly two keys:
- "transcript": the full transcribed text
- "feedback": your detailed STAR evaluation and suggestions formatted in Markdown (use **bold**, bullet points, etc.)
`;
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const mediaFile = formData.get('media') as Blob;
    const question = formData.get('question') as string;
    const mode = (formData.get('mode') as EvalMode) || 'full';

    if (!mediaFile || !question) {
      return NextResponse.json(
        { error: 'Media and question are required' },
        { status: 400 }
      );
    }

    // Convert Blob to Base64
    const arrayBuffer = await mediaFile.arrayBuffer();
    const base64Media = Buffer.from(arrayBuffer).toString('base64');
    const mimeType = mediaFile.type || 'video/webm';

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const promptText = buildPrompt(question, mode);

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                data: base64Media,
                mimeType: mimeType,
              },
            },
            {
              text: promptText,
            },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
      },
    });

    const responseText = response.text;
    if (!responseText) {
      throw new Error('No response text from Gemini');
    }

    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    const jsonStr = jsonMatch ? jsonMatch[0] : responseText;
    const parsedData = JSON.parse(jsonStr);

    return NextResponse.json({
      transcript: parsedData.transcript ?? null,
      feedback: parsedData.feedback ?? null,
    });
  } catch (error: any) {
    console.error('Error evaluating response:', error);
    return NextResponse.json(
      { error: error.message || 'An error occurred during evaluation' },
      { status: 500 }
    );
  }
}
