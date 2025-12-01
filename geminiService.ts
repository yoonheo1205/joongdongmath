
import { GoogleGenAI, HarmCategory, HarmBlockThreshold } from "@google/genai";
import { SYSTEM_INSTRUCTION } from "../constants";
import { ExamData, GenerationParams } from "../types";

const apiKey = process.env.API_KEY;

if (!apiKey) {
  console.warn("API_KEY is not defined in the environment variables.");
}

const ai = new GoogleGenAI({ apiKey: apiKey || 'dummy-key' });

const repairJson = (jsonString: string): string => {
  let repaired = jsonString.trim();
  
  // 1. Remove any trailing commas before closing braces/brackets (common LLM error)
  repaired = repaired.replace(/,\s*([\]}])/g, '$1');

  // 2. State machine to track open brackets/braces and string status
  const stack: string[] = [];
  let inString = false;
  let escape = false;
  
  for (let i = 0; i < repaired.length; i++) {
    const char = repaired[i];
    
    if (inString) {
      if (escape) {
        escape = false;
      } else if (char === '\\') {
        escape = true;
      } else if (char === '"') {
        inString = false;
      }
    } else {
      if (char === '"') {
        inString = true;
      } else if (char === '{' || char === '[') {
        stack.push(char);
      } else if (char === '}' || char === ']') {
        const last = stack[stack.length - 1];
        if ((char === '}' && last === '{') || (char === ']' && last === '[')) {
          stack.pop();
        }
      }
    }
  }

  // 3. Close open string if necessary
  if (inString) {
    repaired += '"';
  }

  // 4. Close open brackets/braces in reverse order
  while (stack.length > 0) {
    const last = stack.pop();
    if (last === '{') repaired += '}';
    if (last === '[') repaired += ']';
  }

  return repaired;
};

const cleanJsonText = (text: string): string => {
  let cleaned = text.trim();
  
  // Remove markdown code blocks if present
  if (cleaned.includes("```")) {
    const matches = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/g);
    if (matches && matches.length > 0) {
      const inner = /```(?:json)?\s*([\s\S]*?)\s*```/.exec(matches[0]);
      if (inner) {
        cleaned = inner[1];
      }
    } else {
      // Handle case where closing ``` is missing (truncation)
      const startMatch = cleaned.match(/```(?:json)?\s*([\s\S]*)/);
      if (startMatch) {
        cleaned = startMatch[1];
      }
    }
  }
  
  return cleaned.trim();
};

const validateAndFixData = (data: any): ExamData => {
  if (!data || typeof data !== 'object') {
    throw new Error("Invalid data structure");
  }

  // Ensure questions exist and have options
  if (Array.isArray(data.questions)) {
    data.questions = data.questions.map((q: any) => ({
      ...q,
      options: Array.isArray(q.options) ? q.options : [], // Fallback for undefined options
      explanation: q.explanation || "해설이 생성되지 않았습니다."
    }));
  } else {
    data.questions = [];
  }

  return data as ExamData;
};

export const generateExam = async (params: GenerationParams): Promise<ExamData> => {
  try {
    let prompt = `사용자 요청: GENERATION_MODE 실행.\n`;
    prompt += `[기본 설정]\n- 주제: '${params.topic}'\n- 난이도: '${params.difficulty}'\n- 지문 유형: '${params.passageType}'\n`;
    
    if (params.structure.length > 0) {
      prompt += `- 지문 구조: ${params.structure.join(', ')} (복합적으로 반영할 것)\n`;
    }

    if (params.passageCharCount) {
      prompt += `- 지문 대략적인 글자수: 약 ${params.passageCharCount}자\n`;
    }
    if (params.passageParagraphCount) {
      prompt += `- 지문 문단 개수: 약 ${params.passageParagraphCount}문단\n`;
    }

    if (params.questionCount) {
      prompt += `- 문제 개수: ${params.questionCount}문제\n`;
    }

    if (params.questionConfigs && params.questionConfigs.length > 0) {
      prompt += `\n[문제별 세부 설정]\n`;
      params.questionConfigs.forEach((config, idx) => {
        prompt += `문제 ${idx + 1}:\n`;
        prompt += `  - 난이도: ${config.difficulty}\n`;
        prompt += `  - 문제 유형: ${config.questionType}\n`;
        prompt += `  - 평가 요소: ${config.evaluationCriteria.join(', ')}\n`;
      });
    } else {
      if (params.questionTypes.length > 0) {
        prompt += `- 문제 유형: ${params.questionTypes.join(', ')}\n`;
      }
      if (params.evaluationCriteria.length > 0) {
        prompt += `- 평가 요소: ${params.evaluationCriteria.join(', ')}\n`;
      }
    }

    // Explicit instruction for markers
    prompt += `\n[필수 요청 사항]\n`;
    prompt += `1. 지문 작성 시 반드시 '㉠', '㉡', '[A]', 'ⓐ' 등의 기호를 사용하여 특정 부분에 라벨링을 하시오.\n`;
    prompt += `2. 문제 생성 시 최소 1문제 이상은 위에서 라벨링한 부분(예: ㉠의 이유, [A]에 대한 반박)을 묻는 문제를 출제하시오.\n`;

    if (params.referenceDocs && params.referenceDocs.length > 0) {
      prompt += `\n[스타일 참조 문서 반영 요청]\n`;
      prompt += `사용자가 업로드한 ${params.referenceDocs.length}개의 문서를 분석하여, 해당 톤앤매너, 어휘 수준, 문장 호흡, 논리 전개 방식을 모방하여 생성하시오.\n`;
      
      params.referenceDocs.forEach((doc, index) => {
        prompt += `\n--- 참조 문서 ${index + 1}: ${doc.name} ---\n`;
        prompt += `(길이: ${doc.charCount}자, ${doc.paragraphCount}문단)\n`;
        prompt += `"""${doc.text.slice(0, 4000)}..."""\n`; 
      });
      
      prompt += `\n(위 참조 텍스트들의 특징을 합성하여 '${params.topic}' 주제에 적용하시오.)\n`;
    }

    prompt += `\nIMPORTANT OUTPUT RULES:\n`;
    prompt += `1. Return ONLY the valid JSON object.\n`;
    prompt += `2. Ensure the JSON is valid and NOT truncated. Use concise descriptions for 'ontology_analysis' (max 20 words) to save tokens.\n`;
    prompt += `3. Include detailed 'explanation' for questions.\n`;

    const modelsToTry = params.models && params.models.length > 0 ? params.models : ['gemini-2.5-flash'];
    let lastError: Error | null = null;

    for (const model of modelsToTry) {
      try {
        const response = await ai.models.generateContent({
          model: model,
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            temperature: 0.9,
            maxOutputTokens: 8192,
            safetySettings: [
              { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
              { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
              { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
              { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
            ],
          },
          contents: prompt,
        });

        if (response.text) {
          const cleanedText = cleanJsonText(response.text);
          try {
            const rawData = JSON.parse(cleanedText);
            return validateAndFixData(rawData);
          } catch (parseError) {
            console.warn(`[${model}] Initial JSON parse failed, attempting repair...`, (parseError as Error).message);
            try {
              const repairedText = repairJson(cleanedText);
              const repairedData = JSON.parse(repairedText);
              return validateAndFixData(repairedData);
            } catch (repairError) {
              console.error(`[${model}] JSON Repair Failed. Raw Text:`, response.text);
              lastError = new Error(`JSON Parsing failed: ${(parseError as Error).message}. Response might be truncated.`);
              continue; // Try next model
            }
          }
        }
        lastError = new Error(`No content generated from ${model}. The model might have blocked the response due to safety filters or input complexity.`);
      } catch (error) {
        console.warn(`[${model}] Generation failed:`, error);
        lastError = error as Error;
        continue; // Try next model
      }
    }

    throw lastError || new Error("All selected models failed to generate content.");
  } catch (error) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};

export const analyzeExam = async (text: string, models?: string[]): Promise<ExamData> => {
  try {
    const prompt = `사용자 요청: 다음 텍스트를 분석해줘. ANALYSIS_MODE 실행.\n\n[텍스트]\n${text.slice(0, 25000)}\n\nOutput Valid JSON only. Keep ontology analysis concise. Ensure questions have options array.`;

    const modelsToTry = models && models.length > 0 ? models : ['gemini-2.5-flash'];
    let lastError: Error | null = null;

    for (const model of modelsToTry) {
      try {
        const response = await ai.models.generateContent({
          model: model,
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            temperature: 0.2,
            maxOutputTokens: 8192,
            safetySettings: [
              { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
              { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
              { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
              { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
            ],
          },
          contents: prompt,
        });

        if (response.text) {
          const cleanedText = cleanJsonText(response.text);
          try {
            const rawData = JSON.parse(cleanedText);
            return validateAndFixData(rawData);
          } catch (parseError) {
            console.warn(`[${model}] Initial JSON parse failed, attempting repair...`, (parseError as Error).message);
            try {
              const repairedText = repairJson(cleanedText);
              const repairedData = JSON.parse(repairedText);
              return validateAndFixData(repairedData);
            } catch (repairError) {
              console.error(`[${model}] JSON Repair Failed. Raw Text:`, response.text);
              lastError = new Error(`JSON Parsing failed: ${(parseError as Error).message}`);
              continue; // Try next model
            }
          }
        }
        lastError = new Error(`No analysis generated from ${model}`);
      } catch (error) {
        console.warn(`[${model}] Analysis failed:`, error);
        lastError = error as Error;
        continue; // Try next model
      }
    }

    throw lastError || new Error("All selected models failed to analyze.");
  } catch (error) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};
