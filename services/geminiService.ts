
import { GoogleGenAI } from "@google/genai";

export class GeminiService {
  private ai: GoogleGenAI;

  constructor() {
    this.ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
  }

  /**
   * Transforms a sketch image into a high-quality artwork.
   * Uses customizable preservation and creativity ratios.
   */
  async transformSketchToArt(
    base64Image: string, 
    mimeType: string, 
    style: string, 
    structureRatio: number, 
    creativeRatio: number
  ): Promise<string> {
    const prompt = `
      Task: Transform this sketch into a professional ${style} masterpiece.
      
      Strict Technical Constraints:
      1. Structural Fidelity (${structureRatio}%): You MUST strictly preserve the layout, lines, and composition of the original sketch. Do not move or significantly alter the subject's silhouette.
      2. Creative Synthesis (${creativeRatio}%): Infuse professional ${style} textures, sophisticated lighting, color depth, and atmospheric effects.
      3. Quality: Ensure a high-aesthetic finish suitable for a 1080p render.
      
      Return ONLY the final image data.
    `;

    try {
      const response = await this.ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [
            {
              inlineData: {
                data: base64Image.split(',')[1],
                mimeType: mimeType,
              },
            },
            { text: prompt },
          ],
        },
      });

      let artBase64 = '';
      for (const part of response.candidates?.[0]?.content.parts || []) {
        if (part.inlineData) {
          artBase64 = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
          break;
        }
      }

      if (!artBase64) {
        throw new Error("Failed to extract image from Gemini response.");
      }

      return artBase64;
    } catch (error) {
      console.error("Gemini Image Transformation Error:", error);
      throw error;
    }
  }
}
