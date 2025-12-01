import { GoogleGenAI, HarmCategory, HarmBlockThreshold } from "@google/genai";
import { SYSTEM_INSTRUCTION } from "../constants";
import { ExamData, GenerationParams } from "../types";

// API Keys
const googleApiKey = process.env.API_KEY;
const openaiApiKey = process.env.OPENAI_API_KEY;
const anthropicApiKey = process.env.ANTHROPIC_API_KEY;

// Google Gemini AI 초기화
const googleAI = googleApiKey ? new GoogleGenAI({ apiKey: googleApiKey }) : null;

// 모델 타입 정의
export type ModelProvider = 'google' | 'openai' | 'anthropic';
export type ModelInfo = {
  provider: ModelProvider;
  modelId: string;
  displayName: string;
};

// 사용 가능한 모델 목록
export const AVAILABLE_MODELS: ModelInfo[] = [
  // Google Gemini
  { provider: 'google', modelId: 'gemini-2.5-flash', displayName: 'Gemini 2.5 Flash' },
  { provider: 'google', modelId: 'gemini-2.0-flash-exp', displayName: 'Gemini 2.0 Flash Exp' },
  { provider: 'google', modelId: 'gemini-1.5-pro', displayName: 'Gemini 1.5 Pro' },
  { provider: 'google', modelId: 'gemini-1.5-flash', displayName: 'Gemini 1.5 Flash' },
  // OpenAI
  { provider: 'openai', modelId: 'gpt-4o', displayName: 'GPT-4o' },
  { provider: 'openai', modelId: 'gpt-4-turbo', displayName: 'GPT-4 Turbo' },
  { provider: 'openai', modelId: 'gpt-4', displayName: 'GPT-4' },
  { provider: 'openai', modelId: 'gpt-3.5-turbo', displayName: 'GPT-3.5 Turbo' },
  // Anthropic
  { provider: 'anthropic', modelId: 'claude-3-5-sonnet-20241022', displayName: 'Claude 3.5 Sonnet' },
  { provider: 'anthropic', modelId: 'claude-3-opus-20240229', displayName: 'Claude 3 Opus' },
  { provider: 'anthropic', modelId: 'claude-3-sonnet-20240229', displayName: 'Claude 3 Sonnet' },
  { provider: 'anthropic', modelId: 'claude-3-haiku-20240307', displayName: 'Claude 3 Haiku' },
];

// JSON 수리 함수들
const repairJson = (jsonString: string): string => {
  let repaired = jsonString.trim();
  repaired = repaired.replace(/,\s*([\]}])/g, '$1');
  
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

  if (inString) {
    repaired += '"';
  }

  while (stack.length > 0) {
    const last = stack.pop();
    if (last === '{') repaired += '}';
    if (last === '[') repaired += ']';
  }

  return repaired;
};

const cleanJsonText = (text: string): string => {
  let cleaned = text.trim();
  
  if (cleaned.includes("```")) {
    const matches = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/g);
    if (matches && matches.length > 0) {
      const inner = /```(?:json)?\s*([\s\S]*?)\s*```/.exec(matches[0]);
      if (inner) {
        cleaned = inner[1];
      }
    } else {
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

  if (Array.isArray(data.questions)) {
    data.questions = data.questions.map((q: any) => ({
      ...q,
      options: Array.isArray(q.options) ? q.options : [],
      explanation: q.explanation || "해설이 생성되지 않았습니다."
    }));
  } else {
    data.questions = [];
  }

  return data as ExamData;
};

// Google Gemini 호출
const callGoogleModel = async (modelId: string, prompt: string, systemInstruction: string): Promise<string> => {
  if (!googleAI) {
    throw new Error("Google API key not configured");
  }

  const response = await googleAI.models.generateContent({
    model: modelId,
    config: {
      systemInstruction,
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

  if (!response.text) {
    throw new Error("No response text from Google model");
  }

  return response.text;
};

// OpenAI 호출
const callOpenAIModel = async (modelId: string, prompt: string, systemInstruction: string): Promise<string> => {
  if (!openaiApiKey) {
    throw new Error("OpenAI API key not configured");
  }

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${openaiApiKey}`,
    },
    body: JSON.stringify({
      model: modelId,
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.9,
      max_tokens: 8192,
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(`OpenAI API error: ${error.error?.message || response.statusText}`);
  }

  const data = await response.json();
  return data.choices[0]?.message?.content || '';
};

// Anthropic 호출
const callAnthropicModel = async (modelId: string, prompt: string, systemInstruction: string): Promise<string> => {
  if (!anthropicApiKey) {
    throw new Error("Anthropic API key not configured");
  }

  // JSON 모드 지원 (Claude 3.5 Sonnet 이상)
  const supportsJsonMode = modelId.includes('claude-3-5');
  
  const requestBody: any = {
    model: modelId,
    max_tokens: 8192,
    system: systemInstruction,
    messages: [
      { role: 'user', content: prompt },
    ],
  };

  if (supportsJsonMode) {
    requestBody.response_format = { type: 'json_object' };
  }

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': anthropicApiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(`Anthropic API error: ${error.error?.message || response.statusText}`);
  }

  const data = await response.json();
  const content = data.content[0];
  
  if (content.type === 'text') {
    return content.text;
  }
  
  throw new Error("Unexpected response format from Anthropic");
};

// 통합 모델 호출 함수
const callModel = async (modelInfo: ModelInfo, prompt: string, systemInstruction: string): Promise<string> => {
  switch (modelInfo.provider) {
    case 'google':
      return callGoogleModel(modelInfo.modelId, prompt, systemInstruction);
    case 'openai':
      return callOpenAIModel(modelInfo.modelId, prompt, systemInstruction);
    case 'anthropic':
      return callAnthropicModel(modelInfo.modelId, prompt, systemInstruction);
    default:
      throw new Error(`Unsupported provider: ${modelInfo.provider}`);
  }
};

// 모델 ID로 ModelInfo 찾기
const findModelInfo = (modelId: string): ModelInfo | null => {
  return AVAILABLE_MODELS.find(m => m.modelId === modelId) || null;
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
    prompt += `1. 지문 작성 시 반드시 '㉠', '㉡', '[A]', 'ⓐ', 'ⓑ', 'ⓒ', 'ⓓ', 'ⓔ' 등의 기호를 사용하여 특정 부분에 라벨링을 하시오.\n`;
    prompt += `2. 지문에서 중요한 단어나 어휘에는 밑줄(_)을 사용하거나 A, B, ㄱ, ㄴ, ㄷ, ㄹ 등의 기호를 붙이시오. 예: "㉠전통적 형이상학", "A관점", "ㄱ이러한", "ⓐ개념" 등\n`;
    prompt += `3. 문제 생성 시 최소 1문제 이상은 위에서 라벨링한 부분(예: ㉠의 이유, [A]에 대한 반박, 문맥상 A의 의미)을 묻는 문제를 출제하시오.\n`;
    prompt += `4. 어휘/개념 문제는 반드시 밑줄 친 단어나 A, ㄱ 등의 기호가 붙은 단어의 의미를 묻는 형태로 출제하시오.\n`;

    if (params.referenceDocs && params.referenceDocs.length > 0) {
      prompt += `\n[스타일 참조 문서 반영 요청 - 평가원 양식 모드]\n`;
      prompt += `사용자가 업로드한 ${params.referenceDocs.length}개의 문서를 정교하게 분석하여 다음 요소들을 정확히 모방하시오:\n`;
      prompt += `1. **문장 구조**: 문장 길이, 호흡, 복문/단문 비율\n`;
      prompt += `2. **어휘 수준**: 전문 용어 사용 빈도, 고급 어휘 선택 패턴\n`;
      prompt += `3. **논리 전개 방식**: 문단 간 연결 방식, 논증 구조, 예시 제시 패턴\n`;
      prompt += `4. **문제 유형 패턴**: 문제 출제 방식, 선택지 구성, 오답 설계 원리\n`;
      prompt += `5. **표기 방식**: 밑줄 표시, 기호 사용(A, ㄱ, ㉠ 등), 문단 번호 체계\n`;
      prompt += `6. **톤앤매너**: 객관적 서술 톤, 학술적 표현 방식\n\n`;
      
      params.referenceDocs.forEach((doc, index) => {
        prompt += `\n--- 참조 문서 ${index + 1}: ${doc.name} ---\n`;
        prompt += `(길이: ${doc.charCount}자, ${doc.paragraphCount}문단)\n`;
        prompt += `"""${doc.text.slice(0, 8000)}..."""\n`; 
      });
      
      prompt += `\n위 참조 문서들을 세밀하게 분석하여 다음을 반영하시오:\n`;
      prompt += `- 지문의 문장 구조와 어휘 선택을 참조 문서와 유사하게 작성\n`;
      prompt += `- 문제 유형과 출제 방식을 참조 문서의 패턴과 일치시키기\n`;
      prompt += `- 밑줄 표시 및 기호 사용 방식을 참조 문서와 동일하게 적용\n`;
      prompt += `- 선택지 구성 방식과 오답 설계 원리를 참조 문서에서 학습하여 적용\n`;
      prompt += `- 평가원 양식의 정확한 형식과 스타일을 완벽히 재현\n`;
    }

    if (params.referencePassage) {
      prompt += `\n[참조 지문 - 내용 및 구성 반영]\n`;
      prompt += `다음 지문의 내용, 구성, 논리 구조를 참조하여 새로운 지문을 생성하시오:\n`;
      prompt += `"""${params.referencePassage.text}"""\n`;
      prompt += `\n참조 사항:\n`;
      prompt += `- 주제와 논지의 유사성 유지\n`;
      prompt += `- 문단 구성 방식과 논리 전개 패턴 모방\n`;
      prompt += `- 어휘 수준과 문장 구조의 일관성 유지\n`;
      prompt += `- 기호 사용 방식과 표기 체계 동일하게 적용\n`;
    }

    prompt += `\nIMPORTANT OUTPUT RULES:\n`;
    prompt += `1. Return ONLY the valid JSON object.\n`;
    prompt += `2. Ensure the JSON is valid and NOT truncated. Use concise descriptions for 'ontology_analysis' (max 20 words) to save tokens.\n`;
    prompt += `3. Include detailed 'explanation' for questions.\n`;
    prompt += `4. 지문의 text 필드에 밑줄 표시는 HTML <u>태그나 _기호로 표시하고, 기호(A, ㄱ, ㉠ 등)는 해당 단어나 문장 바로 앞에 붙이시오.\n`;

    const modelsToTry = params.models && params.models.length > 0 ? params.models : ['gemini-2.5-flash'];
    let lastError: Error | null = null;

    for (const modelId of modelsToTry) {
      try {
        const modelInfo = findModelInfo(modelId);
        if (!modelInfo) {
          console.warn(`Model ${modelId} not found, skipping...`);
          continue;
        }

        const responseText = await callModel(modelInfo, prompt, SYSTEM_INSTRUCTION);
        
        if (responseText) {
          const cleanedText = cleanJsonText(responseText);
          try {
            const rawData = JSON.parse(cleanedText);
            return validateAndFixData(rawData);
          } catch (parseError) {
            console.warn(`[${modelId}] Initial JSON parse failed, attempting repair...`, (parseError as Error).message);
            try {
              const repairedText = repairJson(cleanedText);
              const repairedData = JSON.parse(repairedText);
              return validateAndFixData(repairedData);
            } catch (repairError) {
              console.error(`[${modelId}] JSON Repair Failed. Raw Text:`, responseText);
              lastError = new Error(`JSON Parsing failed: ${(parseError as Error).message}. Response might be truncated.`);
              continue;
            }
          }
        }
        lastError = new Error(`No content generated from ${modelId}.`);
      } catch (error) {
        console.warn(`[${modelId}] Generation failed:`, error);
        lastError = error as Error;
        continue;
      }
    }

    throw lastError || new Error("All selected models failed to generate content.");
  } catch (error) {
    console.error("AI Service Error:", error);
    throw error;
  }
};

export const analyzeExam = async (text: string, models?: string[]): Promise<ExamData> => {
  try {
    const prompt = `사용자 요청: 다음 텍스트를 분석해줘. ANALYSIS_MODE 실행.\n\n[텍스트]\n${text.slice(0, 25000)}\n\n[분석 요청 사항]\n1. 지문의 구조, 논리 전개 방식, 어휘 수준을 상세히 분석하시오.\n2. 문제 유형을 세부적으로 분석하시오:\n   - 밑줄 표시(_ 또는 <u>태그)가 있는 어휘/개념 문제\n   - 기호(A, B, C, D, E, ㄱ, ㄴ, ㄷ, ㄹ, ㅁ, ㉠, ㉡, ⓐ, ⓑ 등)가 붙은 부분을 묻는 문제\n   - 문단 번호나 [A], [B] 구간을 묻는 문제\n   - 보기 제시형 문제\n   - 추론/비판/적용 문제\n3. 문제 출제 패턴과 선택지 구성 방식을 분석하시오.\n4. 오답 설계 원리와 유형을 분석하시오.\n5. 평가원 양식의 특징(표기 방식, 문제 형식 등)을 정확히 파악하시오.\n\nOutput Valid JSON only. Keep ontology analysis concise. Ensure questions have options array.`;

    const modelsToTry = models && models.length > 0 ? models : ['gemini-2.5-flash'];
    let lastError: Error | null = null;

    for (const modelId of modelsToTry) {
      try {
        const modelInfo = findModelInfo(modelId);
        if (!modelInfo) {
          console.warn(`Model ${modelId} not found, skipping...`);
          continue;
        }

        const responseText = await callModel(modelInfo, prompt, SYSTEM_INSTRUCTION);
        
        if (responseText) {
          const cleanedText = cleanJsonText(responseText);
          try {
            const rawData = JSON.parse(cleanedText);
            return validateAndFixData(rawData);
          } catch (parseError) {
            console.warn(`[${modelId}] Initial JSON parse failed, attempting repair...`, (parseError as Error).message);
            try {
              const repairedText = repairJson(cleanedText);
              const repairedData = JSON.parse(repairedText);
              return validateAndFixData(repairedData);
            } catch (repairError) {
              console.error(`[${modelId}] JSON Repair Failed. Raw Text:`, responseText);
              lastError = new Error(`JSON Parsing failed: ${(parseError as Error).message}`);
              continue;
            }
          }
        }
        lastError = new Error(`No analysis generated from ${modelId}`);
      } catch (error) {
        console.warn(`[${modelId}] Analysis failed:`, error);
        lastError = error as Error;
        continue;
      }
    }

    throw lastError || new Error("All selected models failed to analyze.");
  } catch (error) {
    console.error("AI Service Error:", error);
    throw error;
  }
};

