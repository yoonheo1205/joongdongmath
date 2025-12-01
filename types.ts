export type Difficulty = 'Top' | 'High' | 'Mid' | 'Low';
export type PassageStructure = '통념 반박' | 'PS(문제-해결)' | '이항 대립' | '통시적' | '사실 전달' | '과정 서술' | '랜덤';
export type PassageType = '단독 지문' | '가/나 형(주제 통합)';
export type QuestionType = '사실적 이해' | '추론적 이해' | '비판적 이해' | '적용/창의(보기)' | '어휘/개념';
export type EvaluationCriteria = '내용 일치' | '전개 방식' | '관점 비교' | '사례 적용' | '핵심 논지' | '어휘 문맥';

export interface ContentParagraph {
  id: number;
  text: string;
  ontology_analysis: string;
}

export interface Option {
  num: number;
  text: string;
  is_correct: boolean;
  analysis: string;
}

export interface Question {
  id: number;
  type: string;
  curriculum_code: string;
  question_text: string;
  box_content?: string;
  options: Option[];
  explanation: string;
}

export interface ExamData {
  mode: 'ANALYSIS' | 'GENERATION';
  metadata: {
    topic: string;
    difficulty: string;
    passage_structure: string;
  };
  passage: {
    title: string;
    content_paragraphs: ContentParagraph[];
    summary: string;
  };
  questions: Question[];
}

export interface ReferenceDocument {
  name: string;
  text: string;
  charCount: number;
  paragraphCount: number;
}

export interface QuestionConfig {
  difficulty: Difficulty;
  questionType: QuestionType;
  evaluationCriteria: EvaluationCriteria[];
}

export interface ReferencePassage {
  text: string;
  charCount: number;
  paragraphCount: number;
}

export interface GenerationParams {
  topic: string;
  difficulty: Difficulty;
  structure: PassageStructure[]; // Changed to array
  passageType: PassageType;
  questionTypes: QuestionType[];
  evaluationCriteria: EvaluationCriteria[];
  referenceDocs?: ReferenceDocument[]; // Changed to array
  referencePassage?: ReferencePassage; // 참조 지문
  models?: string[]; // AI models to use
  passageCharCount?: number; // 지문 대략적인 글자수
  passageParagraphCount?: number; // 지문 문단 개수
  questionCount?: number; // 문제 개수
  questionConfigs?: QuestionConfig[]; // 문제별 설정
}