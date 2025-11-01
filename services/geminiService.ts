
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { JokeResponse } from '../types';

const getGenAI = () => {
  if (!process.env.API_KEY) {
    throw new Error("API_KEY environment variable not set");
  }
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

export const analyzeImageAndGetJokes = async (imageDataB64: string): Promise<JokeResponse> => {
  const ai = getGenAI();
  const model = 'gemini-2.5-flash';
  
  const imagePart = {
    inlineData: {
      mimeType: 'image/jpeg',
      data: imageDataB64,
    },
  };

  const textPart = {
    text: "You are a hilariously funny comedian. Look at this image and come up with at least five clever, short jokes about the objects or the scene. Your jokes should be suitable for a general audience. Structure your response as a JSON object.",
  };

  const response = await ai.models.generateContent({
    model: model,
    contents: { parts: [imagePart, textPart] },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          jokes: {
            type: Type.ARRAY,
            description: "A list of at least five funny jokes about the image.",
            items: {
              type: Type.STRING,
            },
          },
        },
        required: ["jokes"],
      },
    },
  });

  const jsonText = response.text.trim();
  return JSON.parse(jsonText) as JokeResponse;
};


export const getSpeech = async (text: string): Promise<string> => {
    const ai = getGenAI();
    const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: text }] }],
        config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: 'Zephyr' }, // A friendly and engaging voice
                },
            },
        },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
        throw new Error("No audio data received from TTS API.");
    }
    return base64Audio;
};
