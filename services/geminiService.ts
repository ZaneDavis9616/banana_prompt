import { GoogleGenAI, Type } from "@google/genai";
import { AnalysisResult } from "../types";

// Helper to validate API Key availability
const getClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error("API_KEY environment variable is missing.");
  }
  return new GoogleGenAI({ apiKey });
};

/**
 * Analyzes an image to create a "Meta-Prompt" template.
 * Uses gemini-2.5-flash for fast, multimodal reasoning.
 */
export const analyzeImageForTemplate = async (base64Image: string, mimeType: string): Promise<AnalysisResult> => {
  const ai = getClient();
  
  const prompt = `
    Analyze this image and reverse-engineer a high-quality prompt that could be used to generate a similar image using the Gemini Image Generation model.
    
    CRITICAL INSTRUCTION:
    Create a "Meta-Prompt" template. Identify the key changeable elements (such as subject, main color, background location, lighting style, artistic medium) and replace them with variables wrapped in double curly braces, e.g., {{subject}}, {{lighting}}, {{color}}.
    
    The output must be JSON matching the provided schema.
    For the variables, return a list of objects where each object has a 'key' (the variable name without braces) and a 'value' (the default content observed in the image).
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: {
      parts: [
        { inlineData: { data: base64Image, mimeType: mimeType } },
        { text: prompt }
      ]
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          template: { type: Type.STRING, description: "The prompt template with {{variables}}" },
          // Changing variables to an array of objects to satisfy strict schema requirements for OBJECT type
          variableList: { 
            type: Type.ARRAY, 
            description: "List of variables identified in the template",
            items: {
              type: Type.OBJECT,
              properties: {
                key: { type: Type.STRING, description: "Variable name without braces" },
                value: { type: Type.STRING, description: "Default value seen in image" }
              },
              required: ["key", "value"]
            }
          },
          styleDescription: { type: Type.STRING }
        },
        required: ["template", "variableList", "styleDescription"]
      }
    }
  });

  const text = response.text;
  if (!text) throw new Error("No response from analysis model");

  try {
    const rawResult = JSON.parse(text);
    
    // Transform the array list back to the Record<string, string> expected by the UI
    const variablesRecord: Record<string, string> = {};
    if (rawResult.variableList && Array.isArray(rawResult.variableList)) {
      rawResult.variableList.forEach((item: { key: string, value: string }) => {
        if (item.key && item.value) {
          variablesRecord[item.key] = item.value;
        }
      });
    }

    return {
      template: rawResult.template,
      variables: variablesRecord,
      styleDescription: rawResult.styleDescription
    };

  } catch (e) {
    console.error("Failed to parse JSON", text);
    throw new Error("Invalid JSON response from analysis");
  }
};

/**
 * Generates an image using the Gemini Banana (gemini-2.5-flash-image) model.
 */
export const generateImageFromPrompt = async (prompt: string): Promise<string> => {
  const ai = getClient();

  // Using 'gemini-2.5-flash-image' (Nano Banana) as requested for "Banana" usage.
  const modelName = 'gemini-2.5-flash-image';

  try {
    const response = await ai.models.generateContent({
      model: modelName,
      contents: {
        parts: [{ text: prompt }]
      },
      config: {
        // Nano Banana / Flash Image does not support responseMimeType or specific output configs like Imagen.
        // It simply returns the image in the response parts.
      }
    });

    // Extract image from parts
    const parts = response.candidates?.[0]?.content?.parts;
    if (!parts) throw new Error("No content generated");

    for (const part of parts) {
      if (part.inlineData && part.inlineData.data) {
        return `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`;
      }
    }
    
    throw new Error("No image data found in response");
  } catch (error) {
    console.error("Image generation error:", error);
    throw error;
  }
};